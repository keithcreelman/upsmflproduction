// League pulse (R02 section 5; boards f02, f04, f05, f08): what teams did, newest first, every team alike. One blind-bid run is one line, and routine
// injured-reserve and taxi moves stay on the full list. Only recorded moves: a player or an amount that wasn't recorded is not filled in.
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {dateTimeLabel,moneyCompact,plural,position} from '../../format/index.js';
import {coverage} from '../standings/center_front.js';
import {pickLabel} from '../standings/transactions_verified.js';
/** UPS Wire on Home, in two parts that don't look alike: what teams did, and what has been published. UPS Center is the newspaper; this is the feed. */
export const Wire=(center,moves)=>[h('div',{class:'hwire-part'},h('div',{class:'hsec-h'},h('h3',null,'League pulse'),h('a',{class:'ulink',href:'#/league/transactions'},'All moves')),moves),
 center?h('div',{class:'hwire-part'},h('div',{class:'hsec-h'},h('h3',null,'Published coverage'),h('a',{class:'ulink',href:'#/ups-center/coverage'},'UPS Wire coverage')),h('ul',{class:'hwire'},coverage(center).map(([name,about,n])=>h('li',{class:n?null:'is-none'},h('b',{class:'num'},n),h('span',null,h('strong',null,name),h('small',null,about)))))):null];
const fname=id=>franchiseById(id)?.name??'Not available';
const RUN_SECONDS=600,SHOWN=5,QUIET=['ir','taxi','commissioner'];
/** The newest items: {kind, at, rows}. Wins from the same blind-bid run are one item. A trade is one item however many records name it. */
export function pulseItems(rows,count=SHOWN){
 const out=[];
 for(const r of rows??[]){
  if(QUIET.includes(r.kind))continue;
  const last=out.at(-1);
  if(r.kind==='blindBid'&&last?.kind==='blindBid'&&last.at-r.at<=RUN_SECONDS){last.rows.push(r);continue;}
  if(out.length===count)break;
  out.push({kind:r.kind,at:r.at,rows:[r]});
 }
 return out;
}
/** "Tucker Kraft TE", a pick, or traded salary. */
export function assetNames(transactions){
 const known=new Map(transactions.players.map(p=>['p'+p.playerId,[p.name,position(p.position)].filter(Boolean).join(' ')]));
 return ref=>ref[0]==='p'?known.get(ref)??'MFL player '+ref.slice(1):ref[0]==='m'?moneyCompact(Number(ref.slice(1)))+' in salary':pickLabel(ref);
}
/** Every award in a run, by team, the team that spent most first; within a team the highest bid first. */
export const runByTeam=rows=>{const by=new Map();for(const r of rows)by.set(r.franchiseId,[...(by.get(r.franchiseId)??[]),r]);const spent=l=>l.reduce((a,r)=>a+r.amount,0);return [...by].map(([id,l])=>[id,[...l].sort((a,b)=>b.amount-a.amount)]).sort((a,b)=>spent(b[1])-spent(a[1])||(a[0]<b[0]?-1:1));};
/** The run opened up: every player won, for how much, and who was released for him. Only awards MFL has posted; a losing or waiting bid is never here. */
const RunResults=(by,n,name,at)=>h('details',{class:'hrun','data-more':'run-'+at},h('summary',null,'See all '+plural(n,'result')),h('ul',{class:'hrun-teams'},by.map(([id,list])=>h('li',null,h('p',{class:'hrun-team'},Identity({franchise:franchiseById(id),slot:'tableCell'}),bold(id),h('span',{class:'muted'},plural(list.length,'player')+', '+moneyCompact(list.reduce((a,r)=>a+r.amount,0)))),
 h('ul',null,list.map(r=>h('li',null,h('b',{class:'num'},moneyCompact(r.amount)),h('span',null,'Won '+and(r.added.map(name)),h('small',{class:'muted'},r.removed.length?'Released '+and(r.removed.map(name)):'Nobody released')))))))),h('p',{class:'muted cap'},'Winning bids only. Losing bids are private.'));
const and=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' and '+xs.at(-1):xs[0];
const bold=id=>h('b',null,fname(id));
/** {verb, teams, text}: the words of one item. */
export function pulseWords(item,name){
 const r=item.rows[0],got=and(r.added.map(name)),left=and(r.removed.map(name)),paid=r.amount===null?'':' ('+moneyCompact(r.amount)+')';
 if(item.kind==='trade'){const side=(id,refs)=>[bold(id),refs.length?' get '+refs.map(name).join(' + '):' get nothing recorded'];return {verb:'Trade',teams:[r.franchiseId,r.partnerId],text:[...side(r.franchiseId,r.added),' · ',...side(r.partnerId,r.removed)]};}
 if(item.kind==='blindBid'&&item.rows.length>1){
  const by=runByTeam(item.rows);
  return {verb:'Bids',teams:by.slice(0,1).map(([id])=>id),text:[h('b',null,'Blind-bid run'),': '+plural(item.rows.length,'player')+' won by '+plural(by.length,'team')+', '+moneyCompact(item.rows.reduce((a,x)=>a+x.amount,0))+' in all'],more:RunResults(by,item.rows.length,name,item.at)};
 }
 if(item.kind==='blindBid')return {verb:'Bid',teams:[r.franchiseId],text:[bold(r.franchiseId),' won '+got+paid+(left?' · released '+left:'')]};
 if(item.kind==='freeAgentAuction'||item.kind==='expiredRookieAuction')return {verb:'Auction',teams:[r.franchiseId],text:[bold(r.franchiseId),' won '+got+paid]};
 if(item.kind==='draft')return {verb:'Pick',teams:[r.franchiseId],text:[bold(r.franchiseId),' selected '+got+(r.removed.length?' with '+left:'')]};
 return got?{verb:'Add',teams:[r.franchiseId],text:[bold(r.franchiseId),' added '+got+' (free agent)'+(left?' · released '+left:'')]}:{verb:'Release',teams:[r.franchiseId],text:[bold(r.franchiseId),' released '+left]};
}
export function PulseRows(transactions,{rows=transactions?.rows,count=SHOWN}={}){
 if(!transactions||!rows)return h('p',null,'Moves aren’t available.');
 const items=pulseItems(rows,count),name=assetNames(transactions);
 return items.length?h('ul',{class:'hpulse-list'},items.map(item=>{const w=pulseWords(item,name);
  return h('li',{class:'hpulse-row'},h('span',{class:'hpulse-marks','aria-hidden':'true'},w.teams.map(id=>Identity({franchise:franchiseById(id),slot:'tableCell'}))),
   h('div',null,h('p',null,h('span',{class:'hverb'},w.verb),' ',w.text),h('p',{class:'muted cap'},dateTimeLabel(new Date(item.at*1000))),w.more??null));})):h('p',null,'No moves yet this season.');
}
