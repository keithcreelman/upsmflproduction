// League › History on the league's own records: champions, owner careers, records, rivalries, division cycles and any past season.
// Results belong to whoever owned the team that season; today's owner of a franchise never inherits them. The numbers come from history_model.js.
// The same pages work without anyone's name (people.js): a season then carries its team name, and its owner is told by the team they have today or by their years.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {StatePanel} from '../state/state.js';
import {Identity} from '../identity/identity.js';
import {TIERS} from '../../core/tier.js';
import {plural,record,EN_DASH} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {fname} from './season_model.js';
import {people,hasNames,UNSETTLED_OWNER} from './people.js';
import {Mark,Ruled,Seg,Panel,pairs,go,Callout} from './parts.js';
import {ReportsLibrary} from './reports_library.js';
import {LEAGUE_TRACKERS,REPORT_STATES} from '../../data/reports.js';
import {ERAS,REDRAFT,careers,champions,titleCounts,records,rivalries,divisionSeasons,divisionCycle,cycleStarts,byStrength,finalTable,seasonOf,searchOwners,yearsText,pairedSeasons,nameRuns,sharedTitles,franchiseOwners,heldGames,highsByEra,SCORING_ERAS} from './history_model.js';
import {BenchBurns} from './bench_burns.js';
export {ReportsLibrary};export {ForecastHistory} from './forecast_history.js';
export const HISTORY_VIEWS=Object.freeze(['Champions','Owner careers','Records','Rivalries','Division cycles','Season archive','Reports Library']);
const WITH_ERA=['Champions','Owner careers','Records','Rivalries'];
const NUMBERS=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen','Twenty'];
const word=n=>NUMBERS[n]??String(n),small=n=>word(n).toLowerCase();
export const ord=n=>n+(n%100>10&&n%100<14?'th':{1:'st',2:'nd',3:'rd'}[n%10]??'th');
export const share=n=>n==null?EN_DASH:n===1?'1.000':n.toFixed(3).slice(1);
const f1=n=>n.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});
const rec=r=>record(...r),said=(...text)=>h('p',{class:'hs-note'},...text),listed=years=>years.length?years.join(', '):'None';
const span=(a,b)=>a===b?String(a):a+EN_DASH+b;
export const myOwner=(history,me)=>history.owners.find(o=>o.now===me)??null;
const pick=(id,label,options,value,onChange)=>h('span',{class:'hs-pick'},h('label',{for:id,class:'cap muted'},label),h('select',{class:'field',id,on:{change:e=>onChange(e.target.value)}},options.map(([v,text])=>h('option',{value:v,selected:String(v)===String(value)},text))));
const archive=year=>'#/league/history/season-archive/'+year;
const ofDynasty=era=>era===ERAS[1];
const mark=id=>id?Identity({franchise:franchiseById(id),slot:'tableCell',optional:true}):null;
export const headline=(view,past)=>({Champions:'League history · UPS founded 2010','Owner careers':'Owner careers · UPS founded 2010 · Dynasty era since 2011',Records:'Records and rivalries · regular season',Rivalries:'Rivalries by owner','Division cycles':'Division cycles · three seasons each','Season archive':'Seasons 2010 to '+past.through,'Reports Library':'Reports Library · every UPS report, one home each'})[view];

