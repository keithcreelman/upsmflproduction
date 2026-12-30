// Roster: the table everything starts from (contracts_table.js).
import {weeksText} from '../standings/as_of.js';
import {h} from '../../lib/dom.js';
import {ContractsTable} from './contracts_table.js';
import {Byes} from './byes.js';
import {Go} from './desk.js';
export function RosterTab(d){
 const {team}=d;
 return [ContractsTable(d,'roster'),h('p',{class:'fo-row'},Go('Every contract in the league','#/players/contracts')),Byes(d),
  h('p',{class:'muted cap'},'Points, per game and position ranks: '+weeksText(1,team.regularThrough)+'. '+(team.rows.some(r=>r.player?.fullSeason)?'Points count every week MFL scored a player, whoever had him.':'Points count only weeks a player was on a UPS active roster, so a total can be lower than his full season.'))];
}
