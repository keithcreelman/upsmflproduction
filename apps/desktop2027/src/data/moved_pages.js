// Addresses that moved when Front Office went from six areas to four, and when Game Day put the lineup and the matchup on one page, so an old link, a bookmark or an
// email still opens the same thing.
//   movedPage('#/front-office/cap-plan/saved') -> '#/front-office/decisions-and-cap-plan/saved', or null when the address is a current one
const PLAN='#/front-office/decisions-and-cap-plan',LEAGUE='#/players/contracts',ROSTER='#/front-office/roster',DATES='#/league/calendar/my-calendar';   // the offseason's dates are the league calendar's own
const CAP={'':PLAN,plan:PLAN,'what-if':PLAN,seasons:PLAN,saved:PLAN+'/saved',compare:PLAN+'/compare',dates:DATES,'off-season':DATES,trade:PLAN+'/trade',teams:LEAGUE+'/teams','compare-teams':LEAGUE+'/teams',contracts:LEAGUE};
const ACTIONS={'':PLAN,'all-actions':PLAN,'by-player':PLAN,extend:PLAN+'/extend',restructure:PLAN+'/restructure','rookie-options':PLAN+'/rookie-options',tags:PLAN+'/tags','auction-contracts':PLAN+'/auction-contracts'};
const MATCHUP='#/game-day/my-matchup',tail=(at,...parts)=>[at,...parts.filter(Boolean)].join('/');
export function movedPage(hash){
 const [area,section='',view='',more='']=String(hash??'').replace(/^#\/?/,'').toLowerCase().split('/');if(area==='game-day')return ['my-matchups','matchups','lineup'].includes(section)?tail(MATCHUP,view,more):null;if(area!=='front-office')return null;
 if(section==='decisions-and-cap-plan')return view==='dates'?DATES:null;
 if(section==='cap-plan')return CAP[view]??PLAN;
 if(section==='contract-actions')return view==='tags'&&more==='league'?LEAGUE+'/tags':view==='tags'&&/^\d+$/.test(more)?PLAN+'/tags/'+more:ACTIONS[view]??PLAN;
 if(section==='draft-picks')return '#/rookie-draft/my-picks';
 if(section==='roster-and-contracts')return [ROSTER,...[view,more].filter(Boolean)].join('/');
 return null;
}