// ---------- Champions ----------
function ChampionsView({history,state,mine,next}){
 const rows=champions(history,state.era),titles=titleCounts(rows),all=titleCounts(champions(history)),dynasty=champions(history,ERAS[1]),who=people(history),named=hasNames(history),oldest=rows.at(-1).season,top=titles[0],era=ofDynasty(state.era),shared=sharedTitles(history,state.era)[0];
 const facts=[!era&&[rows.length,'champions, all UPS seasons'],!era&&[titles.length,'champion owners'],[dynasty.length,'Dynasty-era champions ('+span(dynasty.at(-1).season,dynasty[0].season)+')'],[titleCounts(dynasty).length,'Dynasty-era champion owners'],[top.years.length,'most titles by one owner · '+top.years.join(', ')]].filter(Boolean);
 const cells=(season,format,champion,owner,nth,today)=>[{node:h('a',{class:'rt-year',href:season<=history.through?archive(season):'#/game-day/playoffs'},season)},{node:format},{node:champion,head:true},...(named?[{node:owner}]:[]),{node:nth},{node:today}];
 return h('div',{class:'ch'},
  h('div',{class:'alm'},h('p',{class:'ch-kicker'},'History · Champions'),h('h3',{class:'ch-title'},word(rows.length)+' champions since '+oldest),
   h('p',{class:'ch-dek'},'Every UPS title under the team name used that season, credited to the owner who won it. '+(era?'The 2010 Redraft Auction season is left out of this view.':'UPS began in 2010 with its inaugural Redraft Auction season; the Dynasty era began in 2011.')),
   h('p',{class:'ch-by'},'Owners come from the league’s ownership record, season by season.')),
  h('section',{class:'ch-case','aria-label':'Trophy case'},h('div',{class:'ch-case-head'},h('h4',null,'Trophy case'),h('span',{class:'muted cap'},rows[0].season+' → '+oldest+' · team name that season')),
   h('ol',{class:'ch-pennants'},rows.map((r,i)=>h('li',{class:[i?'':'ch-reigning',r.season===REDRAFT?'ch-redraft':''].join(' ').trim()||null},h('b',null,r.season),h('span',null,r.label),h('small',null,'Owner’s '+ord(r.nth)+' title'),r.season===REDRAFT?Mark('redraft'):null))),
   h('dl',{class:'ch-facts'},facts.map(([n,label])=>h('div',null,h('dt',null,label),h('dd',null,n))))),
  h('div',{class:'ch-two'},h('section',null,h('h3',{class:'alm-h'},'Every champion'),
    Ruled({caption:'Every champion',className:'ch-roll',head:['Season','Format',{label:'Champion',sub:'team name that year'},...(named?['Owner']:[]),'Owner’s title','Owner today'],
     rows:[...(next?[{cls:'rt-now',cells:[{node:h('span',{class:'rt-year'},history.season)},'Dynasty',{node:next,span:named?4:3}]}]:[]),
      ...rows.map(r=>({cls:[r.season===REDRAFT?'rt-redraft':'',mine&&r.owner.id===mine.id?'mine':''].join(' ').trim(),cells:cells(r.season,r.season===REDRAFT?Mark('redraft'):'Dynasty',r.label,r.owner.name,ord(r.nth),who.get(r.owner.id).today)}))]}),
    said('Finishes come from the playoff and Hawktuah Bowl results. '+(era?'Switch to All UPS seasons to count the 2010 title.':'The 2010 title counts in official UPS history and in its owner’s lifetime total. It’s labeled because 2010 was a redraft auction league, not dynasty.')+' Open a season for its runner-up, standings and scores.')),
   h('section',null,h('h3',{class:'alm-h'},'Titles by owner'),h('ul',{class:'ch-owners'},titles.map(t=>{const p=who.get(t.owner.id),only=!era&&t.years.every(y=>y===REDRAFT);return h('li',null,h('b',{class:'ch-count'},t.years.length),h('span',null,h('b',null,named?t.owner.name:t.names.join(' and ')),h('small',null,t.years.join(', ')+(named?' · as '+t.names.join(' and '):''),only?[' · ',h('b',null,'0'),' in the Dynasty era']:null)),h('span',{class:'ch-today'},p.now?p.today:'Former owner'));})),
    said(shared?shared.list.map(r=>r.label+'’s '+r.season+' title').join(' and ')+' were both won by MFL franchise '+shared.id+', by '+small(new Set(shared.list.map(r=>r.owner.id)).size)+' different owners. They’re counted separately and never combined. ':'',era?'':'Switch to Dynasty era 2011– to count '+span(dynasty.at(-1).season,dynasty[0].season)+' only.'))));
}

