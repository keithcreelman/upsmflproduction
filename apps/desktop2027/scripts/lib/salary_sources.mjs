// Does every salary in the contract history credit the record it really came from? A check of its own: it shares nothing with the code that writes the credits (scripts/contract_history_private.py).
// It takes the history the pages read and the private evidence for each step (scripts/salary_evidence_private.py), and works both ways: a credit needs its record, and a record that states a salary has to get the credit.
// What the commissioner’s log sheets worked out from a filing is the log’s, never the team’s: the evidence keeps the two apart (own, sheet).
// The build stops on any answer. A line names a contract ID and a step, never a person or a word of what anyone wrote.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {contractsOf} from '../../src/data/contract_history.js';

const KIND={agreement:'Contract agreement',extension:'Extension',restructure:'Restructure',mym:'Mid-Year Multi',loaded:'Contract loaded',pickupMulti:'Preseason Pickup Multi',salaryNow:'Current-year salary change',paused:'Season paused (suspension)',tag:'Tag',tagMatched:'Tag matched'};
const NAMED={filing:'the team’s filing',reply:'the commissioner’s reply',ruling:'a ruling',due:'what he was already due',bid:'his winning bid',log:'the commissioner’s log',mflText:'MFL’s contract text',mfl:'MFL’s record',mflOpen:'MFL’s record, not matched to the filing',thisSeason:'this season’s MFL record',rule:'the league’s rule',draftSlot:'his draft slot',worked:'worked out'};
const NEW_DEAL=new Set(['Contract agreement','Mid-Year Multi','Preseason Pickup Multi','Extension']);

