// The account menu (shell board 8; NV1-Q4, UT11, T-E1): who is signed in, their pages, the theme in one click, what only a verified commissioner has, and the way out.
// It opens from the reader's own name, so it is always about them, whichever team the page shows. It says nothing is recorded where nothing is recorded yet.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {Identity} from '../identity/identity.js';
import {THEMES} from '../../core/prefs.js';
import {LEAGUE_LINKS} from '../../data/league_links.js';
const out=()=>[' ',icon('external'),h('span',{class:'sr-only'},' (opens outside Desktop 2.0)')];
/** franchise: the signed-in owner's own team. on: {theme(id), signOut(), viewTeam(), back(), signIn(), report(), leave()}. */
export function AccountMenu({franchise,signedIn=true,commissioner=false,viewing=false,theme='match',on}){
 const text=(title,note,extra=null)=>[h('span',{class:'acm-t'},title,extra),note?h('small',null,note):null];
 const go=(title,note,href,extra)=>h('li',null,h('a',{class:'acm-row',href,on:{click:on.leave}},text(title,note,extra)));
 const away=(title,note,href)=>h('li',null,h('a',{class:'acm-row',href,target:'_blank',rel:'noopener noreferrer'},h('span',{class:'acm-t'},title,out()),h('small',null,note)));
 const act=(title,note,run)=>h('li',null,h('button',{type:'button',class:'acm-row',on:{click:run}},text(title,note)));
 const said=(title,note,extra=null)=>h('li',{class:'acm-row is-said'},text(title,note,extra));
 const group=(title,...rows)=>h('section',null,title?h('h3',{class:'upn-g upn-t'},title):null,h('ul',{class:'acm-list',role:'list'},rows));
 return h('div',{class:'upn acm',role:'dialog','aria-label':'Account menu'},
  h('div',{class:'upn-h acm-h'},Identity({franchise,slot:'tableCell'}),h('h2',{class:'upn-t'},h('b',null,franchise.name)),h('span',{class:'r'},!signedIn?'Not signed in':commissioner?'Owner · commissioner':'Owner')),
  group(null,signedIn?null:act('Sign in with MFL','See your own team, alerts and plans',on.signIn),viewing?act('Back to my team','Stop viewing another team',on.back):null,go('My franchise','Front Office','#/front-office'),go('Settings','Notifications · appearance · saved views · privacy and access history','#/settings'),
   h('li',{class:'acm-row is-said'},h('span',{class:'acm-t',id:'acm-theme'},'Theme'),h('span',{class:'acm-themes',role:'group','aria-labelledby':'acm-theme'},THEMES.map(t=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(t.id===theme),'data-fk':'theme-'+t.id,on:{click:()=>on.theme(t.id)}},t.label)))),
   said('Franchise appearance','Logo and theme variants come from Identity Studio, which keeps authority over artwork.'),act('View another team','See the site as that team would, read-only',on.viewTeam),go('My reports','Problems you’ve written down','#/reports'),act('Report an issue',null,on.report)),
  commissioner?group('Commissioner',go('Commissioner workspace','Your sign-in was checked with MFL',LINK_CM,h('span',{class:'state confirmed'},'Verified')),act('View a franchise (read-only)','Opens the same public pages. Visits aren’t recorded yet, so nothing private is shown.',on.viewTeam),said('Switch MFL identity','Today’s way, done on MFL, stays until verified access is proven.',h('span',{class:'state provisional'},'Kept'))):null,
  group('Elsewhere',away(LEAGUE_LINKS.classic.label,'Opens MFL’s own pages in Lite Mode. Those pages use MFL’s rules, not UPS checks. Lite Mode stays on there until you choose Full Site.',LEAGUE_LINKS.classic.href),away(LEAGUE_LINKS.site.label,'The league site as it is today, with the UPS pages.',LEAGUE_LINKS.site.href)),
  signedIn?group(null,act('Sign out',null,on.signOut)):null);
}
const LINK_CM='#/commissioner';
