// Addresses that moved when Front Office went from six areas to four, so an old link, a bookmark or an email still opens the same thing.
//   movedPage('#/front-office/cap-plan/saved') -> '#/front-office/decisions-and-cap-plan/saved', or null when the address is a current one
const PLAN='#/front-office/decisions-and-cap-plan',LEAGUE='#/players/contracts',ROSTER='#/front-office/roster';
const CAP={'':PLAN,plan:PLAN,'what-if':PLAN,seasons:PLAN,saved:PLAN+'/saved',compare:PLAN+'/compare',dates:PLAN+'/dates','off-season':PLAN+'/dates',trade:PLAN+'/trade',teams:LEAGUE+'/teams','compare-teams':LEAGUE+'/teams',contracts:LEAGUE};
const ACTIONS={'':PLAN,'all-actions':PLAN,'by-player':PLAN,extend:PLAN+'/extend',restructure:PLAN+'/restructure','rookie-options':PLAN+'/rookie-options',tags:PLAN+'/tags','auction-contracts':PLAN+'/auction-contracts'};
export function movedPage(hash){
 const [area,section='',view='',more='']=String(hash??'').replace(/^#\/?/,'').toLowerCase().split('/');if(area!=='front-office')return null;
 if(section==='cap-plan')return CAP[view]??PLAN;
 if(section==='contract-actions')return view==='tags'&&more==='league'?LEAGUE+'/tags':view==='tags'&&/^\d+$/.test(more)?PLAN+'/tags/'+more:ACTIONS[view]??PLAN;
 if(section==='draft-picks')return '#/rookie-draft/my-picks';
 if(section==='roster-and-contracts')return [ROSTER,...[view,more].filter(Boolean)].join('/');
 return null;
}
