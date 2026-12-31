// The five Front Office reports (R-9 to R-13, approved December 31, 2026): the views each has, the columns each view opens with, and every column that can be added. Pure lists: what a column holds is
// report_columns.js, and the weeks they cover are periods.js. A UPS view is never changed here by an owner; a change is for now until it is saved under a name.
export const REPORTS=Object.freeze({over:'Overview',cuts:'Contracts & Cuts',perf:'Performance',next:'Next Season',mat:'Matchups & Projections'});
export const REPORT_OF=Object.freeze(Object.fromEntries(Object.entries(REPORTS).map(([k,n])=>[n,k])));
export const VIEW_NAMES=Object.freeze({sum:'Summary',opp:'Opportunity',pro:'Production',eff:'Efficiency',con:'Consistency',tre:'Trends',deal:'Contracts',det:'Cuts in detail',val:'Value',who:'Players',posn:'By position',one:'One week',run:'Next four weeks'});
/** Positions as a report can be narrowed to them. */
export const SETS=Object.freeze({All:['QB','RB','WR','TE','DL','LB','DB','PK','PN'],Offense:['QB','RB','WR','TE'],Defense:['DL','LB','DB']});
export const PLACES=Object.freeze(['All','Offense','QB','RB','WR','TE','Defense','DL','LB','DB','PK','PN']);
export const inPlace=pos=>SETS[pos]??[pos];