// ---------- Owner careers ----------
/** Every season of one career, oldest first. A line starts a new team name. */
function FinishStrip(c){
 const kind=r=>r.finish===1?'champion':r.finish<=3?'top3':r.finish<=6?'bracket':null,words={champion:', champion',top3:', top three',bracket:', championship bracket'},starts=new Set(c.names.map(n=>n.from));
 return [h('ol',{class:'hs-strip','aria-label':'Finish by season'},c.rows.map(r=>h('li',{class:[kind(r)?'is-'+kind(r):'',starts.has(r.season)&&r.season!==c.from?'is-new':'',r.season===REDRAFT?'is-redraft':''].join(' ').trim()||null},h('b',null,r.finish,h('span',{class:'sr-only'},(words[kind(r)]??'')+' in ')),h('small',null,r.season)))),
  h('p',{class:'hs-key'},h('span',{class:'is-champion'},'champion'),h('span',{class:'is-top3'},'top 3'),h('span',{class:'is-bracket'},'championship bracket'),h('span',null,'number = final finish · bold line = new team name'+(c.from===REDRAFT?' · dotted = 2010 Redraft auction season':'')))];
}
function Career(history,id,mine,{brief=false,level='h3'}={}){
 const [all,dynasty]=ERAS.map(e=>careers(history,e).find(c=>c.owner.id===id)??null),who=people(history).get(id),line=(label,value,b)=>({cells:[{node:label,head:true},{node:b?h('b',null,value(all)):value(all),num:true},{node:dynasty?value(dynasty,true):'No season',num:true}]}),asNames=c=>c.titles.map(y=>y+' as '+c.rows.find(r=>r.season===y).label).join(', ');
 return h('section',{class:'hs-career','aria-label':who.full},h('div',{class:'hs-career-head'},h(level,null,who.title,mine?.id===id?[' ',h('span',{class:'po-you'},'You')]:null),h('p',null,(who.now?'current owner of '+fname(who.now):'former owner ('+span(all.from,all.to)+')')+' · '+(all.names.length===1?'one team name':small(all.names.length)+' team names, one career'))),
  h('ul',{class:'hs-names'},all.names.map(n=>h('li',null,h('b',null,n.label),h('small',null,span(n.from,n.to))))),
  Ruled({caption:who.full+', career totals',className:'hs-totals',head:[h('span',{class:'sr-only'},'Total'),{label:'All UPS seasons',num:true},{label:'Dynasty era 2011–',num:true}],rows:[line('Seasons',(c,short)=>short?c.seasons:c.seasons+' ('+yearsText(c.rows.map(r=>r.season))+')'),line('Titles',(c,short)=>short||!c.titles.length?h('b',null,c.titles.length):[h('b',null,c.titles.length),' · '+asNames(c)]),line('Top-3 finishes',c=>c.topThree),line('Championship-bracket finishes',c=>c.bracket),
   ...(brief?[]:[line('Runner-up',(c,short)=>c.runnerUps.length?c.runnerUps.length+(short?'':' · '+c.runnerUps.join(', ')):'0'),line('Hawktuah Bowl wins, 2016 on',(c,short)=>c.hawktuahWins.length?c.hawktuahWins.length+(short?'':' · '+c.hawktuahWins.join(', ')):'0'),line('Average finish',c=>c.average.toFixed(1)),line('Record',c=>rec(c.record)+' · '+share(c.recordPct)),line('All-Play',c=>rec(c.allPlay)+' · '+share(c.allPlayPct))])]}),
  FinishStrip(all));
}
function CareersView({history,state,set,mine}){
 const list=careers(history,state.era),every=careers(history),who=people(history),known=every.some(c=>c.owner.id===state.owner)?state.owner:mine?.id??list[0].owner.id,hits=h('div',{class:'hs-hits'}),count=h('p',{role:'status',class:'muted cap'}),named=hasNames(history);
 const find=h('input',{type:'search',class:'field',id:'hs-find',placeholder:named?'Owner or any team name':'Any team name, past or present',value:state.query??'',on:{input:e=>{state.query=e.target.value;fill();}}});
 function fill(){const asked=Boolean(state.query?.trim()),found=searchOwners(every,state.query??'');count.textContent=!asked?'Every team name ever used is searchable, past and present.':found.length?found.length+(found.length===1?' owner':' owners'):'No owner or team name matches.';
  hits.hidden=!found.length;hits.replaceChildren(h('ul',null,found.map(c=>h('li',null,h('button',{type:'button',id:'hs-owner-'+c.owner.id,'aria-pressed':String(c.owner.id===known),on:{click:()=>set({owner:c.owner.id},'hs-owner-'+c.owner.id)}},h('b',null,who.get(c.owner.id).title),h('small',null,c.names.map(n=>n.label+' · '+span(n.from,n.to)).join(', ')),h('small',null,c.owner.now?(c.names.at(-1).label===fname(c.owner.now)?'':'same owner as ')+fname(c.owner.now)+' today':'former owner'))))));}
 fill();
 const own=mine?every.find(c=>c.owner.id===mine.id):null,d=own&&careers(history,ERAS[1]).find(c=>c.owner.id===mine.id),totals=c=>c.seasons+' seasons · '+c.titles.length+(c.titles.length===1?' title':' titles')+' · '+c.topThree+' top-3 finishes',shared=sharedTitles(history,state.era);
 return [h('div',{class:'hs-split'},h('aside',{class:'hs-side'},h('label',{for:'hs-find',class:'sr-only'},'Find an owner'),find,count,hits,
    own?Panel('Your career',h('ul',{class:'hs-runs'},own.names.map(n=>h('li',null,h('b',null,n.label),h('small',null,span(n.from,n.to))))),h('p',null,totals(own)),own.from===REDRAFT&&d?h('p',null,'Dynasty era: '+totals(d)+'. 2010 ('+own.names[0].label+') was the ',Mark('redraft'),' season.'):null):null,
    Panel('How credit works',h('p',null,'Championships, records and head-to-head results belong to the owner who earned them. An MFL franchise ID is administrative: a new owner doesn’t inherit the previous owner’s record.'),beingConfirmed(history))),
   h('div',{class:'hs-main'},Career(history,known,mine),
    shared.map(s=>{const owners=[...new Map(s.list.map(r=>[r.owner.id,r])).keys()];return h('section',null,h('h3',{class:'hs-sec'},'Same MFL franchise, '+small(owners.length)+' owners',h('small',null,'franchise '+s.id+' won titles in '+s.list.map(r=>r.season).join(' and '))),h('div',{class:'hs-pair'},owners.map(id=>Career(history,id,mine,{brief:true,level:'h4'}))));}),
    mine&&known!==mine.id?h('section',null,h('h3',{class:'hs-sec'},'Your career',h('small',null,small(own.names.length)+(own.names.length===1?' team name':' team names')+(own.from===REDRAFT?' · began in the 2010 Redraft auction season':''))),Career(history,mine.id,mine,{level:'h4'})):null)),
  h('h3',{class:'hs-sec'},'Every owner',h('small',null,state.era)),DataTable({caption:'Every owner, '+state.era,tableClass:'dt-text hs-wide',sort:{key:'titles',dir:'desc'},rows:list,mineKey:c=>c.owner.id===mine?.id,columns:[{key:'owner',label:named?'Owner':'Owner of',id0:true,sortable:true,sortValue:c=>who.get(c.owner.id).title,render:c=>h('button',{type:'button',class:'fr-open fr-link',on:{click:()=>set({owner:c.owner.id,query:''},'hs-owner-'+c.owner.id)}},who.get(c.owner.id).title)},{key:'today',label:'Today',render:c=>who.get(c.owner.id).today},{key:'seasons',label:'Seasons',num:true,sortable:true,render:c=>String(c.seasons)},{key:'titles',label:'Titles',num:true,sortable:true,sortValue:c=>c.titles.length,render:c=>String(c.titles.length)},{key:'topThree',label:'Top 3',num:true,sortable:true,render:c=>String(c.topThree)},{key:'bracket',label:'Top 6',num:true,sortable:true,render:c=>String(c.bracket)},{key:'average',label:'Average finish',num:true,sortable:true,render:c=>c.average.toFixed(1)},{key:'recordPct',label:'Record',num:true,sortable:true,render:c=>rec(c.record)},{key:'allPlayPct',label:'All-Play %',num:true,sortable:true,render:c=>h('b',null,share(c.allPlayPct))}]}),
  h('details',{class:'hs-admin',id:'hs-admin'},h('summary',null,'Administrative view by MFL franchise ID'),Ruled({caption:'Owners of each MFL franchise',className:'rt-top',head:['Franchise','Owners and team names','Titles'],rows:franchiseOwners(history).map(f=>({cells:[{node:h('b',null,f.id),head:true},{node:h('ul',{class:'hs-runs'},f.runs.map(r=>h('li',null,h('b',null,named?who.get(r.owner).name:r.labels.join(' · ')),h('small',null,span(r.from,r.to)+(named?' · '+r.labels.join(' · '):who.get(r.owner).unsettled?' · '+UNSETTLED_OWNER:'')),notVerified(who.get(r.owner)))))},{node:f.titles.length?f.titles.join(', '):'None'}]}))}))];
}

