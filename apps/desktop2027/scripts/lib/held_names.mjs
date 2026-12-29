// The last look before a private build is finished or uploaded: no file in it may hold a team name that waits for the commissioner, or a telling part of one,
// however it is written. Every file is read, whatever its type. What it finds is told by file and season only: the name itself is never printed or kept here.
import fs from 'node:fs';
import path from 'node:path';
import {inflateSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {REGISTER_PIN,HELD_NAMES,isHeld,plainTeamName} from './ownership_register.mjs';
const refuse=m=>{throw Error(m);};
const LONG=8;            // letters. A run this long is looked for with everything between its letters taken out; a shorter one has to stand by itself.
const COMMON_FILES=3;    // a word this many of the site's own source files use is an ordinary word
const SMALL=new Set(['the','a','an','of','and','in','on','at','to','for','my']);

// ---------- one plain reading of any text ----------
const NAMED_MARKS={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",lsquo:"'",rsquo:"'",shy:'',zwj:'',zwnj:'',ZeroWidthSpace:'',NoBreak:''};
const char=(digits,base)=>{const n=parseInt(digits,base);return n<=0x10ffff?String.fromCodePoint(n):' ';};
const percent=run=>Buffer.from(run.replace(/%/g,''),'hex').toString('utf8');
const CODED=/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|&#x([0-9a-f]{1,6});?|&#(\d{1,7});?|&([a-z]{2,24});|((?:%[0-9a-f]{2})+)|\\([^ux\d])/gi;
const once=t=>t.replace(CODED,(all,a,b,c,d,e,named,url,plain)=>{const hex=a??b??c??d;
 return hex?char(hex,16):e?char(e,10):named?(NAMED_MARKS[named]??(/^([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron)$/i.exec(named)?.[1]||' ')):url?percent(url):/[nrtbfv]/.test(plain)?' ':plain;});
const cssOnce=t=>t.replace(/\\([0-9a-f]{1,6})\s?/gi,(_,d)=>char(d,16));
/** Escapes, entities and URL encoding undone (also one inside another), then no accents, wide letters, emoji or invisible marks. Capitals are kept for now. */
export function decoded(t,css){
 for(let i=0;i<5;i++){const next=once(css?cssOnce(t):t);if(next===t)break;t=next;}
 return t.normalize('NFKD').replace(/[\p{M}\p{Cf}\p{Extended_Pictographic}\0]/gu,'').replace(/[\u0370-\u052f]/g,c=>TWINS.get(c)??c);
}
// Letters of other alphabets that look the same as ours on a screen, small and capital.
const TWINS=new Map([['аеорсухіјѕһԁԛԝкмтвнӏ','aeopcyxijshdqwkmtbhl'],['АВЕКМНОРСТУХІЈЅԚԜ','ABEKMHOPCTYXIJSQW'],['αοριυκτνεχ','aopiuktvex'],['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ','ABEZHIKMNOPTYX']].flatMap(([theirs,ours])=>[...theirs].map((c,i)=>[c,ours[i]])));
const squash=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,'');
/** Words apart where a capital starts one inside a longer word: ownerTeamName is three words. */
const apart=t=>t.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();

// ---------- what is written in a file ----------
const utf8=b=>{try{return new TextDecoder('utf-8',{fatal:true}).decode(b);}catch{return null;}};
const PNG=Buffer.from('89504e470d0a1a0a','hex');
const inflated=b=>{try{return inflateSync(b,{maxOutputLength:8*1024*1024});}catch{return Buffer.alloc(0);}};
/** The words kept beside a PNG's picture: its text, its camera data, its color profile, and anything after its end. */
function besidePicture(b){
 const out=[];let at=8;
 while(at+12<=b.length){
  const size=b.readUInt32BE(at),type=b.toString('latin1',at+4,at+8),end=at+12+size;if(end>b.length)break;
  const d=b.subarray(at+8,at+8+size),nul=d.indexOf(0);
  if(['zTXt','iCCP'].includes(type))out.push(d.subarray(0,nul),inflated(d.subarray(nul+2)));
  else if(type==='iTXt'){const packed=d[nul+1]===1,lang=d.indexOf(0,nul+3),key=d.indexOf(0,lang+1);out.push(d.subarray(0,key),packed?inflated(d.subarray(key+1)):d.subarray(key+1));}
  else if(!['IHDR','PLTE','IDAT','IEND'].includes(type))out.push(d);
  at=end;if(type==='IEND')break;
 }
 return [...out,b.subarray(at)];
}
/** A text file with a few empty bytes put into it is still a text file: the rest reads as text, and at most one byte in ten is empty. */
const stray=b=>{let n=0;for(const x of b)if(x===0)n++;return n*10<=b.length&&utf8(b)!==null;};
/** -> { texts: read in full, raw: other bytes, where only a long run means anything } */
function wordsIn(name,b){
 const wide=b[0]===0xff&&b[1]===0xfe?new TextDecoder('utf-16le').decode(b):b[0]===0xfe&&b[1]===0xff?new TextDecoder('utf-16be').decode(b):null,text=wide??(b.includes(0)&&!stray(b)?null:utf8(b));
 if(text===null)return {texts:b.subarray(0,8).equals(PNG)?besidePicture(b).map(x=>utf8(x)??x.toString('latin1')).flatMap(t=>[t.replace(/\0/g,' '),t]).map(t=>decoded(t,false)):[],raw:b.toString('latin1')};
 const inside=[...text.matchAll(/;base64,([A-Za-z0-9+/=]{16,})/g)].map(m=>wordsIn('',Buffer.from(m[1],'base64')));   // a picture or a file written into a text file
 return {texts:[decoded(text,false),...(text.includes('\0')?[decoded(text.replace(/\0/g,' '),false)]:[]),...(/\\[0-9a-f]/i.test(text)&&/\.(css|svg|html)$/.test(name)?[decoded(text,true)]:[]),...inside.flatMap(x=>x.texts)],raw:inside.map(x=>x.raw).join(' ')};
}

// ---------- what to look for ----------
const wordsOf=n=>decoded(n,false).toLowerCase().replace(/['’]/g,'').split(/[^a-z0-9]+/).filter(Boolean);
const either=w=>/[a-z]{3}s$/.test(w)?w.slice(0,-1):w;   // with or without its last s
/**
 * waiting: [{name, seasons}]; others: every other team name; ordinary(word): whether it is a word anyone writes.
 * -> marks for heldIn(). A part of a name counts when it is two or more of its words in a row, or one word that no other team and no ordinary writing uses.
 */
export function marksFor(waiting,{others=[],ordinary=()=>false}={}){
 const taken=new Set(others.flatMap(wordsOf)),runsTaken=others.map(o=>wordsOf(o).join(''));
 return waiting.map(({name,seasons})=>{
  const words=wordsOf(name),long=new Set(),alone=new Set(),add=run=>{const s=run.slice(0,-1).join('')+either(run.at(-1));if(s.length>=LONG)long.add(s);else alone.add(run.slice(0,-1).concat(either(run.at(-1))+'s?').join('[^a-z0-9]*'));};
  if(!words.length)refuse('A team name that waits has no letters to look for.');
  add(words);
  for(let i=0;i<words.length;i++)for(let j=i+1;j<words.length;j++)if(!SMALL.has(words[i])&&!SMALL.has(words[j])&&!runsTaken.some(o=>o.includes(words.slice(i,j+1).join(''))))add(words.slice(i,j+1));
  for(const w of words)if(w.length>=4&&!SMALL.has(w)&&!taken.has(w)&&!taken.has(either(w))&&!ordinary(w)){const one=either(w);alone.add(one===w?w+"(?:['’]?s)?":one+"['’]?s"+(one.length>=4&&!ordinary(one)?'?':''));}   // zorble, zorbles, zorble’s
  return {seasons:[...seasons].sort((a,b)=>a-b),long:[...long],alone:alone.size?RegExp('(?<![a-z])(?:'+[...alone].join('|')+')(?![a-z])'):null};
 });
}
/** The marks of the names that wait now, from the league's register. Every name on hold has to be found there, or nothing can be cleared. */
export function heldMarks(root){
 if(!HELD_NAMES.length)return [];
 const bytes=execFileSync('git',['cat-file','blob',REGISTER_PIN.blob],{cwd:root,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==REGISTER_PIN.blob)refuse('The ownership register differs from the approved one.');
 const waiting=new Map(),others=new Set();
 for(const r of JSON.parse(bytes.toString('utf8')).rows){const n=plainTeamName(r.team_name),k=n.toLowerCase();if(!isHeld(n)){others.add(n);continue;}if(!waiting.has(k))waiting.set(k,{name:n,seasons:new Set()});waiting.get(k).seasons.add(r.season);}
 if(waiting.size!==HELD_NAMES.length)refuse('A team name that waits for the commissioner isn’t in the register, so the build can’t be checked for it.');
 const src=path.join(root,'src'),own=fs.readdirSync(src,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()&&/\.(js|css|html)$/.test(e.name)).map(e=>apart(fs.readFileSync(path.join(e.parentPath,e.name),'utf8')));
 return marksFor([...waiting.values()],{others:[...others],ordinary:w=>{const re=RegExp('(?<![a-z])'+w+'(?![a-z])');return own.filter(t=>re.test(t)).length>=COMMON_FILES;}});
}

// ---------- the look itself ----------
const hit=(m,{texts,raw})=>m.long.some(run=>squash(raw).includes(run)||texts.some(t=>t.squashed.includes(run)))||!!m.alone&&texts.some(t=>m.alone.test(t.lower)||m.alone.test(t.words));
const ready=({texts,raw})=>({raw,texts:texts.map(t=>({squashed:squash(t),lower:t.toLowerCase(),words:apart(t)}))});
/** files: Map of path -> bytes. -> [{file, seasons}]. A file whose own path has the name is told by a fingerprint of the path. */
export function heldIn(files,marks){
 const out=[];
 for(const [file,bytes] of files){
  const label=ready({texts:[decoded(file,false)],raw:''}),body=ready(wordsIn(file,bytes)),named=marks.some(m=>hit(m,label));
  for(const m of marks)if(hit(m,label)||hit(m,body))out.push({file:named?'a file whose own path has it ('+createHash('sha256').update(file).digest('hex').slice(0,12)+')':file,seasons:m.seasons});
 }
 return out;
}
const span=s=>s.length===1?'season '+s[0]:'seasons '+(s.at(-1)-s[0]===s.length-1?s[0]+' to '+s.at(-1):s.join(', '));
export function refuseHeld(files,marks){
 const found=heldIn(files,marks);
 if(found.length)refuse('a team name that waits for the commissioner is in the build: '+found.map(f=>f.file+' ('+span(f.seasons)+')').join('; '));
 return files.size;
}
/** Every file under dir, whatever it is. A link is refused: what it points at isn't part of the build. */
export function everyFile(dir){
 return new Map(fs.readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>!e.isDirectory()).map(e=>{if(!e.isFile())refuse('the build contains a link or something that isn’t a file');const p=path.join(e.parentPath,e.name);return [path.relative(dir,p).split(path.sep).join('/'),fs.readFileSync(p)];}));
}
