// The shared NFL news answer (contract ups.nfl_stories.v1: ESPN's public RSS and reporters' Bluesky posts), read for a set of players. Pure. Nothing asks for it yet: news
// stays off (news_switch.js) until the commissioner approves a source. Players are matched by MFL id only, on the server; a name is never matched here.
const HOSTS={espn:/(^|\.)espn\.com$/,bluesky:/^bsky\.app$/},KINDS=['injury','availability','role','transaction','other'];
const safe=(source,url)=>{try{const u=new URL(url);return u.protocol==='https:'&&HOSTS[source]?.test(u.hostname)?u.href:null;}catch{return null;}};
/**
 * newsFor(answer, ids) -> {about: [card], mentioned: [card]} or null when there is no usable answer. One card for each piece of news, however many outlets carried it:
 * {id, headline, href, outlet, source, at, basis, kind, players: [mfl], more}. at is ISO; basis 'listed' means when ESPN last listed it, which is not when it was published.
 * about: news about one of them, injuries and the like before the rest, newest first. mentioned: stories that only name one of them, and lists and roundups.
 */
export function newsFor(answer,ids){
 if(answer?.ok!==true||answer.contract!=='ups.nfl_stories.v1'||!Array.isArray(answer.stories)||!Array.isArray(answer.groups))return null;
 const mine=new Set(ids),by=new Map(answer.stories.map(s=>[s.id,s])),about=[],mentioned=[];
 for(const g of answer.groups){
  const all=(g.stories??[]).map(id=>by.get(id)).filter(s=>s&&typeof s.headline==='string'&&s.headline.trim()&&safe(s.source,s.url)),lead=all.find(s=>s.id===g.lead)??all[0];if(!lead)continue;
  const named=role=>[...new Set(all.filter(s=>role!=='about'||!s.roundup).flatMap(s=>s.players??[]).filter(p=>(!role||p.role===role)&&mine.has(p.mfl)).map(p=>p.mfl))],main=named('about'),players=main.length?main:named();if(!players.length)continue;
  (main.length?about:mentioned).push({id:g.id,headline:lead.headline,href:safe(lead.source,lead.url),outlet:lead.outlet,source:lead.source,at:lead.published,basis:lead.time_basis,kind:KINDS.includes(g.kind)?g.kind:'other',priority:g.priority,players,more:all.length-1});
 }
 const newest=(a,b)=>a.at<b.at?1:a.at>b.at?-1:0,first=c=>c.priority==='high'?0:1;return {about:about.sort((a,b)=>first(a)-first(b)||newest(a,b)),mentioned:mentioned.sort(newest)};
}
/** "listed by ESPN" or "posted": never "published" for a time that isn't. */
export const timeWord=card=>card.basis==='published'?'posted':'listed';
/** Which sources didn't answer, by name, so a quiet list is never taken for no news. */
export const missingFrom=answer=>(answer?.sources??[]).filter(s=>!s.ok).map(s=>s.name);
