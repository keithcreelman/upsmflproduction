// Serves the private build's pages on this computer with the new Playoffs tab switched on, in memory. SWITCH_ON is the exact change that switches it on in the
// source: once it has been made there, applying it here changes nothing.
import {createServer} from 'node:http';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,relative,extname,sep} from 'node:path';
import {APP} from './files.mjs';
import {writeCoreFiles} from '../../scripts/lib/core_files.mjs';
import {walkFiles} from '../../scripts/lib/finalize.mjs';
import {stageReview} from '../../scripts/lib/identity_review.mjs';
import {HEADERS,NO_STORE} from '../../scripts/lib/dist_config.mjs';
import {HISTORY_PATH,historyModule} from '../../scripts/lib/playoffs_history_snapshot.mjs';
export const CSS_FILE='components/game_day/playoffs/playoffs.css';
export const SWITCH_ON=Object.freeze({file:'components/standings/game_day_verified.js',lines:Object.freeze([
 ["import {Brackets} from '../league/brackets.js';","import {Playoffs} from '../game_day/playoffs/playoffs.js';"],
 ["if(area==='Playoffs')content.push(Brackets(snapshot,id));","if(area==='Playoffs')content.push(Playoffs(snapshot,id));"]].map(Object.freeze))});
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
/** copies: {name: {snapshot, history}}. /?copy=name picks one; the first is used otherwise. */
export function playoffsServer(copies,{reviewZip=null}={}){
 const temp=mkdtempSync(join(tmpdir(),'ups-playoffs-')),files=new Map();
 try{writeCoreFiles(APP,temp);if(reviewZip)stageReview(temp,reviewZip);for(const f of walkFiles(temp))files.set('/'+relative(temp,f).split(sep).join('/'),readFileSync(f));}finally{rmSync(temp,{recursive:true,force:true});}
 const at='/js/'+SWITCH_ON.file;let text=files.get(at).toString();
 for(const [was,is] of SWITCH_ON.lines){if(!text.includes(is)){if(text.split(was).length!==2)throw Error('The switch-on line has moved: '+was);text=text.replace(was,is);}}
 files.set(at,Buffer.from(text));
 const css=files.get('/app.css').toString();if(!css.includes('.po-rounds'))files.set('/app.css',Buffer.from(css+'\n'+readFileSync(join(APP,'src',CSS_FILE),'utf8')));
 files.set('/build-info.js',Buffer.from('window.__UPS_BUILD__ = Object.freeze('+JSON.stringify({buildId:'local-playoffs',commit:'local',builtAt:'',builtDate:'',digest:'',tier:'local-only-mixed',dirty:true,artwork:reviewZip?'review':'none',network:'none'})+');\n'));
 let current=Object.keys(copies)[0];
 return {use(name){if(!copies[name])throw Error('No copy '+name);current=name;},server:createServer((req,res)=>{
  let path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/')path='/index.html';
  const {snapshot,history}=copies[current],body=path==='/js/data/standings_local.js'?'export const LOCAL_STANDINGS = '+JSON.stringify(snapshot)+';\n':path==='/'+HISTORY_PATH?historyModule(history??null):files.get(path);
  res.writeHead(body==null?404:200,{...HEADERS,...NO_STORE,'Content-Type':MIME[extname(path)]??'text/plain'});res.end(body??'Not found');})};
}