// ---------- Records and rivalries ----------
function RivalCards(history,id,mine,era,limit=4){
 const who=people(history),rows=rivalries(history,id,era),you=id===mine?.id,me=who.get(id),name=you?'You':me.title,regular=r=>r.regular.reduce((a,b)=>a+b,0),games=n=>n+(n===1?' game':' games'),lead=r=>r.total[0]===r.total[1]?'Even':r.total[0]>r.total[1]?(you?'You lead':name+' leads'):'They lead';
 const theirs=r=>who.get(r.owner.id),part=r=>r.total[0]+r.total[1]+r.total[2]?(r.total[0]+r.total[2]/2)/r.count:0;
 return {rows,name,cards:h('ul',{class:'hs-cards'},rows.slice(0,limit).map(r=>h('li',null,h('p',{class:'hs-vs'},mark(me.now),h('b',null,name),h('span',{class:'hs-v'},'vs'),mark(theirs(r).now),h('b',null,theirs(r).title)),h('p',{class:'hs-score'},h('strong',{class:'num'},rec(r.total)),h('span',null,lead(r)+' · '+games(regular(r))+' in the regular season'+(r.count>regular(r)?', '+(r.count-regular(r))+' in the playoffs':''))),h('meter',{class:'hs-bar',min:0,max:1,value:part(r).toFixed(3),'aria-label':name+' won '+Math.round(part(r)*100)+'%'}),
   h('dl',{class:'hs-met'},[['Met in',yearsText(r.seasons)],[you?'Your names':'Names',r.mine.join(' · ')],['Their names',r.theirs.join(' · ')]].map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))))))};
}
const partial=(history,era)=>Callout('note','Regular-season pairings are on record for '+yearsText(pairedSeasons(history,era))+' only, so every series is partial. Playoff games are on record for every season. Credited by owner across new team names.');
/** A finish or record stays provisional while who owned that team that season isn't verified. */
const notVerified=o=>o.unsettled?[' ',Mark('provisional','Provisional · ownership not yet verified')]:null;
/** The games a series leaves out because one side's owner is still being confirmed, and why. */
function heldOut(history,id,era){
 const out=heldGames(history,id,era);if(!out.length)return null;
 return Callout('note',out.map(x=>UNSETTLED_OWNER+': '+x.team+', '+x.season+'. '+plural(x.count,'recorded game')+' against that team '+(x.count===1?'isn’t':'aren’t')+' in this list until the owner is confirmed.').join(' '));
}
function RecordsView({history,state,mine,snapshot,me}){
 const r=records(history,state.era),who=people(history),named=hasNames(history),best=r.best[0],isMine=x=>x.owner===mine?.id,eraName=ofDynasty(state.era)?'Dynasty era':'all UPS seasons',long=careers(history,state.era).filter(c=>c.seasons>=3).sort((a,b)=>b.allPlayPct-a.allPlayPct),id=mine?.id??long[0].owner.id,rival=RivalCards(history,id,mine,state.era);
 const team={key:'label',label:'Team',sub:'name that year',id0:true,render:x=>[x.label,notVerified(who.get(x.owner)),named?h('small',{class:'muted hs-under'},who.get(x.owner).name):null]},year={key:'season',label:'Season',render:x=>String(x.season)},table=(caption,rows,columns,grouping)=>DataTable({caption,tableClass:'dt-text hs-wide',rows,columns,mineKey:isMine,grouping});
 return [ofDynasty(state.era)?Callout('info','Dynasty era 2011–'+history.through+'. The 2010 Redraft auction season is left out of this view; switch to All UPS seasons to include it, labeled.'):null,
  h('div',{class:'hs-two'},h('div',null,h('h3',{class:'hs-sec'},'Record book',h('small',null,'regular season · All-Play % · team name that year')),
    h('div',{class:'hs-book'},h('section',{class:'hs-plaque','aria-label':'Best regular season'},h('p',null,h('b',null,'Best regular season, '+eraName)),h('strong',null,share(best.allPlayPct)),h('p',null,h('b',null,best.label),' · '+best.season+' · All-Play '+rec(best.allPlay)),h('p',null,(named?who.get(best.owner).name+' · ':'')+'finished '+ord(best.finish))),
     h('ol',{class:'hs-next',start:2},r.best.slice(1).map((x,i)=>h('li',null,h('i',null,i+2),h('span',null,h('b',null,x.label),' '+x.season,x.season===REDRAFT?[' ',Mark('redraft')]:null),h('b',{class:'num'},share(x.allPlayPct)))))),
    h('h3',{class:'hs-sec'},'Toughest regular seasons',h('small',null,eraName)),Ruled({caption:'Toughest regular seasons',className:'hs-tough',head:null,rows:r.worst.slice(0,3).map((x,i)=>({cls:isMine(x)?'mine':null,cells:[String(i+1),h('b',null,x.season),x.label,...(named?[who.get(x.owner).name]:[]),{node:h('b',null,share(x.allPlayPct)),num:true},{node:rec(x.allPlay),num:true}]}))}),
    h('h3',{class:'hs-sec'},'All-time All-Play by owner ',Mark('calculated'),h('small',null,eraName+', owners with 3+ seasons')),
    Ruled({caption:'All-time All-Play by owner',className:'hs-ap',head:['#',...(named?['Owner']:[]),'Latest team name',{label:'Seasons',num:true},{label:'All-Play',num:true},{label:'%',num:true},'Today'],rows:long.map((c,i)=>{const p=who.get(c.owner.id),you=c.owner.id===mine?.id;return {cls:you?'mine':null,cells:[String(i+1),...(named?[{node:you?h('b',null,'You'):p.name,head:true}]:[]),{node:p.last,head:!named},{node:c.seasons,num:true},{node:rec(c.allPlay),num:true},{node:h('b',null,share(c.allPlayPct)),num:true},p.now?p.today:'Former owner']};})}),
    said('All-Play compares each team with every team in its own season, so it holds up across scoring eras.'),
    h('details',{class:'po-how'},h('summary',null,'How All-Play is counted'),h('p',null,'Each regular-season week, a team’s score is compared with all eleven others: beating nine and losing to two makes that week 9–2. A tie counts half. Playoff weeks aren’t included.'))),
   h('div',null,h('h3',{class:'hs-sec'},id===mine?.id?'Your rivalries':'Rivalries',h('small',null,'series records vs other owners · most games first')),rival.rows.length?rival.cards:StatePanel({kind:'empty',title:'No recorded games'}),partial(history,state.era),heldOut(history,id,state.era),
    rival.rows.length>4?Ruled({caption:'Other series',head:['Other series',{label:'W–L',num:true},'Seasons met'],rows:rival.rows.slice(4).map(x=>({cells:[{node:h('span',{class:'hs-team'},mark(who.get(x.owner.id).now),who.get(x.owner.id).title),head:true},{node:h('b',null,rec(x.total)),num:true},yearsText(x.seasons)]}))}):null)),
  h('div',{class:'lg-two'},h('section',null,h('h3',{class:'hs-sec'},'Best records',h('small',null,'2011 on')),table('Best records',r.wins,[year,team,{key:'record',label:'Record',num:true,render:x=>h('b',null,rec(x.record))},{key:'recordPct',label:'Win %',num:true,render:x=>share(x.recordPct)},{key:'finish',label:'Finish',num:true,render:x=>ord(x.finish)}])),
   h('section',null,h('h3',{class:'hs-sec'},'Highest weekly scores',h('small',null,'kept apart by scoring era')),table('Highest weekly scores',highsByEra(history,state.era),[year,team,{key:'week',label:'Week',num:true,render:x=>String(x.week)},{key:'score',label:'Score',num:true,render:x=>h('b',null,x.score.toFixed(1))}],{groups:SCORING_ERAS.map(e=>e.name).filter(g=>highsByEra(history,state.era).some(w=>w.scoring===g)),key:x=>x.scoring,collapsed:new Set(),note:g=>h('span',{class:'lg-groupnote'},SCORING_ERAS.find(e=>e.name===g).note)}))),
  beingConfirmed(history),
  said('Scoring rules and lineups changed over the years, so weekly scores are only ranked inside one scoring era. Regular-season weeks only.'),
  BenchBurns(snapshot,me)];
}
function RivalriesView({history,state,set,mine}){
 const all=careers(history,state.era),who=people(history),id=all.some(c=>c.owner.id===state.rival)?state.rival:all.some(c=>c.owner.id===mine?.id)?mine.id:all[0].owner.id,{rows,cards}=RivalCards(history,id,mine,state.era,6);
 return [h('div',{class:'fo-controls'},pick('hs-rival','Rivalries of',all.map(c=>[c.owner.id,who.get(c.owner.id).full+(c.owner.id===mine?.id?' (you)':'')]).sort((a,b)=>a[1]<b[1]?-1:1),id,v=>set({rival:v},'hs-rival'))),
  rows.length?[h('h3',{class:'hs-sec'},id===mine?.id?'Your rivalries':'Rivalries',h('small',null,'series records vs other owners · most games first')),cards,partial(history,state.era),heldOut(history,id,state.era),
   h('h3',{class:'hs-sec'},'Every opponent'),DataTable({caption:'Every opponent',tableClass:'dt-text hs-wide',sort:{key:'count',dir:'desc'},rows,columns:[{key:'owner',label:'Opponent',id0:true,sortable:true,sortValue:r=>who.get(r.owner.id).title,render:r=>[who.get(r.owner.id).title,h('small',{class:'muted hs-under'},who.get(r.owner.id).today)]},{key:'count',label:'Games',num:true,sortable:true,render:r=>String(r.count)},{key:'total',label:'Record',num:true,render:r=>h('b',null,rec(r.total))},{key:'regular',label:'Regular season',num:true,render:r=>rec(r.regular)},{key:'playoff',label:'Playoffs',num:true,render:r=>r.playoff.some(Boolean)?rec(r.playoff):EN_DASH},{key:'last',label:'Last met',num:true,render:r=>{const g=r.games.reduce((a,b)=>b.season>a.season||b.season===a.season&&b.week>a.week?b:a);return g.season+', Week '+g.week;}}]})]:StatePanel({kind:'empty',title:'No recorded games'}),
  said('This season’s games aren’t counted yet.')];
}

