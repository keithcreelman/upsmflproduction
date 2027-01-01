// The build's own copy of each published UPS Center issue. The reading itself is src/data/center_words.js, shared with the page.
// Issues name owners, so they live in their own file (js/data/center_articles.js) and nowhere else in a build.
import {PINS} from './source_pins.mjs';
import {readPinnedFile} from './league_calendar_snapshot.mjs';
import {CENTER_SOURCE} from './center_snapshot.mjs';
import {reconcileArticle,reconcilePreview,readPublished,validateArticles as valid} from '../../src/data/center_words.js';
import {crestOf} from '../../src/data/center_now.js';
export {parse,NODE_TAGS,NODE_CLASSES,GRAPH_TONES,nodeText,reconcileArticle,reconcilePreview,ISSUE_ID} from '../../src/data/center_words.js';
const refuse=why=>{throw Error('UPS Center article refused: '+why);};
export const articlePath=id=>'site/wire/articles/'+id.slice(0,4)+'/'+id+'.html';
export const validateArticles=(a,snapshotDate=PINS.snapshotDate)=>valid(a,snapshotDate);
/** Every issue the reviewed list carries, at the pinned commit, each matching its pinned file hash. */
export function readTrackedArticles(cwd,center,pins=PINS){
 const index=JSON.parse(readPinnedFile(cwd,pins,CENTER_SOURCE,pins.league.center)),byId=new Map(index.articles.map(a=>[a.id,a]));
 const issues=center.issues,listed=Object.keys(pins.articles);
 if(JSON.stringify(issues.map(i=>i.id).sort())!==JSON.stringify([...listed].sort()))refuse('pinned issues differ from the published list');
 return validateArticles({snapshotDate:pins.snapshotDate,issues:issues.map(i=>{
  const entry=byId.get(i.id);if(entry?.status!=='live')refuse('issue is not published');
  const html=readPinnedFile(cwd,pins,articlePath(i.id),pins.articles[i.id]);
  // An issue laid out in a new way is read the way the page reads one on the day it comes out: all its words, its charts as their labels, its pictures counted as left out.
  try{return (i.kind==='weekly'?reconcileArticle:reconcilePreview)(html,entry);}catch{const a=readPublished(html,entry,{crest:crestOf});return {...a,headline:i.kind==='weekly'?null:a.headline,left:{links:a.left.links,pictures:a.left.pictures,notes:a.left.notes}};}
 })});
}
