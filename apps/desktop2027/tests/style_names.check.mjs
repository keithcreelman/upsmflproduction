// The League stylesheet loads on every page. A layout class of its own must not be a page name another area's stylesheet uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {APP} from './lib/files.mjs';
import path from 'node:path';
const read=f=>fs.readFileSync(path.join(APP,'src/screens',f),'utf8'),pages=css=>new Set([...css.matchAll(/\.([a-z]+-page)\b/g)].map(m=>m[1]));
test('League styles never lay out another area’s page',()=>{
 const others=fs.readdirSync(path.join(APP,'src/screens')).filter(f=>f.endsWith('.css')&&!['league.css','utilities.css'].includes(f)),mine=read('league.css').replace(/:is\([^)]*\)/g,'');
 for(const f of others)for(const name of pages(read(f)))assert.doesNotMatch(mine,new RegExp('(^|[},])\\s*\\.'+name+'\\s*[,{>]','m'),f+' owns .'+name);
});
