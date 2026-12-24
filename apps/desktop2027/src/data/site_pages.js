// Every place the header search can open: each page's sections, each view with its own address, and each franchise.
// label is what is shown, name is what it is called, also holds other words people use for it, deep hides it until something is typed.
import { sectionHref, sectionSlug } from '../components/kit/kit.js';
import { SIM_FRANCHISES } from './sim_franchises.js';
const AREAS = [
  ['Front Office', 'front-office', [['Roster & Contracts', 'salary salaries cap'], ['Cap Plan', 'cap room what if off-season seasons compare teams'], ['Contract Actions', 'cut drop extend extension mid-year MYM tag IR injured reserve taxi call up'], ['Draft Picks', 'traded picks'], ['Adjustments & Penalties', 'dead money cut penalty fines'], ['Activity & History', 'moves transactions']]],
  ['Game Day', 'game-day', [['My Matchups', 'matchup score opponent'], ['Lineup', 'starters bench set lineup'], ['Scoreboard', 'scores live'], ['Playoffs', 'bracket championship champion Hawktuah Bowl']]],
  ['Players', 'players', [['Browse', 'all players'], ['Watchlist', 'watched'], ['Compare', 'side by side'], ['Injuries', 'injury list hurt IR']]],
  ['Market', 'market', [['Free agents', 'waivers add bid pickup'], ['My bids', 'blind bids waivers'], ['Trade war room', 'trade offer offers'], ['Results', 'waiver results winning bids adds']]],
  ['Rookie Draft', 'rookie-draft', [['My picks', 'draft future picks cost'], ['All picks', 'draft board order who holds'], ['Prospects', 'rookies scout board queue rankings'], ['Mock draft', 'practice draft simulator'], ['Round 6 order', 'random draw'], ['Draft Room', 'live draft'], ['Results', 'drafted'], ['Past drafts', 'draft history'], ['How picks turned out', 'draft results points'], ['By owner', 'draft tendencies'], ['Pick trades', 'draft day trades']]],
  ['Auctions', 'auctions', [['Prepare', 'auction dates room'], ['My results', 'auction won'], ['League results', 'auction prices'], ['Auction summary', 'spending']]],
  ['Statistics', 'statistics', [['Player stats', 'points leaders rankings'], ['Week by week', 'weekly'], ['Consistency', ''], ['Trends', 'opportunities targets carries contracts ending'], ['Value', 'salary pay price'], ['Records', 'season highs best all-time'], ['How it works', 'scoring method sources'], ['Points against', 'defense matchups allowed'], ['Schedule', 'strength of schedule upcoming games'], ['Pace', 'plays'], ['Draft prices', 'ADP average draft position'], ['Betting lines', 'Vegas spread total']]],
  ['League', 'league', [['Standings', 'record seeds divisions all-play playoff picture'], ['Scores & Schedule', 'results matchups'], ['Franchises', 'teams owners'], ['Transactions', 'moves trades'], ['History', 'champions champion past seasons'], ['Calendar', 'dates deadlines']]],
];
export function sitePages(main) {
  const deep = (label, href, name, also) => ({ label, href, name, also, deep: true });
  return [...main, ...AREAS.flatMap(([area, id, sections]) => sections.map(([s, also]) => deep(`${s} · ${area}`, sectionHref(id, s), s, also))),
    ...SIM_FRANCHISES.map((f) => deep(`${f.name} · Franchise`, `${sectionHref('league', 'Franchises')}/${f.id}`, f.name, `${f.abbrev ?? ''} team`)),
    ...['Off-season', 'Seasons', 'What if', 'Compare teams'].map((v) => deep(`${v} · Cap Plan`, `${sectionHref('front-office', 'Cap Plan')}/${sectionSlug(v)}`, v, ''))];
}
