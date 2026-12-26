// What things were called before, and where they are now (R01 N10; XA-11). One list for two uses: Search finds the new home when an old name is typed, and for the
// first season the page that took the place of a renamed one says what it was called. "ups" is a page of today's UPS site, "mfl" one of MFL's own.
import {sectionHref as at} from '../components/kit/kit.js';
const FO='front-office',GD='game-day',MK='market',LG='league',RD='rookie-draft',AU='auctions';
const row=(old,from,where,href,also='')=>Object.freeze({old,from,where,href,also});
export const OLD_NAMES=Object.freeze([
 row('Roster Workbench','ups','Front Office › Roster & Contracts',at(FO,'Roster & Contracts'),'my team'),
 row('Auction Hub','ups','Auctions','#/auctions','auction war room free agent auction hub'),
 row('Rookie Draft Hub','ups','Rookie Draft','#/rookie-draft'),
 row('Trade War Room','ups','Market › Trade war room',at(MK,'Trade war room')),
 row('Player Acquisition','ups','Market › Free agents',at(MK,'Free agents')),
 row('Home Hub','ups','Home','#/home'),
 row('Stats leaderboards','ups','Statistics','#/statistics'),
 row('Contract Command Center','ups','Front Office › Contract Actions',at(FO,'Contract Actions'),'ccc'),
 row('Lineup Submission','mfl','Game Day › Lineup',at(GD,'Lineup'),'submit lineup set lineup'),
 row('Live Scoring','mfl','Game Day › Scoreboard',at(GD,'Scoreboard')),
 row('Add/Drop Players','mfl','Market › Free agents',at(MK,'Free agents'),'add drop'),
 row('Blind Bid Waiver Request','mfl','Market › My bids',at(MK,'My bids'),'waiver request bbid'),
 row('Propose Trade','mfl','Market › Trade war room',at(MK,'Trade war room'),'trade proposal'),
 row('Pending Trades','mfl','Market › Trade war room',at(MK,'Trade war room')),
 row('Trade Bait','mfl','Market › Trade war room',at(MK,'Trade war room'),'trade block'),
 row('Injured Reserve and Taxi Squad moves','mfl','Front Office › Contract Actions',at(FO,'Contract Actions'),'ir taxi'),
 row('Rosters','mfl','League › Franchises',at(LG,'Franchises'),'all rosters'),
 row('Schedule','mfl','League › Scores & Schedule',at(LG,'Scores & Schedule')),
 row('Transactions report','mfl','League › Transactions',at(LG,'Transactions')),
 row('Draft Room','mfl','Rookie Draft › Draft Room',at(RD,'Draft Room'),'live draft'),
 row('Auction Room','mfl','Auctions › Room',at(AU,'Room'),'live auction'),
 row('Player Search','mfl','Players','#/players'),
 row('League Calendar','mfl','League › Calendar',at(LG,'Calendar')),
 row('Message Board','mfl','Rules & Help › Messages and polls',at('rules-help','Messages and polls'),'polls'),
 row('Franchise Setup','mfl','Settings','#/settings','franchise information logo name'),
 row('Lite Mode','ups','Rules & Help › Classic MFL',at('rules-help','Classic MFL'),'stock mfl'),
]);
/** The last season that pages say what they were called: Desktop 2.0's first. Search keeps the old names after it. */
export const FORMERLY_THROUGH=2027;
/** Pages that took the place of one with another name. Only UPS's own renamed pages: an MFL page is still there under its own name. */
const RENAMED=Object.freeze([['#/front-office/roster-and-contracts','Roster Workbench'],['#/auctions','Auction Hub'],['#/rookie-draft','Rookie Draft Hub']]);
/** firstSection: the section an area opens on, for an address that names the area alone. -> the old name, or null. */
export function formerName(hash,season,firstSection=''){
 if(!(season<=FORMERLY_THROUGH))return null;
 const here=(hash||'').split('?')[0].toLowerCase().replace(/\/$/,''),full=/^#\/[a-z0-9-]+$/.test(here)&&firstSection?here+'/'+firstSection:here;
 return RENAMED.find(([to])=>[here,full].some(x=>x===to||to.split('/').length===2&&x.startsWith(to+'/')))?.[1]??null;
}
