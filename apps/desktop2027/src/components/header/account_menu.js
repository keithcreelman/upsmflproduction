// The account menu (shell board 8; NV1-Q4, UT11, T-E1): who is signed in, their pages, the theme in one click, what only a verified commissioner has, and the way out.
// It opens from the reader's own name, so it is always about them, whichever team the page shows. It says nothing is recorded where nothing is recorded yet.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {Identity} from '../identity/identity.js';
import {THEMES} from '../../core/prefs.js';
import {LEAGUE_LINKS} from '../../data/league_links.js';
const out=()=>[' ',icon('external'),h('span',{class:'sr-only'},' (opens outside Desktop 2.0)')];
/** franchise: the signed-in owner's own team. on: {theme(id), signOut(), viewTeam(), back(), signIn(), report(), leave()}.
 *  page: null, or what a phone keeps here instead of the band and the ribbon under the header (approved Jan 1, 2027):
 *  {visit: null | {note, choose(), stop(), stopWords, hidden, tools}, refresh: null | {note, run()}, about, artwork, editHome: null | run()}. */
export function AccountMenu({franchise,signedIn=true,commissioner=false,viewing=false,theme='match',page=null,on}){
 const text=(title,note,extra=null)=>[h('span',{class:'acm-t'},title,extra),note?h('small',null,note):null];
 const go=(title,note,href,extra)=>h('li',null,h('a',{class:'acm-row',href,on:{click:on.leave}},text(title,note,extra)));
 const away=(title,note,href)=>h('li',null,h('a',{class:'acm-row',href,target:'_blank',rel:'noopener noreferrer'},h('span',{class:'acm-t'},title,out()),h('small',null,note)));
 const act=(title,note,run)=>h('li',null,h('button',{type:'button',class:'acm-row',on:{click:run}},text(title,note)));
 const said=(title,note,extra=null)=>h('li',{class:'acm-row is-said'},text(title,note,extra));
 const group=(title,...rows)=>h('section',null,title?h('h3',{class:'upn-g upn-t'},title):null,h('ul',{class:'acm-list',role:'list'},rows));
 const visit=page?.visit;
 const here=page?group('This page',
  visit?said(visit.note,null):null,
  visit?act('Choose another team',null,visit.choose):null,
  visit?act(visit.stopWords,null,visit.stop):null,
  visit?.hidden?h('li',{class:'acm-row is-said'},h('details',null,h('summary',null,'What isn’t shown'),h('p',null,visit.hidden))):null,
  visit?.tools?h('li',{class:'acm-row is-said'},visit.tools):null,
  page.refresh?act('Refresh league data',page.refresh.note,page.refresh.run):null,
  go('About this data',page.about,'#/build'),
  page.artwork?said('Franchise artwork under review',null):null,
  page.editHome?act('Edit Home',null,page.editHome):null):null;
 // a phone shows this menu to a visitor too: it names no team as theirs
 const stranger=Boolean(page)&&!signedIn;
 return h('div',{class:'upn acm',role:'dialog','aria-label':'Account menu'},
  h('div',{class:'upn-h acm-h'},stranger?null:Identity({franchise,slot:'tableCell'}),h('h2',{class:'upn-t'},h('b',null,stranger?'Menu':franchise.name)),h('span',{class:'r'},!signedIn?(page?.unknown?'Sign-in not checked':'Not signed in'):commissioner?'Owner · commissioner':'Owner')),
  here,
  group(null,signedIn?null:act('Sign in with MFL','See your own team, alerts and plans',on.signIn),viewing&&!visit?act('Back to my team','Stop viewing another team',on.back):null,stranger?null:go('My franchise','Front Office','#/front-office'),go('Settings','Notifications · appearance · saved views · privacy and access history','#/settings'),
   h('li',{class:'acm-row is-said'},h('span',{class:'acm-t',id:'acm-theme'},'Theme'),h('span',{class:'acm-themes',role:'group','aria-labelledby':'acm-theme'},THEMES.map(t=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(t.id===theme),'data-fk':'theme-'+t.id,on:{click:()=>on.theme(t.id)}},t.label)))),
   stranger?null:said('Franchise appearance','Logo and theme variants come from Identity Studio, which keeps authority over artwork.'),visit?null:act('View another team','See the site as that team would, read-only',on.viewTeam),go('My reports','Problems you’ve written down','#/reports'),act('Report an issue',null,on.report)),
  commissioner?group('Commissioner',go('Commissioner workspace','Your sign-in was checked with MFL',LINK_CM,h('span',{class:'state confirmed'},'Verified')),act('View a franchise (read-only)','Opens the same public pages. Visits aren’t recorded yet, so nothing private is shown.',on.viewTeam),said('Switch MFL identity','Today’s way, done on MFL, stays until verified access is proven.',h('span',{class:'state provisional'},'Kept'))):null,
  group('Elsewhere',away(LEAGUE_LINKS.lite.label,'Opens the league on MFL and asks for Lite Mode. We haven’t checked that it turns on from here. MFL’s own pages don’t make UPS checks.',LEAGUE_LINKS.lite.href),away(LEAGUE_LINKS.site.label,'The league site as it is today, with the UPS pages.',LEAGUE_LINKS.site.href)),
  signedIn?group(null,act('Sign out',null,on.signOut)):null);
}
const LINK_CM='#/commissioner';
