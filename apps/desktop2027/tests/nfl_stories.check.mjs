// Desktop's reading of the shared news answer (ups.nfl_stories.v1), on the invented sample the server's own draft is tested with (PR 1811). News is still off: nothing asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newsFor,timeWord,missingFrom} from '../src/data/nfl_stories.js';
import {PLAYER_NEWS_ON} from '../src/data/news_switch.js';
import {NewsCards} from '../src/components/home/home_more.js';
import {onPage,read,drawn} from './lib/planner_page.mjs';
const A=JSON.parse(readFileSync(new URL('./fixtures/nfl_stories_sample.json',import.meta.url),'utf8')).answer,named=id=>'Player '+id;
test('news about a player is one card however many outlets carried it, and a mention is kept apart',()=>{
 const one=newsFor(A,['90001']);assert.equal(one.about.length,1);assert.deepEqual([one.about[0].more,one.about[0].kind,one.about[0].players],[1,'injury',['90001']]);
 assert.equal(one.mentioned.length,1,'the power rankings only name him');const two=newsFor(A,['90002']);assert.equal(two.about.length,0);assert.equal(two.mentioned.length,2);
 assert.deepEqual(newsFor(A,['1']),{about:[],mentioned:[]});for(const bad of [null,{ok:false},{...A,contract:'ups.nfl_stories.v2'},{ok:true,items:[]}])assert.equal(newsFor(bad,['90001']),null);
});
test('a link that isn’t the source’s own is dropped, and a time ESPN only listed is never called published',()=>{
 const bent={...A,stories:A.stories.map(s=>({...s,url:'https://evil.example/x'}))};assert.deepEqual(newsFor(bent,['90001']),{about:[],mentioned:[]});
 assert.equal(timeWord(newsFor(A,['90001']).about[0]),'listed');assert.equal(timeWord(newsFor(A,['90003']).about[0]),'posted');
 assert.deepEqual(missingFrom({sources:[{name:'ESPN',ok:true},{name:'Bluesky',ok:false}]}),['Bluesky']);
});
test('each card names its source, its time and the player; news itself is still switched off',()=>onPage(()=>{
 const cards=NewsCards(newsFor(A,['90001','90003']),named),text=read(cards);assert.match(text,/Player 90001 · ESPN · listed/);assert.match(text,/on Bluesky · posted/);assert.match(text,/Only mentioned: 1 story/);
 assert.ok(drawn(cards).all(e=>e.tagName==='A').every(a=>/^https:\/\/(www\.espn\.com|bsky\.app)\//.test(a.attrs.href??a.href)));
 assert.match(read(NewsCards({about:[],mentioned:[]},named,{missing:['ESPN']})),/ESPN couldn’t be read, so there may be more/);assert.equal(PLAYER_NEWS_ON,false);
}));