/** Is this amount written in these words? "3 years", "2016" and "1st" are lengths, seasons and places, not pay. */
export function says(words,amount){
 const t=words.replace(/(?<![\d,/$])(\d)\s*-?\s*(yrs?|years?|y|seasons?|more)\b\.?/gi,' ').replace(/\b20\d\d\b|\b\d+(st|nd|rd|th)\b|\b(year|yr|y)\s?\d\b(?!\s*[,/\d])/gi,' '),n=String(amount).replace('.','\\.');
 return new RegExp(`(?<!\\d)(?<!\\d\\.)${n}(?:\\.0+)?(?!\\.?\\d)`).test(t)||new RegExp(`(?<!\\d)(?<!\\d\\.)${n},?000\\b`).test(t);
}
/** Which records state this season's pay on this step. later: what later steps of the contract made of that season. */
export function recordsFor(e,season,later=[]){
 const y=String(season),v=e.pay[y],team=(e.own??[]).filter(o=>o.by!=='reply'),read=team.some(o=>o.read),is=t=>t?.[y]===v,agreed=e.agreed?.[y]??[];
 const words=team.some(o=>o.words&&!o.read&&says(o.words,v)),bidOn=e.bid!=null&&e.bid===v,first=Number(y)===e.first&&Number(y)===Math.min(...Object.keys(e.pay).map(Number));
 const gone=later.findIndex(x=>x!==v),same=is(e.mfl)&&(gone<0||!later.slice(gone).includes(v));
 return {stated:team.some(o=>is(o.amounts)||is(o.read)),words,settledByEye:read||Boolean(e.not_said),reply:(e.own??[]).some(o=>o.by==='reply'&&is(o.read)),ruling:agreed[0]===v&&agreed[1]==='Ruling',ruled:agreed[0]===v&&agreed[1]==='Rule',due:is(e.due),
  bid:bidOn&&(first||is(e.mfl)),opening:bidOn&&first&&NEW_DEAL.has(e.kind),mfl:is(e.mfl),same,text:(e.text??[]).includes(v),now:is(e.now),from:e.from?.[y]??null,byRule:e.from?.[y]==='rule'||(e.kind==='Mid-Year Multi'&&Object.entries(e.from??{}).some(([z,h])=>h==='rule'&&e.pay[z]===v)),log:(e.sheet??[]).some(o=>is(o.amounts)),filed:team.length>0||e.filing===true};
}
/** One season's credit against its records. -> null when it is right, or what is wrong. */
export function wrongCredit(on,mflSame,e,season,later){
 const r=recordsFor(e,season,later),bad=[],filing=r.stated||(r.words&&!r.settledByEye);
 const backed={filing:r.stated||r.words,reply:r.reply,ruling:r.ruling,due:r.due,bid:r.bid,log:r.log,mflText:r.text,mfl:r.mfl||r.now,mflOpen:r.mfl&&r.filed,thisSeason:r.now,rule:r.ruled||r.byRule,draftSlot:r.from==='draft slot',worked:!r.same&&!(r.from==='record'&&r.mfl)&&!r.byRule};
 if(!Object.hasOwn(backed,on))return 'credits something this check doesn’t know';
 if(!backed[on])bad.push('credits '+NAMED[on]+', and no such record states it');
 // the first record that states it gets the credit, in this order
 const owed=filing?'filing':r.reply?'reply':r.ruling?'ruling':r.due?'due':r.opening?'bid':r.log&&on!=='bid'?'log':null;
 if(owed&&on!==owed)bad.push('credits '+NAMED[on]+', and '+NAMED[owed]+' states it');
 if(on==='mfl'&&r.filed&&e.kind!=='Tag')bad.push('credits '+NAMED.mfl+' as if no filing were on hand');
 // MFL showing the same amount is said beside the credit, and only when it does
 const own=['mfl','mflOpen','mflText','thisSeason'].includes(on);
 if(!own&&Boolean(mflSame)!==r.same)bad.push(mflSame?'says MFL shows the same, and it doesn’t':'MFL shows the same, and it doesn’t say so');
 if(own&&mflSame)bad.push('says MFL agrees with itself');
 return bad.length?bad.join('; '):null;
}
/** A step the page gives no credits for (a tag, or a deal with a season nobody knows) can still wear the "reconstructed" mark. -> null when that is right, or what is wrong. */
export function wrongMark(marked,e,season){
 const r=recordsFor(e,season),known=r.stated||r.words||r.reply||(e.agreed?.[String(season)]??[])[0]===e.pay[String(season)]||r.from==='filed'||r.due||r.opening||r.log||r.mfl||r.now||r.byRule;
 return marked===!known?null:marked?'marked reconstructed, and a record states it':'worked out, and not marked reconstructed';
}
/** Every credit in the history. -> {checked, marks: seasons with a mark to check and no credit, wrong: [text]}. book: the text of owner_book.txt. evidence: the parsed salary_evidence.json. */
export function checkSalarySources(book,evidence){
 const wrong=[],byContract=new Map(),used=new Set();let checked=0,marks=0;
 for(const [key,e] of Object.entries(evidence)){const [cid,step]=key.split(' '),id=cid.replace(/^0+/,'');if(!byContract.has(id))byContract.set(id,[]);byContract.get(id).push({key,step:Number(step),e});}
 for(const list of byContract.values())list.sort((a,b)=>a.step-b.step);
 for(const line of book.split('\n').slice(1)){
  if(!line)continue;
  for(const c of contractsOf(line.slice(0,line.indexOf('|')),book)){
   const steps=byContract.get(c.id)??[];let from=0;
   for(const ev of c.events){
    const rests=ev.behind?.rests??[];
    if(!rests.length){if(ev.kind!=='tag'&&ev.salaries.length&&ev.salaries.every(s=>s.salary!==null))wrong.push(`${c.id} ${ev.kind}: a salary that credits no record`);if(ev.salaries.length===0)continue;}
    const pay=ev.salaries.filter(s=>s.salary!==null).map(s=>s.season+':'+s.salary/1000).join(),i=steps.findIndex((s,n)=>n>=from&&s.e.kind===KIND[ev.kind]&&Object.entries(s.e.pay).filter(([,v])=>v!==null).map(([y,v])=>y+':'+v).join()===pay);
    if(i<0){if(rests.length)wrong.push(`${c.id} ${ev.kind}: no evidence on file for this step`);continue;}
    from=i+1;used.add(steps[i].key);
    if(!rests.length){for(const x of ev.salaries.filter(z=>z.salary!==null)){marks++;const why=wrongMark(x.worked===true,steps[i].e,x.season);if(why)wrong.push(`${steps[i].key}, ${x.season}: ${why}`);}continue;}
    if(rests.length!==ev.salaries.length)wrong.push(`${steps[i].key}: not every season credits a record`);
    for(const r of rests){checked++;const y=String(r.season),later=steps.slice(i+1).map(s=>s.e.pay[y]).filter(v=>v!=null),why=wrongCredit(r.on,r.mflSame,steps[i].e,r.season,later);if(why)wrong.push(`${steps[i].key}, ${r.season}: ${why}`);
     const marked=ev.salaries.find(s=>s.season===r.season)?.worked===true;if(marked!==(r.on==='worked'))wrong.push(`${steps[i].key}, ${r.season}: ${marked?'marked reconstructed, and it credits '+NAMED[r.on]:'worked out, and not marked reconstructed'}`);}
   }
  }
 }
 if(!checked)wrong.push('no salary in this history credits a record');
 return {checked,marks,wrong};
}
/** The private folder, held to its own digest. Throws unless every credit is right. -> how many were checked. */
export function proveSalarySources(dir,book,want){
 let b;try{b=fs.readFileSync(path.join(dir,'salary_evidence.json'));}catch{throw Error('Contract history refused: salary_evidence.json isn’t there');}
 if(createHash('sha256').update(b).digest('hex')!==want)throw Error('Contract history refused: salary_evidence.json isn’t the approved one');
 const {checked,wrong}=checkSalarySources(book,JSON.parse(b.toString('utf8')));
 if(wrong.length)throw Error(`Contract history refused: ${wrong.length} salaries credit the wrong record. ${wrong.slice(0,5).join(' | ')}`);
 return checked;
}
