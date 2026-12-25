// The check that keeps a team name that waits for the commissioner out of every private build. Both names here are made up,
// and so are their shapes. The real ones are never written, here or in a message.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {deflateSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {APP} from './lib/files.mjs';
import {marksFor,heldMarks,heldIn,refuseHeld,everyFile} from '../scripts/lib/held_names.mjs';
import {inspect} from '../scripts/deploy_hosted_snapshot.mjs';
import {sha256} from '../scripts/lib/dist_manifest.mjs';
const COMMON=new Set(['paper','north','gold','table']);
const MARKS=marksFor([{name:'The Gold-Zorbles',seasons:[2010]},{name:'North Paper',seasons:[2011,2012,2013]}],{others:['Gold Diggers','The Sample Team'],ordinary:w=>COMMON.has(w)});
const look=(file,body)=>heldIn(new Map([[file,Buffer.isBuffer(body)?body:Buffer.from(body)]]),MARKS).map(f=>f.seasons[0]);
const FIRST=[2010],SECOND=[2011];
const hex=(s,f)=>[...s].map(c=>f(c.codePointAt(0).toString(16))).join('');

test('a name that waits is found in every kind of file a build can hold, and in the file’s own path',()=>{
 for(const file of ['js/data/a.js','app.css','index.html','build.json','robots.txt','_headers','MANIFEST.sha256','art/a.svg','js/a.js.map','site.webmanifest','_routes.json','no-extension'])
  assert.deepEqual([look(file,'x "The Gold-Zorbles" y'),look(file,'x "North Paper" y')],[FIRST,SECOND],file);
 assert.deepEqual(look('art/north-paper.png',Buffer.from([1,2,3])),SECOND);
});
test('escapes, entities and URL encoding are undone, one inside another too',()=>{
 const n='North Paper',u=c=>'\\u'+c.padStart(4,'0');
 for(const [how,body] of Object.entries({unicode:hex(n,u),capitals:hex(n,c=>u(c).toUpperCase().replace('\\U','\\u')),braces:hex(n,c=>'\\u{'+c+'}'),bytes:hex(n,c=>'\\x'+c),'one letter':'N\\u006frth Paper',twice:hex(n,u).replaceAll('\\','\\\\'),
  'hex entities':hex(n,c=>'&#x'+c+';'),'number entities':[...n].map(c=>'&#'+c.charCodeAt(0)+';').join(''),'named space':'North&nbsp;Paper','soft hyphen':'No&shy;rth Paper','entity in an entity':'&amp;#78;orth Paper',
  url:encodeURIComponent(n),'url, every letter':hex(n,c=>'%'+c),'url twice':encodeURIComponent(encodeURIComponent(n)),plus:'?team=North+Paper','url in an escape':'\\u0025\\u0034\\u0065orth%20Paper'}))assert.deepEqual(look('a.js',body),SECOND,how);
 for(const f of ['a.css','a.svg','a.html'])assert.deepEqual(look(f,'content:"\\4e orth \\000050 aper"'),SECOND,f);
});
test('capitals, emoji, punctuation, spacing, accents and wide letters make no difference',()=>{
 for(const s of ['NORTH PAPER','north paper','northpaper','teamNorthPaper2012','North  \n Paper','N o r t h  P a p e r','North-Paper','North_Paper','"North","Paper"','North 🏆 Paper','Nor🏆th Pa\u200dper','Nörth Pàper','Ｎｏｒｔｈ Ｐａｐｅｒ','North\u00a0Paper',"'Nor'+'th Pa'+'per'",'North Paper’s','North Papers'])assert.deepEqual(look('a.js',s),SECOND,s);
 for(const s of ['the gold zorbles','TheGoldZorbles','The Gold Zorble','the.gold.zorbles'])assert.deepEqual(look('a.js',s),FIRST,s);
});
test('a telling part of a name is found; ordinary words, and words another team uses, are not',()=>{
 for(const s of ['the Zorbles won','ZORBLES','zorble’s','teamZorbles','Gold Zorbles','zor\\u0062les','{"n":"Zorbles🏆"}'])assert.deepEqual(look('a.js',s),FIRST,s);
 for(const s of ['The gold standard, the Gold Diggers','a paper plate up north','north of the paper mill','The Sample Team','the northern newspaper','zorblesque','background:gold;color:north','"paper","north"','Former name under review'])assert.deepEqual(look('a.js',s),[],s);
});
const chunk=(type,...d)=>{const b=Buffer.concat(d.map(x=>Buffer.from(x))),head=Buffer.alloc(8);head.writeUInt32BE(b.length);head.write(type,4,'latin1');return Buffer.concat([head,b,Buffer.alloc(4)]);};
const png=(...extra)=>Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.alloc(13)),...extra,chunk('IDAT',Buffer.alloc(40,7)),chunk('IEND')]);
test('the words kept beside a picture are read: plain, packed, camera data and what comes after the end',()=>{
 const n='The Zorbles',wide=Buffer.from(n,'utf16le');
 for(const [how,b] of Object.entries({tEXt:png(chunk('tEXt','Title\0'+n)),zTXt:png(chunk('zTXt','Title\0\0',deflateSync(n))),iTXt:png(chunk('iTXt','Title\0\0\0en\0Titel\0'+n)),'iTXt, packed':png(chunk('iTXt','Title\0\x01\0\0\0',deflateSync(n))),
  'iTXt, entities':png(chunk('iTXt','XML\0\0\0\0\0<x>&#90;orbles</x>')),eXIf:png(chunk('eXIf','MM\0*',wide)),'a color profile':png(chunk('iCCP',n+'\0\0',deflateSync('x'))),'an unknown part':png(chunk('teSt',n)),'after the end':Buffer.concat([png(),Buffer.from(n)])}))assert.deepEqual(look('a.png',b),FIRST,how);
 assert.deepEqual(look('a.png',png(chunk('tEXt','Title\0Gold paper'))),[]);assert.deepEqual(look('a.svg','<image href="data:image/png;base64,'+png(chunk('tEXt','Title\0'+n)).toString('base64')+'"/>'),FIRST,'a picture inside a drawing');
 // any other file that isn't text: a whole name, plain or two bytes a letter
 const noise=Buffer.from([0,255,254,1,0,200]);for(const e of ['latin1','utf16le'])assert.deepEqual(look('a.woff2',Buffer.concat([noise,Buffer.from('North Paper',e),noise])),SECOND,e);
 assert.deepEqual(look('a.txt',Buffer.from('\ufeffThe Zorbles','utf16le')),FIRST,'a text file with two bytes a letter');
});
test('a few empty bytes in a text file, and look-alike letters of other alphabets, hide nothing',()=>{
 for(const b of ['a line of ordinary words, then the zorbles won\0','the\0zorbles won, and other ordinary words','zor\0bles won, and some other ordinary words'])assert.deepEqual(look('a.js',b),FIRST,JSON.stringify(b));
 for(const s of ['z\u043erbles','Z\u043erbl\u0435\u0455','Z\u03bfrbles','z\\u043erbles','z&#1086;rbles'])assert.deepEqual(look('a.js',s),FIRST,s);
 assert.deepEqual(look('a.js','N\u043erth \u0420\u0430per'),SECOND);
 assert.deepEqual(look('a.js','\u0441\u043b\u043e\u0432\u043e and \u03bb\u03cc\u03b3\u03bf\u03c2, ordinary words of other alphabets'),[]);
});
test('what is found is told by file and season, never by name',()=>{
 const files=new Map([['js/a.js',Buffer.from('North Paper and the Zorbles')],['art/zorbles.svg',Buffer.from('<svg/>')],['ok.js',Buffer.from('fine')]]);
 assert.throws(()=>refuseHeld(files,MARKS),e=>/js\/a\.js \(season 2010\)/.test(e.message)&&/js\/a\.js \(seasons 2011 to 2013\)/.test(e.message)&&/own path has it \([0-9a-f]{12}\) \(season 2010\)/.test(e.message)&&!/zorble|north|paper/i.test(e.message)&&!e.message.includes('\n')&&!e.message.includes('ok.js'));
 assert.equal(refuseHeld(new Map([['ok.js',Buffer.from('fine')]]),MARKS),1);
});
test('an upload with one is refused, whatever the approved pin says; a build with one isn’t finished',()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'ups-held-names-')),put=(f,t)=>fs.writeFileSync(path.join(d,f),t,{mode:0o600});
 try{
  put('_headers','# N\\u006frth%20Paper\n');put('MANIFEST.sha256',sha256(fs.readFileSync(path.join(d,'_headers')))+'  _headers\n');const pin={manifest:sha256(fs.readFileSync(path.join(d,'MANIFEST.sha256')))};
  assert.throws(()=>inspect(d,pin,MARKS),e=>/waits for the commissioner is in the build: _headers \(seasons 2011 to 2013\)$/.test(e.message));
  put('_headers','# fine\n');put('MANIFEST.sha256',sha256(fs.readFileSync(path.join(d,'_headers')))+'  _headers\n');assert.throws(()=>inspect(d,{manifest:sha256(fs.readFileSync(path.join(d,'MANIFEST.sha256')))},MARKS),/allowlist/,'the other checks still run');
  assert.equal(everyFile(d).size,2);fs.symlinkSync(path.join(d,'_headers'),path.join(d,'link'));assert.throws(()=>everyFile(d),/link/);
 }finally{fs.rmSync(d,{recursive:true,force:true});}
 // Both scripts look with the register's own names, the build before it says it is ready.
 const at=(s,t)=>{const i=s.indexOf(t);assert.ok(i>0,t);return i;},build=fs.readFileSync(path.join(APP,'scripts/build_hosted_snapshot.mjs'),'utf8'),send=fs.readFileSync(path.join(APP,'scripts/deploy_hosted_snapshot.mjs'),'utf8');
 assert.ok(at(build,'buildCandidate(ROOT,dir')<at(build,'refuseHeld(everyFile(dir),heldMarks(ROOT))')&&at(build,'refuseHeld(everyFile(dir)')<at(build,"console.log('PRIVATE CANDIDATE"));
 assert.ok(at(send,'marks=heldMarks(ROOT)')<at(send,'refuseHeld(files,marks)')&&at(send,'refuseHeld(files,marks)')<at(send,"read('MANIFEST.sha256')"));
});
test('the real names: every one on hold is found in the register, and no tracked file of this app has one',()=>{
 const marks=heldMarks(APP);assert.equal(marks.length,2);
 const files=execFileSync('git',['ls-files','-z','.'],{cwd:APP,encoding:'utf8',maxBuffer:1<<24}).split('\0').filter(f=>f&&fs.existsSync(path.join(APP,f)));assert.ok(files.length>500);
 assert.deepEqual(heldIn(new Map(files.map(f=>[f,fs.readFileSync(path.join(APP,f))])),marks),[]);
 assert.throws(()=>marksFor([{name:'🏆',seasons:[2010]}]),/no letters/);
});
