// The file for a view that has no list of its own to export: the tables on the page, as they read, in the order they are shown. Nothing hidden or withheld gets in.
import {announce} from '../../core/announcer.js';
import {plural} from '../../format/index.js';
import {controls,spring} from './ui.js';
import {ExportMenu,csvText,download} from './saved.js';
const SKIP='[aria-hidden="true"],[role="tooltip"],select,input,script,style';
/** What a cell says, in words. A mark with a name reads as its name. */
export function cellText(cell){
 const parts=[],walk=n=>{if(n.nodeType===3){parts.push(n.textContent);return;}if(n.nodeType!==1||n.matches(SKIP))return;if(n.matches('[role="img"][aria-label]')){parts.push(n.getAttribute('aria-label'));return;}n.childNodes.forEach(walk);};
 cell.childNodes.forEach(walk);return parts.join(' ').replace(/\s+/g,' ').replace(/ (?=[,.;:)%])/g,'').trim();
}
export function tableRows(table){return [...table.rows].filter(r=>!r.hidden&&r.checkVisibility()).map(r=>[...r.cells].flatMap(c=>[cellText(c),...Array(c.colSpan-1).fill('')]));}
/** Adds the Export menu to the view's first line of choices, when the view shows a table and doesn't already write its own file. */
export function addPageFile(host,{title,stamp}){
 if(host.querySelector('#stats-export')||!host.querySelector('table'))return;
 let line=host.querySelector('.st-line');
 if(!line){   // the older team views keep their own rows of choices: the menu goes on a line after the last one above the first table
  const parts=[...host.children],first=parts.findIndex(n=>n.matches('table')||n.querySelector('table')),choices=parts.slice(0,first).findLast(n=>n.querySelector('select,[role="group"]')||n.matches('[role="group"]'));
  line=controls(spring());if(choices)choices.after(line);else host.prepend(line);
 }
 line.append(ExportMenu(()=>{
  const tables=[...host.querySelectorAll('table')].filter(t=>t.checkVisibility()),rows=[['UPS Statistics · '+title],[stamp],['The tables as shown on the page. A dash or a blank is no figure, never a zero.']];
  for(const t of tables){const name=t.caption?.textContent.trim();rows.push([],...(name?[[name]]:[]),...tableRows(t));}
  download('ups-statistics-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.csv',csvText(rows));announce('stats-export:'+Date.now(),'Exported '+plural(tables.length,'table')+'.');
 },null));
}
