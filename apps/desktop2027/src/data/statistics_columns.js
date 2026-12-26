// Which columns the research table opens with for each position, which football figures they are, and which ones have a place but no figures yet.
// Pure data. A football figure comes from the saved box scores (statistics_model.js): per-game ones divide by NFL games, never by weeks with a UPS score.
import {opportunities} from './statistics_model.js';
// A sum needs every one of its parts: a part the box score doesn't have makes the sum unknown.
const add=(...keys)=>t=>keys.every(k=>Number.isFinite(t[k]))?keys.reduce((a,k)=>a+t[k],0):null,each=(...keys)=>(t,games)=>{const all=add(...keys)(t);return games&&all!==null?all/games:null;},part=(a,b,times=1)=>t=>t[b]?t[a]/t[b]*times:null;
const col=(key,label,value,decimals=0,sub=null,name=label)=>Object.freeze({key:'u:'+key,label,sub,value,decimals,name});
const TOUCHES=[col('car','Car/G',each('rush_att'),1),col('tgt','Tgt/G',each('targets'),1),col('yds','Yds',add('rush_yds','rec_yds'),0,null,'Yards'),col('td','TD',add('rush_tds','rec_tds'))];
const TKL=col('tkl','Tackles',add('def_tackles_total'),0,'solo + asst'),SOLO=col('solo','Solo',add('def_tackles_solo')),SACK=col('sk','Sacks',add('def_sacks'),1),HITS=col('qbh','QB hits',add('def_qb_hits')),TFL=col('tfl','TFL',add('def_tfl')),FF=col('ff','FF',add('def_ff')),PD=col('pd','PD',add('def_pass_def')),INT=col('int','INT',add('def_ints'));
const CATCH=[col('tgt','Tgt/G',each('targets'),1),col('share','Tgt share',part('targets','team_targets',100),1,'of the team'),col('rec','Rec',add('receptions')),col('yds','Yds',add('rush_yds','rec_yds'),0,null,'Yards'),col('td','TD',add('rush_tds','rec_tds'))];
/** The approved first football columns, by position. RB and DL are the approved ones exactly; the others follow the same pattern with what the position does. */
export const USE=Object.freeze({
 QB:[col('att','Att/G',each('pass_att'),1),col('car','Car/G',each('rush_att'),1),col('pyds','Pass yds',add('pass_yds')),col('ptd','Pass TD',add('pass_tds')),col('int','INT',add('pass_ints')),col('ryds','Rush yds',add('rush_yds')),col('rtd','Rush TD',add('rush_tds'))],
 RB:TOUCHES,WR:CATCH,TE:CATCH,'Flex-O':TOUCHES,
 PK:[col('fgag','FG att/G',each('fg_att'),1),col('fg','FG',add('fg_made')),col('fga','FG att',add('fg_att')),col('fgp','FG %',part('fg_made','fg_att',100),1),col('fifty','50+',add('fg_made_50plus')),col('xp','XP',add('xp_made'))],
 PN:[col('pg','Punts/G',each('punts'),1),col('punts','Punts',add('punts')),col('avg','Avg yds',part('punt_yds','punts'),1),col('in20','In 20',add('punt_inside20')),col('tb','Touchbacks',add('punt_tb'))],
 DL:[TKL,SOLO,SACK,HITS,TFL,FF],LB:[TKL,SOLO,TFL,SACK,PD,INT,FF],DB:[TKL,SOLO,PD,INT,FF,TFL,SACK],'Flex-IDP':[TKL,SOLO,SACK,TFL,PD,INT,FF],
});
export const isDefense=pos=>['DL','LB','DB','Flex-IDP'].includes(pos);
export const isKicking=pos=>['PK','PN'].includes(pos);
/** Places kept for figures that can't be shown. state: held, stored, review or na. why is what the menu says. */
export const WAITING=Object.freeze({
 snap:Object.freeze({label:'Snap %',state:'review',why:'Game-book snaps: the column, the filter, the rank and the signals are all withheld while the source is checked.'}),
 pressure:Object.freeze({label:'Pressures',state:'held',why:'Being repaired, and the source is under review.'}),
 missed:Object.freeze({label:'Missed tkl',state:'held',why:'Being repaired, and the source is under review.'}),
 safety:Object.freeze({label:'Safeties',state:'stored',why:'Not in the saved weekly table yet.'}),
 block:Object.freeze({label:'Blocked kicks',state:'stored',why:'Not in the saved weekly table yet.'}),
 xfp:Object.freeze({label:'xFP PPG',state:'na',why:'Expected points wait for approval to publish.'}),
});
/** The column groups a position opens with, in order. A column with no figures yet appears only when an owner asks for it in the column menu. */
export const standardGroups=pos=>pos==='all'?['ups','range','weekly']:isDefense(pos)?['ups','use']:['ups','use','weekly'];
/** Number filters offered for a position: [key, words]. Any of them hides rows and never changes a rank. */
export const filterChoices=pos=>[['points','Points'],['ppg','PPG'],...(pos==='all'?[]:USE[pos].filter(c=>!['Solo','Touchbacks','FG att'].includes(c.label)).slice(0,5).map(c=>[c.key,c.name])),...(isDefense(pos)?[]:[['top12','Top-12 weeks']])];
/** Filters that have a place and can't be used while the source is checked. */
export const withheldFilters=pos=>isDefense(pos)?['Snap % ≥','Defensive snaps / G ≥']:isKicking(pos)||pos==='all'?[]:['Snap % ≥'];
export {opportunities};
