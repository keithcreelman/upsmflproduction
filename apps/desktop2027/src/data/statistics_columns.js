// Which columns the research table opens with for each position, which football figures they are, and which ones have a place but no figures yet.
// Pure data. A football figure comes from the saved box scores (statistics_model.js): per-game ones divide by weeks with an MFL score, through aGame() in games.js and nowhere else.
import {opportunities} from './statistics_model.js';
import {ZONE} from './football_stats.js';
import {aGame} from './games.js';
import {shareKey} from './shares.js';
// One name for each statistic, at every position (approved December 30, 2026), and one quantity under each name: rushing and receiving yards together are never called receiving yards.
// The keys are the ones these columns have always had, so a saved view opens as it was saved.
// A sum needs every one of its parts: a part the box score doesn't have makes the sum unknown.
const add=(...keys)=>t=>keys.every(k=>Number.isFinite(t[k]))?keys.reduce((a,k)=>a+t[k],0):null,each=(...keys)=>Object.assign(add(...keys),{aGame:true}),part=(a,b,times=1)=>t=>t[b]?t[a]/t[b]*times:null;
const col=(key,label,value,decimals=0,sub=null,name=label)=>Object.freeze({key:'u:'+key,label,sub,value:b=>value.aGame?aGame(b,value):value(b.totals),decimals,name});
const RUSH=col('car','Rush att/G',each('rush_att'),1),TARGETS=col('tgt','Targets/G',each('targets'),1),YARDS=col('yds','Rush + rec yds',add('rush_yds','rec_yds')),TDS=col('td','TD',add('rush_tds','rec_tds'),0,'rush + rec','Rush + rec TD');
const TOUCHES=[RUSH,TARGETS,YARDS,TDS];
const TKL=col('tkl','Tackles',add('def_tackles_total'),0,'solo + asst'),SOLO=col('solo','Solo',add('def_tackles_solo')),SACK=col('sk','Sacks',add('def_sacks'),1),HITS=col('qbh','QB hits',add('def_qb_hits')),TFL=col('tfl','TFL',add('def_tfl')),FF=col('ff','FF',add('def_ff')),PD=col('pd','PD',add('def_pass_def')),INT=col('int','INT',add('def_ints'));
const CATCH=[TARGETS,col('share','Target share',t=>t[shareKey('targets')]??null,1,'of the team'),col('rec','Rec',add('receptions')),YARDS,TDS];
/** The approved first football columns, by position. RB and DL are the approved ones exactly; the others follow the same pattern with what the position does. */
export const USE=Object.freeze({
 QB:[col('att','Pass att/G',each('pass_att'),1),RUSH,col('pyds','Pass yds',add('pass_yds')),col('ptd','Pass TD',add('pass_tds')),col('int','INT thrown',add('pass_ints')),col('ryds','Rush yds',add('rush_yds')),col('rtd','Rush TD',add('rush_tds'))],
 RB:TOUCHES,WR:CATCH,TE:CATCH,'Flex-O':TOUCHES,
 PK:[col('fgag','FG att/G',each('fg_att'),1),col('fg','FG made',add('fg_made')),col('fga','FG att',add('fg_att')),col('fgp','FG %',part('fg_made','fg_att',100),1),col('fifty','FG 50+',add('fg_made_50plus')),col('xp','XP',add('xp_made'))],
 PN:[col('pg','Punts/G',each('punts'),1),col('punts','Punts',add('punts')),col('avg','Punt avg',part('punt_yds','punts'),1),col('in20','Punts in 20',add('punt_inside20')),col('tb','Touchbacks',add('punt_tb'))],
 DL:[TKL,SOLO,SACK,HITS,TFL,FF],LB:[TKL,SOLO,TFL,SACK,PD,INT,FF],DB:[TKL,SOLO,PD,INT,FF,TFL,SACK],'Flex-IDP':[TKL,SOLO,SACK,TFL,PD,INT,FF],
});
/**
 * What the every-figure groups call a statistic on this page. Their keys are made from the player page's longer names, so only what is printed changes. A statistic that isn't here keeps its own name.
 * Two groups can use one long name for two things (first downs, air yards, targets as a count and as a share), so the group is part of it.
 */
const NAMES=Object.freeze({
 Passing:{'Passing yards':'Pass yds','Passing TD':'Pass TD',Interceptions:'INT thrown','Completion rate':'Comp %',Attempts:'Pass att','Yards per attempt':'Yds/pass','Air yards':'Pass air yds','First downs':'Pass 1st downs','Interception rate':'INT thrown %'},
 Rushing:{'Rushing yards':'Rush yds',Carries:'Rush att','Yards per carry':'Yds/rush','Rushing TD':'Rush TD','First downs':'Rush 1st downs'},
 Receiving:{'Receiving yards':'Rec yds',Receptions:'Rec','Receiving TD':'Rec TD','Air yards':'Rec air yds','First downs':'Rec 1st downs'},
 'Share of his team':{Carries:'Rush share',Targets:'Target share',Receptions:'Rec share','Air yards':'Air yds share'},
 'Near the goal line':{'Red-zone carries':ZONE.rz20[0],'Carries inside the 10':ZONE.rz10[0],'Carries inside the 5':ZONE.rz5[0],'Red-zone rushing TD':ZONE.rztd[0],'Red-zone attempts':'Pass att in 20','Red-zone TD passes':'Pass TD in 20','Red-zone targets':'Targets in 20','Red-zone catches':'Rec in 20'},
 Scoring:{'Total TD':'Rush + rec TD'},
 Tackling:{'Solo tackles':'Solo','Tackles for loss':'TFL'},'Coverage and takeaways':{Interceptions:'INT','Passes defended':'PD','Forced fumbles':'FF'},
 'Field goals':{'Field goals made':'FG made','Field goal rate':'FG %',Attempts:'FG att','Made from 50+':'FG 50+'},'Extra points':{'Extra points made':'XP'},Punting:{'Average, yards':'Punt avg','Inside the 20':'Punts in 20','Inside the 10':'Punts in 10','Inside the 5':'Punts in 5'},
});
export const columnName=(group,label)=>NAMES[group]?.[label]??label;
/** Red-zone rushing, for one position at a time. Offered in the column menu and never one of the columns a position opens with. [key, label, line under it, field] */
export const ZONE_COLUMNS=Object.freeze([['r:in20','rz20','in20'],['r:in10','rz10','in10'],['r:in5','rz5','in5'],['r:td','rztd','td'],['r:share','rzshare','share']].map(([key,name,field])=>Object.freeze({key,label:ZONE[name][0],sub:ZONE[name][1],field})));
export const hasZone=pos=>pos==='QB'||pos==='RB';
/** The every-figure columns that are the same counts, so the two are never both on screen. */
export const SAME_AS_ZONE=Object.freeze(['s:Near the goal line:Red-zone carries','s:Near the goal line:Carries inside the 5']);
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