const base=['l4','st','vol','volt'],con=['st','boom','below','bust','av','why'],D={sum:[...base,'sack','tfl'],pro:['vol','sack','tfl','qbh','pd','inti','ff'],con,tre:['tppg','tvol']};
const catcher=opp=>({sum:[...base,'rec','tshare','xf','pt','ez'],opp,pro:['rec','recyds','rectd',...(opp.includes('rush')?['rushyds']:[]),'td'],eff:['cepa','ypt','catchp'],con,tre:['tppg','tvol','txf','tts','tef']});
/** Performance, by position. PPG always stands first and isn't in these lists. A position has only the views it has statistics for. */
export const PERFORMANCE=Object.freeze({
 All:{sum:base,con,tre:['tppg','tvol']},Offense:{sum:[...base,'xf'],con,tre:['tppg','tvol','txf']},Defense:D,
 QB:{sum:[...base,'xf','db','rz5'],opp:['vol','passatt','rush','rz20','rz5','rzshare'],pro:['passyds','passtd','intt','rushyds','rushtd'],eff:['qepa','qcpoe','comp'],con:['st','t12','boom','below','bust','av','why'],tre:['tppg','tvol','txf','tef']},
 RB:{sum:[...base,'share','xf','ropp','rz5'],opp:['vol','rush','tgt','share','rz20','rz5','rzshare','tgt20','ez'],pro:['rushyds','rushtd','rec','recyds','rectd','td'],eff:['ropp','rsucc','ypr'],con,tre:['tppg','tvol','txf','trs','tts','tef']},
 WR:catcher(['tgt','tshare','rush','air','ashare','tgt20','ez']),TE:catcher(['tgt','tshare','air','ashare','tgt20','ez']),
 DL:{...D,sum:[...base,'qbh','sack','tfl']},LB:{...D,sum:[...base,'tfl','sack']},DB:{...D,sum:[...base,'pd','inti']},
 PK:{sum:[...base,'fgu45','fg4559','fg60','fgp'],pro:['vol','fg','xp','fgu45','fg4559','fg60','fgp'],con,tre:['tppg','tvol']},
 PN:{sum:[...base,'pavg','in20c','in10','in5'],pro:['vol','pavg','pnet','in20c','in10','in5'],con,tre:['tppg','tvol']},
});
export const RUN_OF_WEEKS=Object.freeze(['ru0','ru1','ru2','ru3']);
const FIXED=Object.freeze({
 cuts:{deal:['ct','sa0','y1','y2','cutc','gain','nxt','ac'],det:['off0','off1','off2','cu1','cwr','n0c','n1c','n2c'],val:['sar','ppg','st','av','ct']},
 next:{who:['nst','sa1','y2','keep','dec','ppg','age','pln'],posn:[]},
 mat:{one:['mg','ma','mp','mf','ms'],run:[...RUN_OF_WEEKS,'rav','mf']},
});
/** The views of one report, by key. Overview has one, which changes with the time of year. */
export const viewsOf=(report,pos='All')=>report==='perf'?PERFORMANCE[pos]:report==='over'?{all:[]}:FIXED[report];
/** The columns a view opens with. season: false once the UPS season is over, when there is no next game to ask about. weeks: how many of the four weeks are inside the UPS season. */
export function defaultColumns(report,view,{pos='All',season=true,weeks=4}={}){
 if(report==='over')return season?['ppg','l4','gm','pj','ac','y0','y1']:['ppg','st','ac','en','y0','y1'];
 if(report==='perf')return ['ppg',...PERFORMANCE[pos][view]];
 const list=FIXED[report][view];return report==='mat'&&view==='run'?list.filter(c=>!RUN_OF_WEEKS.includes(c)||RUN_OF_WEEKS.indexOf(c)<weeks):[...list];
}
/** The roster's older columns that have no approved replacement: still here to add, with the weeks they cover in their own headings. */
const OLDER={over:['tw','stat','bye','calls','pts','pr','fin'],perf:['pts','pr','con','fin','tr','sonly','age'],cuts:['tcv','epw','pcap','x1','tagv','eff','calls','stat'],next:['x1','tagv','calls','stat'],mat:['l4s','ah','po','lv']};
/** More of a position's own statistics than any view opens with. */
const MORE={All:['xf','share'],Offense:['share','rz5'],Defense:['solo','ast'],QB:['rz10','rztd','kneel'],RB:['rz10','rztd','ypr'],WR:[],TE:[],DL:['solo','ast','fr'],LB:['solo','ast','fr'],DB:['solo','ast','fr'],PK:['fga','fg50'],PN:['punts','in20p']};
/** Every column that can be on one view, in the order they are offered. */
export function columnPool(report,view,{pos='All',begun=false}={}){
 const older=OLDER[report].filter(c=>c!=='tw'||begun);
 const own=report==='over'?['ppg','l4','gm','pj','ac','y0','y1','sa0','aavc','st','en','vol','av']
  :report==='mat'?[...FIXED.mat[view],...(view==='run'?['ru4','ru5']:[]),'mo',...(view==='run'?['ms']:[]),'ct']
  :report==='cuts'?[...Object.values(FIXED.cuts).flat(),'y0','salr','aavc','cew','cer','gtc','erc','age','l4','vol']
  :report==='next'?[...FIXED.next.who,'y1','ct','cutc','nxt','aavc','st','av','l4','vol']
  :['ppg',...Object.values(PERFORMANCE[pos]).flat(),...(MORE[pos]??[])];
 return [...new Set([...own,...older])];
}
/** Columns whose figures follow the chosen period. A report with none of these on it shows no period. */
const TIMED=new Set(['ppg','l4','st','sonly','boom','below','bust','t12','av','why','vol','volt','xf','share','db','pt','in20c','pnet','tppg','tvol','txf','trs','tts','tef',...Object.values(PERFORMANCE).flatMap(v=>Object.values(v).flat()),...Object.values(MORE).flat()]);
export const isTimed=c=>TIMED.has(c),timed=cols=>cols.some(isTimed);
/** Which kinds of column are on, for the sentences that say what a period leaves out. */
export const LAST_FOUR=Object.freeze(['l4','volt','tppg','tvol','txf','trs','tts','tef']),SHARES=Object.freeze(['st','sonly','boom','below','bust','t12']);
/** Columns made from UPS scores: over the chosen period, over the whole season to date, and, in Matchups, from the weeks before the one shown. */
const SCORED=['ppg','xf',...SHARES],TO_DATE=['l4','tppg','txf','fin','l4s'],FORM=['mf','ms'];
/** The weeks whose UPS scores a report's columns use, as a test: (week) => true or false. week: Matchups' week, null elsewhere. */
export function scoresUsed(report,cols,P,week=null){
 const has=l=>cols.some(c=>l.includes(c)),ix=P.current,T=ix.through;
 if(report==='mat')return w=>week!==null&&w<=T&&(has(FORM)&&w<week&&(w>=week-4||w<=ix.regularThrough)||has(['mp'])&&w===week||has(['l4s','fin'])&&w<week);
 return w=>w<=T&&!P.past&&(has(TO_DATE)||has(SCORED)&&w>=P.from&&w<=P.to);
}
