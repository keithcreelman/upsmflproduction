// Rookie classes for the draft pages: the one shape every list is read into, the file an owner can bring, and a made-up class for trying the tools.
// Nothing here ranks a real player. The order of a list is the order its source published, and it says which source.
//
//   player: { id, name, pos|null, team|null, college|null, height|null, weight|null, age|null, nfl: [round, pick]|null, adp|null, adpDrafts|null, rank }
//     rank: the player's place in the list as published, 1 first. An owner's own ranks are kept apart from it (draft_board.js).
//     hold: for the made-up class only, a status to show ('On a UPS roster' or 'Selection pending')
import {position,nflTeam} from '../format/index.js';
export const FILE_COLUMNS=Object.freeze(['name','position','nfl_team','college','nfl_round','nfl_pick','tier','note']);
export const MOST_ROWS=400;
const POS=['WR','RB','LB','WR','QB','DB','TE','DL','RB','WR','DB','LB','DL','WR','TE','DB','RB','LB','DL','QB','DB','WR','PK','PN'],TEAMS=['BUF','NE','KC','DET','PHI','SEA','BAL','DAL','SF','MIN','NYJ','ATL'];
const two=n=>String(n).padStart(2,'0');
/** A made-up class. Every name says so. Three players show the statuses a real list can have. */
export const sampleClass=()=>Array.from({length:108},(_,i)=>({id:'s'+(i+1),name:'Sample Prospect '+two(i+1),pos:i===40?null:POS[i%POS.length],team:TEAMS[(i*5)%12],college:'Sample College '+(i%12+1),height:null,weight:null,age:null,
 nfl:i<96?[Math.floor(i/16)+1,i%16*2+1]:null,adp:null,adpDrafts:null,rank:i+1,...(i===30?{hold:'On a UPS roster'}:i===35?{hold:'Selection pending'}:{})}));
/** A published class in its published order: MFL's average draft position first, then where the NFL drafted him, then the rest by name. */
export function publishedOrder(rows){
 const spot=p=>p.nfl?p.nfl[0]*100+p.nfl[1]:9e9,adp=p=>p.adp??9e9;
 return [...rows].sort((a,b)=>adp(a)-adp(b)||spot(a)-spot(b)||a.name.localeCompare(b.name)).map((p,i)=>({...p,rank:i+1}));
}
/** Splits comma- or tab-separated text into rows. Quoted cells can hold commas, quotes and line breaks. */
export function cells(text){
 const src=String(text??'').replace(/^\ufeff/,''),tab=src.split('\n',1)[0].includes('\t')?'\t':',',rows=[[]];let cell='',quoted=false;
 const end=()=>{rows.at(-1).push(cell.trim());cell='';};
 for(let i=0;i<src.length;i++){const c=src[i];
  if(quoted){if(c==='"'&&src[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}
  else if(c==='"'&&!cell.trim())quoted=true;else if(c===tab)end();else if(c==='\n'){end();rows.push([]);}else if(c!=='\r')cell+=c;}
 end();return rows.filter(r=>r.some(Boolean));
}
const clean=(v,most)=>String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,most);
const key=v=>String(v).trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
const SAME={player:'name',player_name:'name',pos:'position',team:'nfl_team',nfl:'nfl_team',school:'college',round:'nfl_round',pick:'nfl_pick',notes:'note'};
/** An owner's own list. The first row names the columns; only the name is required, and the order of the rows is the order of the list.
 *  -> {rows: [{...player, tier, note}], problems: [words]}. A row that can't be read is left out and said so; nothing is guessed. */
export function readList(text){
 const [head,...body]=cells(text),problems=[];if(!head)return {rows:[],problems:['The file is empty.']};
 const cols=head.map(c=>SAME[key(c)]??key(c)),at=name=>cols.indexOf(name);
 if(at('name')<0)return {rows:[],problems:['The first row must name the columns, and one of them must be “name”.']};
 const rows=[],seen=new Set();
 body.slice(0,MOST_ROWS).forEach((r,i)=>{
  const get=name=>at(name)<0?'':r[at(name)]??'',line='Row '+(i+2)+': ',raw=clean(get('name'),60),name=raw.includes(', ')?raw.split(', ').reverse().join(' '):raw;
  if(!name){problems.push(line+'no name, so it was left out.');return;}
  const pos=position(get('position').toUpperCase())||null,k=(name+'|'+pos).toLowerCase();
  if(seen.has(k)){problems.push(line+name+' is already in the list, so it was left out.');return;}seen.add(k);
  if(get('position')&&!pos)problems.push(line+name+' has a position UPS doesn’t use ('+clean(get('position'),12)+'), so it shows as not known.');
  const whole=(v,max)=>/^\d{1,2}$/.test(v)&&+v>=1&&+v<=max?+v:null,round=whole(get('nfl_round'),7),pick=whole(get('nfl_pick'),50),tier=whole(get('tier'),20);
  if((get('nfl_round')||get('nfl_pick'))&&!(round&&pick))problems.push(line+name+' has an NFL draft position that can’t be read, so it was left blank.');
  rows.push({id:'m'+(rows.length+1),name,pos,team:nflTeam(get('nfl_team').toUpperCase())||null,college:clean(get('college'),60)||null,height:null,weight:null,age:null,nfl:round&&pick?[round,pick]:null,adp:null,adpDrafts:null,rank:rows.length+1,tier,note:clean(get('note'),200)||null});
 });
 if(body.length>MOST_ROWS)problems.push('Only the first '+MOST_ROWS+' rows were read.');
 if(!rows.length&&!problems.length)problems.push('There are no players under the first row.');
 return {rows,problems};
}
const quoted=v=>{const s=v==null?'':String(v),safe=/^[=+\-@]/.test(s)?"'"+s:s;return /[",\n]/.test(safe)?'"'+safe.replaceAll('"','""')+'"':safe;};
export const csv=rows=>rows.map(r=>r.map(quoted).join(',')).join('\n')+'\n';
