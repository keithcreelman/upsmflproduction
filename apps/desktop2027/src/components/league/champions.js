// The champion of every finished season under the team name used that year. Titles are counted by team name here, because this copy has no owner names.
// Where the private history file is present, League › History credits each title to that season's owner instead (history.js).
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {TIERS} from '../../core/tier.js';
const FIRST=2010;                                   // UPS's first season, played as a redraft auction league; dynasty from the next one.
export const ERAS=Object.freeze(['All UPS seasons','Dynasty era 2011–']);
const NUMBERS=['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen','Twenty'];
const format=year=>year===FIRST?'Redraft auction':'Dynasty';
export const eraRows=(rows,era)=>era===ERAS[1]?rows.filter(r=>r.year>FIRST):rows;
/** Team names with more than one title, most first. */
export function repeatNames(rows){
 const by=new Map();for(const r of rows)by.set(r.teamName,[...(by.get(r.teamName)??[]),r.year]);
 return [...by].map(([teamName,years])=>({teamName,years:years.sort((a,b)=>a-b)})).sort((a,b)=>b.years.length-a.years.length||b.years.at(-1)-a.years.at(-1));
}
export function Champions(champions,season,era,onEra){
 const rows=eraRows(champions.rows,era),names=repeatNames(rows),top=names[0],oldest=rows.at(-1).year,newest=rows[0].year;
 const inProgress=season>newest?[{year:season,teamName:null}]:[];
 return h('div',{class:'ch',dataset:{tier:TIERS.verified.id}},
  h('div',{class:'ch-head'},h('div',null,h('p',{class:'ch-kicker'},'History · Champions'),h('h3',{class:'ch-title'},(NUMBERS[rows.length]??rows.length)+' champions since '+oldest),
    h('p',{class:'ch-dek'},'Every UPS title under the team name used that season. UPS began in 2010 as a redraft auction league. The dynasty era began in 2011.')),
   h('div',{class:'research-presets',role:'group','aria-label':'Era'},ERAS.map((e,i)=>h('button',{type:'button',class:'ubtn sm',id:'ch-era-'+i,'aria-pressed':String(e===era),on:{click:()=>onEra(e,'ch-era-'+i)}},e)))),
  h('section',{class:'ch-case','aria-label':'Trophy case'},h('div',{class:'ch-case-head'},h('h4',null,'Trophy case'),h('span',{class:'muted cap'},newest+' to '+oldest+' · team name that season')),
   h('ol',{class:'ch-pennants'},rows.map((r,i)=>h('li',{class:(i?'':'ch-reigning')+(r.year===FIRST?' ch-redraft':'')},h('b',null,r.year),h('span',null,r.teamName),r.year===FIRST?h('small',null,'Redraft auction'):i?null:h('small',null,'Reigning champion')))),
   h('dl',{class:'ch-facts'},[[rows.length,'champions, '+(era===ERAS[1]?'dynasty era':'all UPS seasons')],[names.length,'team names with a title'],[top.years.length,'most titles under one name · '+top.teamName+', '+top.years.join(', ')]].map(([n,label])=>h('div',null,h('dt',null,label),h('dd',null,n))))),
  h('div',{class:'ch-two'},h('section',null,h('h3',null,'Every champion'),DataTable({caption:'Every champion',tableClass:'dt-text ch-roll',rows:[...inProgress,...rows],columns:[{key:'year',label:'Season',render:r=>h('b',null,r.year)},{key:'format',label:'Format',render:r=>format(r.year)},{key:'teamName',label:'Champion, team name that year',id0:true,render:r=>r.teamName??h('span',{class:'muted'},'In progress · decided in Week 17')}]})),
   h('section',null,h('h3',null,'Titles by team name'),h('ul',{class:'lg-lines'},names.map(n=>h('li',null,h('span',null,h('b',{class:'ch-count'},n.years.length),n.teamName),h('span',{class:'muted num'},n.years.join(', '))))),h('p',{class:'muted cap'},'Counted by the team name on the title.'))));
}
