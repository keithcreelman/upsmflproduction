// Roster: the five Front Office reports (reports.js). A view an owner saved before them still opens in the older table, exactly as it was saved (contracts_table.js).
import {h} from '../../lib/dom.js';
import {ContractsTable} from './contracts_table.js';
import {Report,reportOn} from './reports.js';
import {Byes} from './byes.js';
import {Go} from './desk.js';
export function RosterTab(d){
 const {team}=d,on=reportOn();
 return [on?Report(d,on):ContractsTable(d,'roster'),h('p',{class:'fo-row'},Go('Every contract in the league','#/players/contracts')),Byes(d),
  h('p',{class:'muted cap'},team.rows.some(r=>r.player?.fullSeason)?'Points count every week MFL scored a player, whoever had him.':'Points count only weeks a player was on a UPS active roster, so a total can be lower than his full season.')];
}
