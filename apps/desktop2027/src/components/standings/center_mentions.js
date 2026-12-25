// Which published UPS Center stories mention a player or a completed trade. Used by League › Transactions; a player's page can use playerStories() the same way.
// Only what an issue says in its own published words counts: a full name; and for a trade, one passage with a traded player, both teams and the trade itself. Without the issues' text there is nothing to find.
import {h} from '../../lib/dom.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {CENTER_ARTICLES} from '../../data/center_articles.js';
import {articleFor,hasArticle,issueHref} from './center_reader.js';
import {issueTitle} from './center_verified.js';
const plain=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,'\'').replace(/\s+/g,' ').toLowerCase();
const words=n=>typeof n==='string'?n:Array.isArray(n)?n.map(words).join(' '):n&&typeof n==='object'?Object.values(n).map(words).join(' '):'';
/** 'Last, First' and 'First Last' both read as 'first last'. */
export const spoken=name=>{const [last,first]=String(name).split(',').map(x=>x.trim());return first?first+' '+last:last;};
const says=(text,name)=>{const n=plain(name).trim();if(n.length<3)return false;for(let i=text.indexOf(n);i>=0;i=text.indexOf(n,i+1))if(!/[a-z0-9]/.test(text[i-1]??' ')&&!/[a-z0-9]/.test(text[i+n.length]??' '))return true;return false;};
const read=new WeakMap();
/** Every section with its text ready to search, newest issue first. */
function sections(center,all){
 if(!center||!all)return [];if(!read.has(all))read.set(all,center.issues.filter(i=>hasArticle(i,all)).sort((a,b)=>a.publishedOn<b.publishedOn?1:-1).flatMap(issue=>articleFor(issue,all).sections.map(s=>({issue,section:s.title,text:plain(s.title+'. '+words(s.body)),passages:s.body.map(b=>plain(words(b)))}))));
 return read.get(all);
}
/** One line per issue: [{issue, section}], the first section that says it. */
const perIssue=list=>list.filter((x,i)=>list.findIndex(y=>y.issue.id===x.issue.id)===i).map(({issue,section})=>({issue,section}));
export const playerStories=(center,name,all=CENTER_ARTICLES)=>perIssue(sections(center,all).filter(x=>says(x.text,spoken(name))));
const TRADE=/\b(trade[ds]?|trading|swap(ped)?|dealt|acquired?|in the deal)\b/;
/** Stories published on or after the trade with a passage that names a traded player, both teams and a trade. A team's own preview is about that team, so there the other team is enough. */
export function tradeStories(center,{day,teams,players},all=CENTER_ARTICLES){
 return perIssue(sections(center,all).filter(x=>x.issue.publishedOn>=day&&x.passages.some(t=>TRADE.test(t)&&players.some(p=>says(t,spoken(p)))&&teams.every(id=>id===x.issue.franchiseId||says(t,franchiseById(id).name)))));
}
const LONGEST=3;
/** "In UPS Center: Week 9, Week 10". Nothing at all when no story mentions it. */
export function StoryLinks(stories){
 if(!stories.length)return null;const list=stories.slice(0,LONGEST),label=i=>i.kind==='team'?franchiseById(i.franchiseId).name+' preview':issueTitle(i);
 return h('small',{class:'tx-stories'},h('span',{class:'muted'},'In UPS Center: '),list.map(({issue,section},i)=>[i?', ':'',h('a',{class:'ulink',href:issueHref(issue),title:section},label(issue))]),stories.length>LONGEST?h('span',{class:'muted'},' and '+(stories.length-LONGEST)+' more'):null);
}
