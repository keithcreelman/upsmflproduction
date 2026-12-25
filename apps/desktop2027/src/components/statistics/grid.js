// The research table: the shared table with a row of group names above the columns, and the picks, ranks and name held still while the rest scrolls sideways.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
/**
 * columns: as DataTable takes them, plus edge (true: a line before it), band (the group name over it, a string), bandExtra (a node beside that name) and hold (true: stays put on a wide screen).
 * Neighbors with the same band share one heading. The person's name column (id0) always stays put.
 */
export function Grid({columns,tableClass,...rest}){
 const node=DataTable({...rest,columns,tableClass:'st-research '+(tableClass??'')}),table=node.querySelector('table'),bands=[];
 columns.forEach((c,i)=>{const last=bands.at(-1);if(last&&last.name===(c.band??''))last.span++;else bands.push({name:c.band??'',extra:c.bandExtra??null,span:1,at:i});});
 if(bands.some(b=>b.name))table.tHead.prepend(h('tr',{class:'grp'},bands.map(b=>b.name?h('th',{scope:'colgroup',colspan:b.span,class:'gstart'},b.name,b.extra):h('td',{colspan:b.span}))));
 const starts=new Set([...bands.filter(b=>b.at&&b.name).map(b=>b.at),...columns.flatMap((c,i)=>c.edge?[i]:[])]),held=columns.map((c,i)=>c.hold?i:-1).filter(i=>i>=0);
 for(const row of table.rows){if(row.classList.contains('grp')||row.classList.contains('dt-more'))continue;
  for(const i of starts)row.cells[i]?.classList.add('gstart');
  held.forEach((i,n)=>row.cells[i]?.classList.add('st-hold','h'+n));}
 table.dataset.held=held.length;
 return node;
}
