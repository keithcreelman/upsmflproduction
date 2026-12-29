// Turns a published UPS Center issue (weekly issues, team previews and the season forecast) into plain structured text for the in-app reader. The words are never
// rewritten. Used by the build (scripts/lib/center_articles.mjs, exact: anything new stops the build) and by the page for an issue published since
// (readPublished: anything new keeps its words). Nothing here is ever used as markup: a page draws the result as text.
// Left out, and counted where a reader would miss them: outside links and pictures, and the old page's navigation and scripts.
const refuse=why=>{throw Error('UPS Center article refused: '+why);};
const ENT={amp:'&',lt:'<',gt:'>',quot:'"',nbsp:'\u00a0',middot:'·',ndash:'–',mdash:'—',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',rarr:'→',minus:'−',hellip:'…',dagger:'†',times:'×',deg:'°',bull:'•',eacute:'é',frac12:'½',copy:'©',trade:'™',larr:'←',uarr:'↑',darr:'↓'};
const decode=(s,loose=false)=>s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(e[1]==='x'?parseInt(e.slice(2),16):Number(e.slice(1))):ENT[e]??(loose?'':refuse('unknown character code')));
const NONE=0;                                      // a node with no class holds 0 in that place
const VOID=new Set(['br','img','col','hr','wbr','source','input']);
/** Parser for the league's own generated markup. Strict: every opened tag must close in order. loose: closes what a browser would. */
export function parse(html,loose=false){
 const root={tag:'root',attrs:{},children:[]},stack=[root],re=/<!--[\s\S]*?-->|<svg\b(?<drawing>[^>]*)>[\s\S]*?<\/svg>|<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z][a-z0-9-]*(?:\s*=\s*"[^"]*")?)*)\s*\/?>|([^<]+)|(<)/gi;
 for(const m of html.matchAll(re)){
  const top=stack.at(-1),attrsOf=t=>{const o={};for(const a of t.matchAll(/([a-z][a-z0-9-]*)(?:\s*=\s*"([^"]*)")?/gi))o[a[1].toLowerCase()]=decode(a[2]??'',loose);return o;};
  if(m[1]!==undefined){top.children.push({tag:'svg',attrs:attrsOf(m[1]),children:[]});continue;} // a drawing is one thing; its own label says what it shows
  if(m[6]){if(!loose)refuse('unreadable markup');top.children.push('<');continue;}
  if(m[5]!==undefined){top.children.push(decode(m[5],loose));continue;}
  if(!m[3])continue;
  const tag=m[3].toLowerCase();
  if(m[2]){if(top.tag===tag)stack.pop();else if(stack.some(n=>n.tag===tag)){if(!loose)refuse('tags out of order');while(stack.pop().tag!==tag);}continue;} // a stray close with nothing open is ignored, as browsers do
  const attrs=attrsOf(m[4]);
  const node={tag,attrs,children:[]};top.children.push(node);if(!VOID.has(tag))stack.push(node);
 }
 if(stack.length!==1&&!loose)refuse('tag left open');
 return root;
}
// Source tag -> reader tag. Anything not listed refuses the build, so a new kind of content is reviewed before it is shown.
const TAG={div:'div',section:'div',article:'div',footer:'p',blockquote:'blockquote',figure:'div',figcaption:'div',span:'span',a:'span',b:'b',i:'i',small:'small',p:'p',br:'br',h2:'h4',h3:'h4',h4:'h4',ol:'ol',ul:'ul',li:'li',dl:'dl',dt:'dt',dd:'dd',table:'table',caption:'caption',thead:'thead',tbody:'tbody',tr:'tr',th:'th',td:'td',details:'details',summary:'summary'};
export const NODE_TAGS=Object.freeze(new Set([...Object.values(TAG),'crest','graph','axis']));
// Source classes the reader has a style for. The rest are layout helpers of the old page and are dropped with no text lost.
const CLASS={lt:'line',who:'who',caption:'cap',num:'num','qb-lead':'num',up:'up',down:'down','tx-tag':'tag',chat:'quote',meta:'meta',play:'play',pname:'pname',pmeta:'meta',div:'meta',card:'card',lead:'lead',bbl:'moves',bp:'num',bg:'num',side:'side',nm:'nm',rec:'meta',face:'face',final:'final',k:'meta',n:'big',m:'meta',pts:'pts',standings:'standings',st:'st','qb-vs':'versus','qb-side':'half','qb-mid':'meta','qb-owner':'nm','qb-total':'pts','hos-row':'row3','hos-head':'pair','hos-nums':'pair','pk-row':'row3','pk-strip':'strip','pk-c':'cell','pk-n':'cell','pk-0':'none','pk-scale':'strip','pk-bands':'bands','pk-band':'band','pk-lab':'sr-only','pk-dir':'meta','pk-side':'meta','qb-fig':'fig','tape-row':'tape','tape-val':'half','tape-label':'meta','tape-rank':'meta',src:'cap',bn:'name',t:'name',fr:'team',sub:'meta',prov:'meta','qb-table':'nums','vs-mid':'num','wk3-margin':'num',xline:'meta',xu:'meta',hx:'meta',sr:'sr-only'};
export const NODE_CLASSES=Object.freeze(new Set([...Object.values(CLASS),'bar','stack','long','rowhead','c2','c3','c4','c5','c6','c7','c8','c9','c10','c11','c12']));
const has=(n,c)=>(n.attrs.class??'').split(/\s+/).includes(c);
const classes=n=>{const out=new Set((n.attrs.class??'').split(/\s+/).map(c=>CLASS[c]).filter(Boolean)),style=n.attrs.style??'';
 if(/text-align:\s*right/.test(style))out.add('num');
 if(n.tag==='div'&&/display:\s*flex/.test(style)&&/space-between/.test(style))out.add('pair');
 if(n.attrs.colspan){const c=Number(n.attrs.colspan);if(!Number.isInteger(c)||c<1||c>12)refuse('table column span');if(c>1)out.add('c'+c);}
 return [...out].join(' ')||NONE;};
export const GRAPH_TONES=Object.freeze(new Set(['up','down','flat','won','need','open']));
export const nodeText=n=>typeof n==='string'?n:n[0]==='br'?' ':['crest','graph'].includes(n[0])?'':n[0]==='axis'?n[1].map(l=>l[1]).join(' '):n.slice(2).map(nodeText).join('');
const hasNotes=root=>find(root,n=>has(n,'wire-method'))?1:0;
const BLOCK=new Set(['div','p','ol','ul','dl','table','details','h4']);
/** Numbers line up on the right, words on the left, heading included. Some published tables right-align words; the reader does not. */
function alignColumns(kids,all){
 const rows=kids.filter(k=>k[0]==='thead'||k[0]==='tbody').flatMap(k=>k.slice(2).filter(r=>r[0]==='tr')),cols=[];
 const cells=r=>{let at=0;return r.slice(2).filter(Array.isArray).map(c=>{const span=Number(/\bc(\d+)\b/.exec(c[1]||'')?.[1]??1),o={c,at,span};at+=span;return o;});};
 for(const r of rows)for(const {c,at,span} of cells(r)){if(c[0]!=='td'||span>1)continue;const t=nodeText(c).trim(),x=cols[at]??={n:0,num:0,marked:all,max:0};if(!t)continue;x.n++;x.max=Math.max(x.max,t.length);if(!/[A-Za-z]{3}/.test(t)&&/[\d–—−-]/.test(t))x.num++;if(/\bnum\b/.test(c[1]||''))x.marked=true;}
 for(const r of rows)for(const {c,at,span} of cells(r)){
  const x=cols[at],on=span===1&&Boolean(x?.marked&&x.num>=x.n*0.6),rest=(c[1]||'').split(' ').filter(v=>v&&v!=='num');
  c[1]=(on?['num',...rest]:c[0]==='td'&&span===1&&x?.max>16?['long',...rest]:rest).join(' ')||NONE; // a column of longer text keeps a readable width on a phone
 }
}
const textIn=n=>typeof n==='string'?n:n.children.map(textIn).join(' ');
/** loose: a piece the reader has no drawing for keeps its words, and a chart is given as the words it was labeled with. Nothing written is lost and nothing is guessed. */
function convert(n,count){
 if(!count.loose)return exactly(n,count);
 const was={links:count.links,pictures:count.pictures};
 try{return exactly(n,count);}catch{Object.assign(count,was);}
 const {tag,attrs}=n,label=(attrs['aria-label']??'').trim();
 if(['script','style','iframe','video','audio','object','form','input','button','hr','wbr','source'].includes(tag))return [];
 if(tag==='img'){const team=count.crest?.(attrs.alt??'');if(team)return [['crest',team]];count.pictures++;return [];}
 if(label&&(tag==='svg'||attrs.role==='img'))return [['p','cap',label]];
 if(tag==='svg'){count.pictures++;return [];}
 const kids=n.children.flatMap(c=>convert(c,count));if(!kids.some(k=>typeof k!=='string'||k.trim()))return [];
 return ['a','span','b','i','em','strong','small','sup','sub','u'].includes(tag)?kids:[['div',0,...kids]];
}
function exactly(n,count){
 if(typeof n==='string'){const t=n.replace(/[^\S\u00a0]+/g,' ');return t?[t]:[];}
 const {tag,attrs}=n;
 if(tag==='nav'||tag==='col'||tag==='colgroup')return [];
 // A chart of numbers keeps every number, as the words the chart was labeled with. Other art is counted as a picture left out; a plain ornament is not.
 if(tag==='svg'){
  if(attrs['aria-hidden']==='true')return [];
  const label=attrs['aria-label']??'';if(attrs.role!=='img'||!label)refuse('unlabeled drawing');
  if(/ weekly scores, Weeks 1 to \d+: [\d., ]+$/.test(label))return [['p','cap',label]];
  count.pictures++;return [];
 }
 if(tag==='img'){
  const f=/^https:\/\/www48\.myfantasyleague\.com\/fflnetdynamic\d{4}\/74598_franchise_(?:logo|icon)(00(?:0[1-9]|1[0-2]))\.(?:png|jpg)$/.exec(attrs.src??'');
  if(f)return [['crest',f[1]]];
  if(!/^https:\/\/(?:a\.espncdn\.com\/combiner\/i\?img=\/i\/headshots\/nfl\/|i\.ytimg\.com\/vi\/)/.test(attrs.src??''))refuse('unrecognized picture');
  count.pictures++;return [];
 }
 // Buttons that only lead off the site. A link inside a sentence keeps its words.
 if(tag==='a'){if(!/^https:\/\//.test(attrs.href??''))refuse('unrecognized link');
  if(has(n,'clip')||has(n,'wire-play-watch')||(!attrs.class&&n.children.join('')==='open in Discord')){count.links++;return [];}
  if(!has(n,'rcpt')&&!has(n,'srcl'))refuse('unrecognized link');}
 if(tag==='i'&&has(n,'tri'))return [];
 if(!TAG[tag])refuse('unrecognized content: '+tag);
 // Drawn bars keep their exact positions (percent across), marks and meaning. Every number they show is also in the text beside them.
 const css=(x,k)=>{const v=new RegExp('(?:^|;)\\s*'+k+':\\s*([^;]+)').exec(x?.attrs?.style??'')?.[1];return v===undefined?null:v.trim();};
 const pct=v=>{const m=/^([\d.]+)%$/.exec(v??'');if(v!=='0'&&!m)refuse('drawn bar');return m?Number(m[1]):0;};
 if(has(n,'hos-track')){
  const part=c=>n.children.find(x=>x.attrs&&has(x,c)),w=part('hos-w'),need=part('hos-need'),open=part('hos-left'),line=part('hos-line');if(!w||!line)refuse('wins bar');
  return [['graph',[[0,pct(css(w,'width')),'won'],...(need?[[pct(css(need,'left')),pct(css(need,'width')),'need']]:[]),...(open?[[pct(css(open,'left')),pct(css(open,'width')),'open']]:[])],[pct(css(line,'left'))]]];
 }
 if(tag==='div'&&css(n,'height')==='14px'){
  const [bar,mark]=n.children,tone={'#3f7d4e':'up','#a8473a':'down','#7a6a5a':'flat'}[css(bar,'background')];if(n.children.length!==2||!tone)refuse('score bar');
  return [['graph',[[0,pct(css(bar,'width')),tone]],[pct(css(mark,'left'))]]];
 }
 if(tag==='div'&&css(n,'height')==='22px'){
  const [bar,mark]=n.children,m=/^calc\(([\d.]+)% - ([\d.]+)%\)$/.exec(css(bar,'width')??''),from=pct(css(bar,'left'));if(n.children.length!==2||!m||Number(m[2])!==from)refuse('range bar');
  return [['graph',[[from,Math.round((Number(m[1])-from)*100)/100,'flat']],[pct(css(mark,'left'))]]];
 }
 if(tag==='div'&&css(n,'height')==='16px')return [['axis',n.children.map(c=>[pct(css(c,'left')),c.children.join('')])]];
 if(tag==='br')return [['br']];
 // Two charts whose label repeats every number they draw: a two-way bar, and a table of positions. The label must match the drawing's own numbers.
 const shown=attrs.role==='img'?attrs['aria-label']??'':'',numbers=t=>(t.match(/\d+\.\d/g)??[]).sort().join(),agree=()=>{if(numbers(shown)!==numbers(textIn(n)))refuse('chart label differs from the chart');};
 const odds=/^Model estimate: ([^,%]+) (\d+\.\d)%, ([^,%]+) (\d+\.\d)%$/.exec(shown),spots=/^Week (\d+) projection by position, (.+) against (.+?): (.+)$/.exec(shown);
 if(odds){agree();const [,a,x,b,y]=odds;return [['div','pair',['span','nm',a+' '+x+'%'],['span','nm',b+' '+y+'%']],['div','bar',['graph',[[0,Number(x),'flat'],[Number(x),Number(y),'open']],[]]]];}
 if(spots){agree();const [,week,a,b,list]=spots,rows=list.split('; ').map(t=>/^([A-Za-z/]+) (\d+\.\d) to (\d+\.\d)$/.exec(t)??refuse('chart label'));
  return [['table',0,['caption',0,'Week '+week+', projected'],['thead',0,['tr',0,['th',0,'Position'],['th','num',a],['th','num',b]]],['tbody',0,...rows.map(([,p,x,y])=>['tr',0,['th','rowhead',p],['td','num',x],['td','num',y]])]]];}
 // the wins bar and the ranges are handled by their own shapes
 if(shown&&!/^Expected range: /.test(shown))refuse('unrecognized chart');
 const kids=n.children.flatMap(c=>convert(c,count));
 let cls=classes(n);
 if(attrs.role==='img')return [['div','bar',['p','sr-only',attrs['aria-label']],...kids]];
 if(has(n,'pk-0')&&!kids.length)return [['span',cls,['span','sr-only','no runs']]];
 if(tag==='div'&&!cls&&kids.some(k=>k[0]==='graph'))cls='bar';
 if(tag==='table')alignColumns(kids,has(n,'qb-table'));
 const inner=kids.filter((k,i)=>!(typeof k==='string'&&!k.trim()&&(BLOCK.has(tag)||['tr','thead','tbody'].includes(tag))&&(i===0||i===kids.length-1||Array.isArray(kids[i-1])&&BLOCK.has(kids[i-1][0]))));
 if(!inner.length&&tag!=='td'&&tag!=='th')return [];
 let out=TAG[tag];
 if(tag==='th'&&attrs.scope==='row')cls=cls?cls+' rowhead':'rowhead';
 if(out==='div'&&!cls&&inner.length===1&&Array.isArray(inner[0]))return inner; // a wrapper that only held one thing
 if((out==='span')&&!cls)return inner;
 return [[out,cls,...inner]];
}
const find=(n,test)=>{if(typeof n==='string')return null;if(test(n))return n;for(const c of n.children){const r=find(c,test);if(r)return r;}return null;};
const plainText=(n,count)=>convert(n,count).map(nodeText).join('').replace(/\s+/g,' ').trim();
/** One issue: {id, kicker, desk, dek, sections:[{title, body}], left:{links,pictures}}. */
export function reconcileArticle(html,entry){
 const start=html.indexOf('<body>'),end=html.indexOf('<script data-wire-runtime');
 if(start<0||end<start||html.slice(0,end).slice(start).includes('<script'))refuse('page shape');
 let inner=html.slice(start+6,end).trim();
 // The page and wrapper divs close before or after the runtime script depending on the issue.
 const opens=(inner.match(/<div\b/g)??[]).length-(inner.match(/<\/div>/g)??[]).length;if(opens<0||opens>2)refuse('page shape');
 const root=parse(inner+'</div>'.repeat(opens)),count={links:0,pictures:0,notes:hasNotes(root)};
 const wrap=find(root,n=>has(n,'uc')),hero=find(root,n=>n.tag==='header'&&has(n,'mast'));if(!wrap||!hero)refuse('masthead');
 const part=c=>{const n=find(hero,x=>has(x,c));if(!n)refuse('masthead '+c);return plainText(n,count);};
 const out={id:entry.id,headline:null,kicker:part('wire-eyebrow'),desk:part('show'),dek:part('wire-dek'),facts:[],sections:[],left:count};
 const sources=[];
 for(const n of wrap.children){
  if(typeof n==='string'){if(n.trim())refuse('text outside a section');continue;}
  // The old page's navigation and footer, and its production notes, which name internal files and systems.
  if(n===hero||n.tag==='nav'||n.tag==='footer'||has(n,'wire-topbar')||has(n,'wire-method'))continue;
  if(n.tag==='section'&&has(n,'wire-sec')){
   const label=n.children.find(c=>c.attrs&&has(c,'label'));if(!label||!n.attrs.id||!n.attrs['data-title'])refuse('section heading');
   const rest=label.children.filter(c=>!(c.attrs&&has(c,'seg')));
   const asides=rest.filter(c=>c.tag==='small'||c.attrs&&has(c,'prov')),title=rest.filter(c=>!asides.includes(c)).map(c=>plainText(typeof c==='string'?{tag:'span',attrs:{},children:[c]}:c,count)).join(' ').replace(/\s+/g,' ').trim();
   if(!title)refuse('section title');
   sources.push(n.attrs.id);
   out.sections.push({title,note:asides.map(c=>plainText(c,count).replace(/^—\s*/,'')).join(' · ')||null,body:n.children.filter(c=>c!==label).flatMap(c=>convert(c,count)).filter(c=>typeof c!=='string'||c.trim())});
  }else refuse('content outside a section');
 }
 const listed=entry.sections.map(s=>s.id);
 if(JSON.stringify(sources)!==JSON.stringify(listed))refuse('sections differ from the published index');
 return out;
}
// The preseason previews and the season forecast share a second, simpler page: text, quotes and titled tables.
const PLAIN=new Set(['b','table','thead','tbody','tr','th','td']);
const LONG_TEXT=40; // a table of four or more columns with cells this long reads better as one card per row on a phone
function convertPreview(n){
 if(typeof n==='string'){const t=n.replace(/[^\S\u00a0]+/g,' ');return t?[t]:[];}
 const {tag,attrs}=n,cls=attrs.class??'',words=()=>n.children.flatMap(convertPreview),solid=()=>words().filter(k=>typeof k!=='string'||k.trim()),only=kids=>{if(kids.some(k=>typeof k==='string'))refuse('text outside a table');return kids;};
 if(attrs.style||attrs.role||attrs.colspan||attrs.rowspan)refuse('unrecognized layout');
 if(tag==='span'&&cls==='wire-num')return words();
 if(tag==='p'&&!cls)return [['p',0,...words()]];
 if(tag==='blockquote'&&!cls){
  const by=n.children.at(-1),said=n.children.slice(0,-1);if(by?.tag!=='span'||by.attrs.class||!said.length)refuse('quote');
  return [['blockquote','quote',['p',0,...said.flatMap(convertPreview)],['p','cap',...by.children.flatMap(convertPreview)]]];
 }
 if(tag==='figure'&&(cls==='wire-fig'||cls==='wire-fig wire-stack')){
  const kids=only(solid()),at=kids.findIndex(k=>k[0]==='table');if(kids[0]?.[0]!=='h4'||at!==1)refuse('titled table');
  const rows=kids[1].slice(2).flatMap(k=>k.slice(2)),wide=rows[0].length-2>=4&&rows.slice(1).some(r=>r.slice(2).some(c=>nodeText(c).length>LONG_TEXT));
  if(rows.some(r=>r.length!==rows[0].length))refuse('table columns');
  return [kids[0],wide?['div','stack',kids[1]]:kids[1],...kids.slice(2)];
 }
 if(tag==='div'&&cls==='wire-fig-title')return [['h4',0,...words()]];
 if(tag==='div'&&cls==='wire-tablewrap')return only(solid());
 if(tag==='figcaption'&&!cls)return [['p','cap',...words()]];
 if(!PLAIN.has(tag)||(cls&&!(tag==='td'&&cls==='wire-num')))refuse('unrecognized content: '+tag);
 const kids=['table','thead','tbody','tr'].includes(tag)?only(solid()):words();
 if(tag==='table')alignColumns(kids,false);
 return [[tag,cls?'num':0,...kids]];
}
/** One preview or the forecast, in the same shape as a weekly issue plus its own headline and headline numbers. */
export function reconcilePreview(html,entry){
 const start=html.indexOf('<body>'),end=html.indexOf('</body>');if(start<0||end<start)refuse('page shape');
 const body=html.slice(start+6,end).replace(/<script\b[\s\S]*?<\/script>/g,'').trim(); // the old page's own script, never its words
 const root=parse(body),wrap=find(root,n=>has(n,'wire-article')),hero=find(root,n=>n.tag==='header'&&has(n,'wire-hero'));if(!wrap||!hero)refuse('masthead');
 const plain=n=>n.children.flatMap(c=>typeof c==='string'?[c]:c.tag==='small'?c.children:convertPreview(c)).map(nodeText).join('').replace(/\s+/g,' ').trim();
 const part=test=>{const n=find(hero,test);if(!n)refuse('masthead');return plain(n);};
 const known=n=>typeof n==='string'?!n.trim():n.tag==='h1'||['wire-eyebrow','wire-dek','wire-kpis'].includes(n.attrs.class);if(!hero.children.every(known))refuse('masthead');
 const facts=(find(hero,n=>has(n,'wire-kpis'))??refuse('headline numbers')).children.filter(k=>typeof k!=='string'||k.trim()).map(k=>{
  const v=c=>find(k,x=>has(x,c));if(!k.attrs||!has(k,'wire-kpi')||k.children.length!==2||!v('wire-kpi-l')||!v('wire-kpi-v'))refuse('headline numbers');return [plain(v('wire-kpi-l')),plain(v('wire-kpi-v'))];});
 const out={id:entry.id,headline:part(n=>n.tag==='h1'),kicker:part(n=>has(n,'wire-eyebrow')),desk:null,dek:part(n=>has(n,'wire-dek')),facts,sections:[],left:{links:0,pictures:0,notes:hasNotes(root)}},sources=[];
 for(const n of wrap.children){
  if(typeof n==='string'){if(n.trim())refuse('text outside a section');continue;}
  if(n===hero||n.tag==='nav'||n.tag==='footer'||has(n,'wire-topbar')||has(n,'wire-method'))continue;
  if(n.tag!=='section'||!has(n,'wire-sec'))refuse('content outside a section');
  const head=n.children.find(c=>c.tag==='h2'&&has(c,'wire-sechead'));if(!head||!n.attrs.id)refuse('section heading');
  const body=n.children.filter(c=>c!==head).flatMap(convertPreview).filter(c=>typeof c!=='string'||c.trim());if(body.some(c=>typeof c==='string'))refuse('text outside a paragraph');
  sources.push(n.attrs.id);out.sections.push({title:plain(head),note:null,body});
 }
 if(JSON.stringify(sources)!==JSON.stringify(entry.sections.map(s=>s.id)))refuse('sections differ from the published index');
 return out;
}
const SCRIPTS=/<(script|style)\b[\s\S]*?<\/\1>/g,LINKS=/(?:https?:\/\/|www\.)\S+/g;
const withoutLinks=n=>typeof n==='string'?n.replace(LINKS,'(link)'):n.map((x,i)=>i>1&&(typeof x==='string'||Array.isArray(x)&&typeof x[0]==='string')?withoutLinks(x):x);
/**
 * One published issue read on the day it comes out, whatever it holds: the exact reader first, and where the page has something new, its words in plain form.
 * entry: the published list's own row. crest(alt) -> a team's ID for its logo, or null. Throws only when nothing safe could be read.
 */
export function readPublished(html,entry,{crest=null}={}){
 const weekly=/-wk\d\d-ups-center$/.test(entry.id),own=/^UPS Center: Week \d+ · (.+)$/.exec(String(entry.title).replaceAll("'",'’'))?.[1]??null;
 const start=html.indexOf('<body>'),runtime=html.indexOf('<script data-wire-runtime'),end=runtime>start?runtime:html.indexOf('</body>');if(start<0||end<start)refuse('page shape');
 const root=parse(html.slice(start+6,end).replace(SCRIPTS,''),true),count={links:0,pictures:0,notes:hasNotes(root)};Object.defineProperties(count,{loose:{value:true},crest:{value:crest}});
 const hero=find(root,n=>n.tag==='header'),wrap=find(root,n=>has(n,'uc')||has(n,'wire-article'))??find(root,n=>has(n,'wire-wrap'))??root;
 const at=c=>{const n=hero&&find(hero,x=>has(x,c));return n?plainText(n,count):null;},line=t=>withoutLinks(String(t??'').replace(/\s+/g,' ').trim());
 const kpis=hero?find(hero,n=>has(n,'wire-kpis')):null,facts=(kpis?.children??[]).flatMap(k=>{const v=c=>typeof k==='string'?null:find(k,x=>has(x,c)),l=v('wire-kpi-l'),x=v('wire-kpi-v');return l&&x?[[line(plainText(l,count)),line(plainText(x,count))]]:[];});
 const out={id:entry.id,headline:line(weekly?own:entry.title)||null,kicker:line(entry.kicker||at('wire-eyebrow')),desk:line(at('show'))||null,dek:line(entry.dek||at('wire-dek')),facts:weekly?[]:facts,sections:[],left:count};
 const body=kids=>kids.flatMap(c=>convert(c,count)).map(withoutLinks).filter(c=>typeof c!=='string'||c.trim());
 const put=(title,note,b)=>{if(!b.length)return;if(title)out.sections.push({title:line(title),note:note?line(note):null,body:b});else if(out.sections.length)out.sections.at(-1).body.push(...b);else out.sections.push({title:out.headline??'In this issue',note:null,body:b});};
 const walk=n=>{
  if(typeof n==='string'){if(n.trim())put(null,null,[withoutLinks(n.trim())]);return;}
  if(n===hero||['nav','footer'].includes(n.tag)||has(n,'wire-topbar')||has(n,'wire-method'))return;
  if(n!==wrap&&find(n,x=>x!==n&&x.tag==='section')){n.children.forEach(walk);return;}
  if(n.tag!=='section'){put(null,null,body([n]));return;}
  const label=n.children.find(c=>c.attrs&&(has(c,'label')||c.tag==='h2')),rest=(label?.children??[]).filter(c=>!(c.attrs&&has(c,'seg'))),asides=rest.filter(c=>c.tag==='small'||c.attrs&&has(c,'prov'));
  const title=rest.filter(c=>!asides.includes(c)).map(c=>plainText(typeof c==='string'?{tag:'span',attrs:{},children:[c]}:c,count)).join(' ').replace(/\s+/g,' ').trim()||n.attrs['data-title']||null;
  put(title,asides.map(c=>plainText(c,count).replace(/^—\s*/,'')).join(' · ')||null,body(n.children.filter(c=>c!==label)));
 };
 wrap.children.forEach(walk);
 checkIssue(out);return out;
}
/** An issue's own picture: the first one built into its page that isn't a team's logo, as { src, alt }, or null. A picture kept somewhere else is never asked for. */
export const ART_MOST=300000;
export function pictureOf(html,crest=()=>null){
 for(const [tag] of String(html).replace(SCRIPTS,'').matchAll(/<img\b[^>]*>/g)){
  const src=/\bsrc="(data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)"/.exec(tag)?.[1],alt=/\balt="([^"<>]*)"/.exec(tag)?.[1]?.trim()??'';
  if(src&&alt&&src.length<=ART_MOST&&!/ logo$/i.test(alt)&&!crest(alt))return {src,alt};
 }
 return null;
}
/** The teams an issue pictures by their logos, in its own order, each once. */
export function teamsPictured(article){
 const out=[],walk=n=>{if(!Array.isArray(n))return;if(n[0]==='crest'){if(!out.includes(n[1]))out.push(n[1]);}else if(!['graph','axis','br'].includes(n[0]))n.slice(2).forEach(walk);};
 for(const s of article?.sections??[])s.body.forEach(walk);return out;
}
/** What the published list may call an issue. ISSUE_ID is the narrower set a build's own copy holds. */
export const PUBLISHED_ID=/^[a-z0-9][a-z0-9-]{2,60}$/;
export const ISSUE_ID=/^\d{4}-(?:wk\d\d-ups-center|team-00(?:0[1-9]|1[0-2])|season-forecast)$/;
/** The shape and characters the reader accepts: throws at anything else. */
export function checkIssue(i){
 const exact=(o,k)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).join()!==k)refuse('unexpected field');};
 const text=(t,max=6000)=>{if(typeof t!=='string'||t.length>max||/[\x00-\x1f\x7f]|https?:|www\.|[\w.+-]+@[\w-]+\.\w/.test(t))refuse('unsafe text');};
 const node=(n,depth)=>{
  if(typeof n==='string')return text(n);
  if(!Array.isArray(n)||depth>24||!NODE_TAGS.has(n[0]))refuse('unexpected content');
  if(n[0]==='br'){if(n.length!==1)refuse('unexpected content');return;}
  if(n[0]==='crest'){if(n.length!==2||!/^00(0[1-9]|1[0-2])$/.test(n[1]))refuse('franchise mark');return;}
  const at=v=>{if(!Number.isFinite(v)||v<0||v>100.01)refuse('bar position');};
  if(n[0]==='graph'){if(n.length!==3||!n[1].length)refuse('bar');for(const b of n[1]){if(b.length!==3||!GRAPH_TONES.has(b[2]))refuse('bar');at(b[0]);at(b[1]);}n[2].forEach(at);return;}
  if(n[0]==='axis'){if(n.length!==2)refuse('axis');for(const l of n[1]){at(l[0]);text(l[1],12);}return;}
  if(n[1]!==0&&(typeof n[1]!=='string'||n[1].split(' ').some(c=>!NODE_CLASSES.has(c))))refuse('unexpected style');
  for(const c of n.slice(2))node(c,depth+1);
 };
 exact(i,'id,headline,kicker,desk,dek,facts,sections,left');exact(i.left,'links,pictures,notes');
 if(!PUBLISHED_ID.test(i.id)||Object.values(i.left).some(v=>!Number.isInteger(v)))refuse('issue');
 [i.kicker,i.dek,i.desk,i.headline].forEach(t=>t===null||text(t,600));
 if(!Array.isArray(i.facts))refuse('headline numbers');for(const f of i.facts){if(f.length!==2)refuse('headline numbers');f.forEach(t=>text(t,60));}
 if(!i.sections.length)refuse('empty issue');
 for(const s of i.sections){exact(s,'title,note,body');text(s.title,200);if(s.note!==null)text(s.note,400);if(!s.body.length)refuse('empty section');s.body.forEach(n=>node(n,0));}
}
/** Every issue of a build: the same check, and the fields each kind must have. */
export function validateArticles(a,snapshotDate){
 if(!a||typeof a!=='object'||Object.keys(a).join()!=='snapshotDate,issues'||a.snapshotDate!==snapshotDate)refuse('date');
 if(!Array.isArray(a.issues)||!a.issues.length)refuse('no issues');
 for(const i of a.issues){
  checkIssue(i);const weekly=/-wk\d\d-/.test(i.id);
  if(!ISSUE_ID.test(i.id)||(i.headline===null)!==weekly||(i.desk===null)===weekly||weekly&&i.facts.length||i.kicker===null||i.dek===null)refuse('issue');
 }
 return a;
}
