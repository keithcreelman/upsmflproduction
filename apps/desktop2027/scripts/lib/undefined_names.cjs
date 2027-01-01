// Every name a file uses must be declared or imported in it. A name that isn't only fails when its page opens, so it is looked for here instead.
// Run with: node --expose-internals scripts/lib/undefined_names.cjs <folder>... It uses the JavaScript reader that comes inside Node.
const {parse}=require('internal/deps/acorn/acorn/dist/acorn'),fs=require('node:fs'),path=require('node:path');
const GLOBALS=new Set([...Object.getOwnPropertyNames(globalThis),'undefined','arguments','window','document','location','history','localStorage','sessionStorage','navigator','innerWidth','innerHeight','scrollTo','scrollX','scrollY','scrollBy','matchMedia','getComputedStyle','requestAnimationFrame','cancelAnimationFrame','ResizeObserver','IntersectionObserver','MutationObserver','HTMLElement','Element','Node','Event','CustomEvent','KeyboardEvent','CSS','Image','FileReader','DOMParser','addEventListener','removeEventListener','screen','self','print','visualViewport','getSelection','devicePixelRatio','confirm','alert','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','HTMLTextAreaElement','SVGElement','DocumentFragment','NodeFilter','caches','CSSStyleSheet','HashChangeEvent','dispatchEvent']);
const bind=(p,out)=>{if(!p)return;if(p.type==='Identifier')out.add(p.name);else if(p.type==='ObjectPattern')p.properties.forEach(x=>bind(x.type==='RestElement'?x.argument:x.value,out));else if(p.type==='ArrayPattern')p.elements.forEach(x=>bind(x,out));else if(p.type==='RestElement')bind(p.argument,out);else if(p.type==='AssignmentPattern')bind(p.left,out);};
const kids=n=>Object.entries(n).flatMap(([k,v])=>k==='type'||!v||typeof v!=='object'?[]:Array.isArray(v)?v.filter(x=>x&&x.type):v.type?[v]:[]);
const isFn=n=>/Function/.test(n.type);
/** Names declared straight in this scope: imports, functions, classes and variables, not those of a function inside it. */
function declared(nodes,out){for(const n of nodes){if(n.type==='ImportDeclaration'){n.specifiers.forEach(s=>out.add(s.local.name));continue;}if(n.type==='VariableDeclaration')n.declarations.forEach(d=>bind(d.id,out));if((n.type==='FunctionDeclaration'||n.type==='ClassDeclaration')&&n.id)out.add(n.id.name);if(n.type==='CatchClause')bind(n.param,out);if(!isFn(n))declared(kids(n),out);}return out;}
function look(file){
 const text=fs.readFileSync(file,'utf8'),tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true}),missing=new Map();
 const walk=(n,scopes,parent,key)=>{
  if(isFn(n)){const own=new Set();n.params.forEach(p=>bind(p,own));if(n.id)own.add(n.id.name);declared(kids(n.body),own);scopes=[...scopes,own];}
  else if(n.type==='ClassExpression'&&n.id)scopes=[...scopes,new Set([n.id.name])];
  if(n.type==='Identifier'){if(!scopes.some(s=>s.has(n.name))&&!GLOBALS.has(n.name))missing.set(n.name,n.loc.start.line);return;}
  if(/^(Import|ExportAll)/.test(n.type)&&n.type!=='ImportExpression')return;
  if(n.type==='ExportNamedDeclaration'&&n.source)return;
  if(n.type==='LabeledStatement'){walk(n.body,scopes);return;}if(n.type==='BreakStatement'||n.type==='ContinueStatement'||n.type==='MetaProperty')return;
  for(const [k,v] of Object.entries(n)){
   if(k==='type'||k==='loc'||!v||typeof v!=='object')continue;
   if(((n.type==='MemberExpression'&&k==='property')||(/^(Property|MethodDefinition|PropertyDefinition)$/.test(n.type)&&k==='key'))&&!n.computed)continue;
   if(n.type==='ExportSpecifier'&&k==='exported')continue;
   for(const c of Array.isArray(v)?v:[v])if(c&&c.type)walk(c,scopes);
  }
 };
 walk(tree,[declared(tree.body,new Set())]);return [...missing].map(([name,line])=>file+':'+line+' '+name);
}
const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):/\.m?js$/.test(e.name)?[path.join(dir,e.name)]:[]);
const all=process.argv.slice(2).flatMap(p=>fs.statSync(p).isDirectory()?files(p):[p]);
process.stdout.write(JSON.stringify({files:all.length,missing:all.flatMap(look)}));
