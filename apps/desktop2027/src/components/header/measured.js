// Sizes for the header's panels that only the open page can tell: where the Search button is, and how much of the window is left below the bar.
// Written as rules in a sheet of the page's own (the site's security policy allows no inline style), the way Quick look and the plan panel are.
const sheets=new Map();
/** rules: {selector: {property: number of pixels}}. Writing a name again replaces what it said. */
export function measured(name,rules){
 if(!sheets.has(name)){const s=new CSSStyleSheet();sheets.set(name,s);document.adoptedStyleSheets=[...document.adoptedStyleSheets,s];}
 sheets.get(name).replaceSync(Object.entries(rules).map(([at,set])=>at+'{'+Object.entries(set).map(([k,v])=>k+':'+Math.round(v)+'px').join(';')+'}').join(''));
}
/** The most a panel may be tall: what is left of the window under the bar (and over the phone's bottom bar), and never less than a few rows. */
export const roomUnder=(bar,{gap=16,least=240,below=0}={})=>Math.max(least,innerHeight-Math.max(0,bar.getBoundingClientRect().bottom)-below-gap);
