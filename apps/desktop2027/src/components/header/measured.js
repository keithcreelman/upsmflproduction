// Sizes for the header's panels that only the open page can tell: where the Search button is, and how much of the window is left below the bar.
// Written as rules in a sheet of the page's own (the site's security policy allows no inline style), the way Quick look and the plan panel are.
const sheets=new Map();
/** rules: {selector: {property: number of pixels}}. Writing a name again replaces what it said. */
export function measured(name,rules){
 if(!sheets.has(name)){const s=new CSSStyleSheet();sheets.set(name,s);document.adoptedStyleSheets=[...document.adoptedStyleSheets,s];}
 sheets.get(name).replaceSync(Object.entries(rules).map(([at,set])=>at+'{'+Object.entries(set).map(([k,v])=>k+':'+Math.round(v)+'px').join(';')+'}').join(''));
}
/** Keeps two sizes for every page: --ups-shell-top, where the header ends now, and --ups-shell-room, what is left of the window under it (and over the phone's bottom bar). */
export function followWindow(bar,below=()=>0){
 let was='';const look=()=>{const top=Math.max(0,bar.getBoundingClientRect().bottom),room=roomUnder(bar,{gap:0,below:below()}),now=Math.round(top)+' '+Math.round(room);if(now!==was){was=now;measured('window',{':root':{'--ups-shell-top':top,'--ups-shell-room':room}});}};
 look();addEventListener('resize',look);addEventListener('scroll',look,{passive:true});new ResizeObserver(look).observe(bar);
}
/** The most a panel may be tall: what is left of the window under the bar (and over the phone's bottom bar), and never less than a few rows. */
export const roomUnder=(bar,{gap=16,least=240,below=0}={})=>Math.max(least,innerHeight-Math.max(0,bar.getBoundingClientRect().bottom)-below-gap);
