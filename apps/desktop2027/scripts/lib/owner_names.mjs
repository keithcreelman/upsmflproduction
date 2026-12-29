// Which of an owner's recorded names is shown. The register keeps one name per person and lists the others beside it (owner_aliases: other name -> kept name).
// A ruling can choose another of them for the screen. The person, their seasons and their titles are the same either way.
import {createHash} from 'node:crypto';
/** Rulings that choose the other recorded name, by the surname in the ruling's own title: DR-OWNERALIAS-MURRAY-01. */
const OTHER_NAME=Object.freeze(['MURRAY']);
/** Two owners share a surname, so by the league's own custom each goes by one word. owner: the hash of the name in the register, so no name is written here.
 *  as: that word; null is the owner's own surname. franchiseId: the franchise the custom is known by, checked against the register by the builder. */
export const NICKNAMES=Object.freeze([
 Object.freeze({franchiseId:'0005',owner:'c4b91c59563f538647696c6b060920918c78976d71eb3b8e901ef24df73b0a4d',as:'Hammer'}),
 Object.freeze({franchiseId:'0007',owner:'91389ea656acb6343fb544335f63621059466b31dfcc908657277df44efb95e2',as:null})]);
export function shownOwnerName(name,aliases){
 const nick=NICKNAMES.find(n=>n.owner===createHash('sha256').update(name.toLowerCase()).digest('hex'));if(nick)return nick.as??name.split(' ').at(-1);
 if(!OTHER_NAME.includes(name.split(' ').at(-1).toUpperCase()))return name;
 const other=Object.keys(aliases).filter(k=>aliases[k]===name);if(other.length!==1)throw Error('Owner names refused: a ruling picks another recorded name, and the register has '+other.length);
 return other[0];
}
