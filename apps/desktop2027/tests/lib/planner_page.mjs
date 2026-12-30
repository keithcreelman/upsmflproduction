// Just enough of a page for the Front Office's own components to draw into, so a test can read the words an owner would see. No browser, no network.
import {setLeagueAnswers} from '../../src/data/league_answers.js';
import {MINE} from './planner_world.mjs';

export class Piece{
 constructor(tag=''){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this.heard={};this.style={setProperty(){}};this.isConnected=true;this.hidden=false;this.classList={add(){},remove(){},toggle(){},contains:()=>false};}
 append(...c){this.children.push(...c);}
 replaceChildren(...c){this.children=c;}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k]===undefined?null:this.attrs[k];}
 addEventListener(k,f){this.heard[k]=f;}
 set textContent(t){this.children=[t];}
 get textContent(){return this.children.map(c=>c instanceof Piece?c.textContent:String(c)).join('');}
 querySelector(){return null;}
 querySelectorAll(){return [];}
 contains(){return false;}
 focus(){} scrollIntoView(){} getBoundingClientRect(){return {left:0,right:0,top:0,bottom:0,width:0,height:0};}
 /** Every piece inside this one that passes the test. */
 all(test){return this.children.flatMap(c=>c instanceof Piece?[...(test(c)?[c]:[]),...c.all(test)]:[]);}
}
const body=new Piece('body');   // the page keeps one message box for the whole visit
/** Runs fn with the page in place, then puts everything back. fn gets said(): the last thing the page told the owner. */
export function onPage(fn,{width=1600}={}){
 const nothing=()=>{},make=tag=>new Piece(tag);
 const put={document:{createElement:make,createElementNS:(_,tag)=>make(tag),createTextNode:t=>t,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:nothing,removeEventListener:nothing,adoptedStyleSheets:[],body,documentElement:new Piece('html')},Node:Piece,setTimeout:()=>0,location:{hash:''},window:{addEventListener:nothing,matchMedia:()=>({matches:false,addEventListener:nothing})},innerWidth:width,
  CSSStyleSheet:class{replaceSync(){}},MutationObserver:class{observe(){}disconnect(){}},addEventListener:nothing,removeEventListener:nothing,scrollTo:nothing};
 const was=Object.keys(put).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
 for(const [k,value] of Object.entries(put))Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
 try{return fn(()=>body.children.at(-1)?.textContent??'');}finally{for(const [k,d] of was)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
/** Draws whatever a component gives back and reads it, with the spaces tidied. */
export function drawn(parts){const box=new Piece('div');box.append(...[parts].flat(Infinity).filter(p=>p!=null&&p!==false));return box;}
export const read=parts=>drawn(parts).textContent.replace(/\s+/g,' ');
export const buttons=(parts,words)=>drawn(parts).all(p=>p.tagName==='BUTTON'&&words.test(p.textContent));

/** What the league has said about this team: charges on 2027 (null when it hasn't said), whether that is all of them, and MYMs used. */
export function leagueSays({charges=0,complete=true,used=0}={}){
 // the same object each time, as the page's own reads give it
 const next=charges===null?null:{franchiseId:MINE,season:2027,total:charges,complete,waiting:complete?0:1},mid=used===null?null:{franchiseId:MINE,limit:{used,max:4,left:4-used}};
 setLeagueAnswers(name=>({nextSeason:next,midYear:mid})[name]??null);
}
export const leagueSilent=()=>setLeagueAnswers(null);
