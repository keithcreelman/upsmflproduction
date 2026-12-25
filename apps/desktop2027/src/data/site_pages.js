// Every place the header search can open: each page's sections, each view with its own address, and each franchise.
// label is what is shown, name is what it is called, also holds other words people use for it, deep hides it until something is typed.
import { sectionHref, sectionSlug } from '../components/kit/kit.js';
import { SIM_FRANCHISES } from './sim_franchises.js';
const AREAS = [
  ['Front Office', 'front-office', [['Roster & Contracts', 'salary salaries cap bye byes'], ['Cap Plan', 'cap room what if off-season seasons compare teams spending by position'], ['Contract Actions', 'cut drop extend extension mid-year MYM tag IR injured reserve taxi call up rookie option'], ['Draft Picks', 'traded picks'], ['Adjustments & Penalties', 'dead money cut penalty fines rulings owed picks'], ['Activity & History', 'moves transactions contract log submissions']]],
  ['Game Day', 'game-day', [['My Matchups', 'matchup score opponent'], ['Lineup', 'starters bench set lineup'], ['Scoreboard', 'scores live'], ['Playoffs', 'bracket championship champion Hawktuah Bowl']]],
  ['Players', 'players', [['Browse', 'all players'], ['Watchlist', 'watched'], ['Compare', 'side by side'], ['Injuries', 'injury list hurt IR']]],
  ['Market', 'market', [['Free agents', 'waivers add bid pickup'], ['My bids', 'blind bids waivers'], ['Trade war room', 'trade offer offers'], ['Results', 'waiver results winning bids adds']]],
  ['Rookie Draft', 'rookie-draft', [['My picks', 'draft future picks cost'], ['All picks', 'draft board order who holds'], ['Prospects', 'rookies scout board queue rankings'], ['Mock draft', 'practice draft simulator'], ['Round 6 order', 'random draw'], ['Draft Room', 'live draft board on the clock make a pick'], ['Results', 'drafted'], ['Past drafts', 'draft history'], ['How picks turned out', 'draft results points'], ['By owner', 'draft tendencies'], ['Pick trades', 'draft day trades']]],
  ['Draft Night', 'draft-night', [['Start', 'watch the draft show TV replay'], ['Recaps', 'franchise recap draft results'], ['Round 6 order', 'order reveal defense kickers punters']]],
  ['Auctions', 'auctions', [['Prepare', 'auction dates room'], ['Room', 'live auction board bid nominate outbid'], ['My results', 'auction won'], ['League results', 'auction prices'], ['Auction summary', 'spending']]],
  ['Statistics', 'statistics', [['Player stats', 'points leaders rankings'], ['Week by week', 'weekly'], ['Consistency', ''], ['Trends', 'opportunities targets carries contracts ending'], ['Value', 'salary pay price'], ['Records', 'season highs best all-time'], ['How it works', 'scoring method sources'], ['Points against', 'defense matchups allowed'], ['Schedule', 'strength of schedule upcoming games'], ['Pace', 'plays'], ['Draft prices', 'ADP average draft position'], ['Betting lines', 'Vegas spread total']]],
  ['League', 'league', [['Standings', 'record seeds divisions all-play playoff picture final standings draft order forecast odds'], ['Scores & Schedule', 'results matchups'], ['Franchises', 'teams owners'], ['Transactions', 'moves trades'], ['History', 'champions champion past seasons careers records rivalries reports'], ['Calendar', 'dates deadlines']]],
];
export function sitePages(main) {
  const deep = (label, href, name, also) => ({ label, href, name, also, deep: true });
  return [...main, ...AREAS.flatMap(([area, id, sections]) => sections.map(([s, also]) => deep(`${s} · ${area}`, sectionHref(id, s), s, also))),
    ...SIM_FRANCHISES.map((f) => deep(`${f.name} · Franchise`, `${sectionHref('league', 'Franchises')}/${f.id}`, f.name, `${f.abbrev ?? ''} team`)),
    ...[['Owner careers', 'all-time record titles owners'], ['Records', 'all-time highest score eras'], ['Rivalries', 'head to head'], ['Division cycles', 'division power'], ['Season archive', 'past seasons standings finishes'], ['Reports Library', 'league reports']].map(([v, also]) => deep(`${v} · History`, `${sectionHref('league', 'History')}/${sectionSlug(v)}`, v, also)),
    ...[['Weekly issues', 'archive', 'articles wire magazine'], ['Preseason previews', 'previews', 'team previews season forecast'], ['Search issues', 'search', 'find articles']].map(([v, at, also]) => deep(`${v} · UPS Center`, `#/ups-center/${at}`, v, also)),
    ...[['Rulebook', 'rules'], ['Proposals and changes', 'vote rule proposal'], ['How-to guides', 'help how do I'], ['Messages and polls', 'message board chat email owner poll vote'], ['Classic MFL', 'myfantasyleague'], ['Glossary', 'words meaning']].map(([v, also]) => deep(`${v} · Rules & Help`, sectionHref('rules-help', v), v, also)),
    ...['Off-season', 'Seasons', 'What if', 'Compare teams'].map((v) => deep(`${v} · Cap Plan`, `${sectionHref('front-office', 'Cap Plan')}/${sectionSlug(v)}`, v, ''))];
}