// ---------- Division cycles and past seasons ----------
function CyclesView({history,state,set,mine}){
 const starts=cycleStarts(history),start=starts.includes(state.cycle)?state.cycle:starts[0],c=divisionCycle(history,start),who=people(history),named=hasNames(history),power=divisionSeasons(history).sort(byStrength),now=history.season>=starts[0]+3;
 const strength=(caption,rows)=>DataTable({caption,tableClass:'dt-text hs-wide',rows,columns:[{key:'season',label:'Season',render:d=>String(d.season)},{key:'name',label:'Division',id0:true,render:d=>[d.name,h('small',{class:'muted hs-under'},d.teams.map(t=>t.label).join(', '))]},{key:'strength',label:'All-Play %',num:true,render:d=>h('b',null,share(d.strength))},{key:'champion',label:'Champion',render:d=>d.champion?'Yes, '+d.champion.label:'No'}]});
 return [h('div',{class:'fo-controls'},pick('hs-cycle','Division cycle',starts.map(s=>[s,span(s,s+2)]),start,v=>set({cycle:Number(v)},'hs-cycle')),h('span',{class:'muted'},'Divisions are set for three seasons at a time.')),c.owners.some(o=>o.owner.unsettled)?beingConfirmed(history):null,
  h('div',{class:'lg-two'},h('section',null,h('h3',{class:'hs-sec'},'Divisions, '+span(c.start,c.end)),DataTable({caption:'Divisions, '+span(c.start,c.end),tableClass:'dt-text hs-wide',rows:c.divisions,columns:[{key:'name',label:'Division',id0:true,render:d=>[d.name,h('small',{class:'muted hs-under'},d.seasons.at(-1).teams.map(t=>t.label).join(', ')+' in '+d.seasons.at(-1).season)]},{key:'strength',label:'All-Play %',num:true,render:d=>h('b',null,share(d.strength))},{key:'titles',label:'Champions',render:d=>listed(d.titles)}]})),
   h('section',null,h('h3',{class:'hs-sec'},'Owners, '+span(c.start,c.end)),DataTable({caption:'Owners, '+span(c.start,c.end),tableClass:'dt-text hs-wide',mineKey:o=>o.owner.id===mine?.id,rows:c.owners,columns:[{key:'owner',label:named?'Owner':'Owner of',id0:true,render:o=>{const names=nameRuns(o.rows).map(n=>n.label).join(', ');return named?[who.get(o.owner.id).name,h('small',{class:'muted hs-under'},names)]:[names,h('small',{class:'muted hs-under'},who.get(o.owner.id).today)];}},{key:'seasons',label:'Seasons',num:true,render:o=>String(o.seasons)},{key:'allPlayPct',label:'All-Play %',num:true,render:o=>h('b',null,share(o.allPlayPct))},{key:'record',label:'Record',num:true,render:o=>rec(o.record)},{key:'average',label:'Average finish',num:true,render:o=>o.average.toFixed(1)},{key:'titles',label:'Titles',num:true,render:o=>String(o.titles.length)}]}))),
  h('div',{class:'lg-two'},h('section',null,h('h3',{class:'hs-sec'},'Ten strongest divisions'),strength('Ten strongest divisions',power.slice(0,10))),h('section',null,h('h3',{class:'hs-sec'},'Ten weakest divisions'),strength('Ten weakest divisions',power.slice(-10).reverse()))),
  said('Strength is the All-Play % of a division’s three teams together, for one regular season from 2011 on.'+(now?' The '+span(history.season,history.season+2)+' cycle joins when '+history.season+' is final.':''))];
}
/** Says which seasons have an owner the commissioner is still confirming. They're shown by that season's franchise and count toward nobody. */
function beingConfirmed(history,season=null){
 const runs=franchiseOwners(history).flatMap(f=>f.runs).filter(r=>people(history).get(r.owner).unsettled&&(season===null||season>=r.from&&season<=r.to));if(!runs.length)return null;
 return Callout('note',runs.map(r=>UNSETTLED_OWNER+': '+(season===null?r.labels.join(' and ')+', '+span(r.from,r.to)+'. '+(r.from===r.to?'That season is':'Those seasons are'):seasonOf(history,season).rows.find(x=>x.owner===r.owner).team+', '+season+'. That season is')+' shown by franchise and not in anyone’s career totals yet.').join(' '));
}
function ArchiveView({history,state,set,mine}){
 const years=history.seasons.map(s=>s.season).reverse(),asked=years.includes(state.season)?state.season:years[0],s=seasonOf(history,asked),rows=finalTable(s),who=people(history),named=hasNames(history),champ=rows[0],title=s.playoffs.filter(g=>g[1]===rows[0].id&&g[2]===rows[1].id||g[1]===rows[1].id&&g[2]===rows[0].id).at(-1),faced=rows.some(r=>r.opponent!==null),seeds=rows.some(r=>r.seed),i=years.indexOf(asked),matchups=faced?champ.record.reduce((a,b)=>a+b):null;
 const step=(n,text)=>h('button',{type:'button',class:'ubtn sm',id:'hs-step-'+(n<0?'next':'prev'),disabled:!years[i+n],on:{click:()=>set({season:years[i+n]},'hs-season')}},text);
 return [h('div',{class:'fo-controls'},pick('hs-season','Season',years.map(y=>[y,y+(y===REDRAFT?' · redraft auction':'')]),asked,v=>set({season:Number(v)},'hs-season')),step(1,'‹ Earlier'),step(-1,'Later ›'),h('span',{class:'muted cap hs-end'},'Viewing a past season')),
  h('div',{class:'hs-archive'},h('section',null,h('h3',{class:'sr-only'},asked+' final standings'),DataTable({caption:asked+' final standings',tableClass:'dt-text hs-wide',rows,mineKey:r=>r.owner===mine?.id,sort:{key:'finish',dir:'asc'},columns:[{key:'finish',label:'Final finish',sortable:true,render:r=>h('b',null,r.finish)},{key:'label',label:'Franchise',sub:asked+' name',id0:true,sortable:true,render:r=>[r.label,r.finish===1?[' ',Mark('official','Champion')]:null,notVerified(who.get(r.owner)),named?h('small',{class:'muted hs-under'},who.get(r.owner).name):null]},...(s.divisions?[{key:'division',label:'Division',sub:String(asked),sortable:true,render:r=>s.divisions[r.division]}]:[]),{key:'recordPct',label:'Record',num:true,sortable:true,render:r=>rec(r.record)},{key:'allPlayPct',label:'All-Play %',num:true,sortable:true,render:r=>h('b',null,share(r.allPlayPct))},{key:'points',label:'Points scored',num:true,sortable:true,render:r=>f1(r.points)},{key:'perWeek',label:'Pts / week',num:true,sortable:true,render:r=>f1(r.perWeek)},...(faced?[{key:'opponent',label:'Avg opponent',num:true,sortable:true,render:r=>f1(r.opponent)}]:[]),{key:'highs',label:'Weekly highs',num:true,sortable:true,render:r=>String(r.highs)},...(seeds?[{key:'seed',label:'Seed',sub:'MFL’s '+asked+' bracket',render:r=>r.seed??h('span',{class:'muted'},'Not recorded')}]:[])]}),
    said('Points scored are MFL’s totals for Weeks 1 to '+s.weeks+'. Pts / week = points scored ÷ '+s.weeks+'. '+(faced?'Avg opponent counts each scheduled opponent once per matchup ('+matchups+' matchups in '+asked+'). ':'Weekly opponents aren’t on record for '+asked+', so average opponent is left out. ')+(seeds?'':'Seeds aren’t on record for '+asked+', and they’re never worked out from the standings. '),Mark('calculated')),
    beingConfirmed(history,asked),
    asked===REDRAFT?Callout('note','2010 was a redraft auction season. Its weekly scores were read again from MFL: the league’s older saved All-Play file has mistakes in Weeks 1 to 6, so numbers copied from it won’t match.'):null),
   h('aside',{class:'hs-side'},Panel(asked+' champion',h('p',{class:'hs-champ'},h('strong',null,champ.label),h('span',null,(named?who.get(champ.owner).name+' · ':'')+who.get(champ.owner).today)),h('p',{class:'muted cap'},'Credited to the owner who won it.')),
    Panel('This season',pairs([['Title game',title?'Beat '+rows[1].label+', '+(title[1]===champ.id?[title[3],title[4]]:[title[4],title[3]]).map(n=>n.toFixed(1)).join(EN_DASH):'Not recorded'],['Runner-up',rows[1].label+(named?' · '+who.get(rows[1].owner).name:'')],['Most points',(r=>r.label+', '+f1(r.points))(rows.reduce((a,b)=>b.points>a.points?b:a))],['Best All-Play',(r=>r.label+', '+share(r.allPlayPct))(rows.reduce((a,b)=>b.allPlayPct>a.allPlayPct?b:a))],['Brackets',go('UPS Championship · Hawktuah Bowl','game-day/playoffs/'+asked)],['Weekly results','Not available yet'],['Transactions','Not available yet'],['UPS Center','No published '+asked+' issues']]))))];
}
const trackerColumns=[{key:'name',label:'Tracker',id0:true,render:r=>r.home?h('a',{class:'ulink',href:'#/'+r.home.href},r.name):r.name},{key:'answers',label:'What it shows'},{key:'state',label:'Status',render:r=>r.official&&r.state!=='ready'?Mark('none','Not connected yet'):Mark(r.state==='ready'?'official':'none',REPORT_STATES[r.state])},{key:'home',label:'Opens in',render:r=>r.home?r.home.label:EN_DASH}];
/** Two lists, never mixed: what teams did, and what the commissioner has decided. */
export const LeagueTrackers=()=>[false,true].flatMap(official=>[h('h3',{class:'hs-sec'},official?'Commissioner decisions':'League activity',h('small',null,official?'only what the commissioner has posted':'counted from league records; not a ruling')),
 DataTable({caption:official?'Commissioner decisions':'League activity',tableClass:'dt-text hs-wide',rows:LEAGUE_TRACKERS.filter(r=>r.official===official),columns:trackerColumns}),
 said(official?'A rule violation counts only once the commissioner has posted it. A tracker never makes one.':'Bids that lost, private offers, plans and tags nobody has submitted are never listed.')]);
const VIEWS={Champions:ChampionsView,'Owner careers':CareersView,Records:RecordsView,Rivalries:RivalriesView,'Division cycles':CyclesView,'Season archive':ArchiveView,'Reports Library':({state})=>ReportsLibrary(state)};
/** The era switch, for the views that have one. */
export const EraSwitch=({view,state,set})=>WITH_ERA.includes(view)?Seg({label:'Era',options:ERAS,value:state.era,id:'ch-era-',onChange:(era,focus)=>set({era},focus)}):null;
/** state: this visit's choices (era, owner, rival, cycle, season, query, report, group); set(change, focusId) redraws. next: words for the season being played, or null. */
export function LeagueHistory({history,view,me,state,set,next=null,snapshot=null}){
 return h('div',{class:'hs',dataset:{tier:TIERS.verified.id}},VIEWS[view]({history,state,set,next,snapshot,me,mine:myOwner(history,me)}));
}
