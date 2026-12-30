// What an owner can go and do, by the words owners use for it. Search lists these before the rules about them. One table; pure, no page code.
// A row only opens the page where the thing is done. Nothing is chosen, filled in or sent from Search.
import { sectionHref as at } from '../components/kit/kit.js';
import { ACTIONS } from '../components/front_office/action_tag.js';
import { searchKey } from './player_index.js';
const MOVES = at('front-office', 'Decisions & Cap Plan'), IN_MOVES = 'Front Office › Decisions & Cap Plan', MARKET = 'Market › ', TRADE = at('market', 'Trade war room');
const row = (id, title, where, href, line, words) => Object.freeze({ id, title, where, href, line, words: Object.freeze(words.split(', ')) });
export const SEARCH_ACTIONS = Object.freeze([
  row('restructure', 'Restructure a player', `${IN_MOVES} › Restructure`, `${MOVES}/restructure`, ACTIONS.restructure[1], 'restructure, restructuring, rework contract, move money'),
  row('extend', 'Extend a player', `${IN_MOVES} › Extension`, `${MOVES}/extend`, ACTIONS.extend[1], 'extend, extension, extending, extensions, re-sign, resign'),
  row('tag', 'Tag a player', `${IN_MOVES} › Tag`, `${MOVES}/tags`, ACTIONS.tag[1], 'tag, tags, tagging, franchise tag, transition tag'),
  row('mym', 'Make a mid-year multi', `${IN_MOVES} › MYM`, `${MOVES}/mym`, ACTIONS.mym[1], 'mym, mid-year multi, mid-year, multi-year, midyear'),
  row('option', 'Use a rookie option', `${IN_MOVES} › Rookie option`, `${MOVES}/rookie-options`, ACTIONS.option[1], 'rookie option, rookie options, option, options, fifth year option'),
  row('add', 'Add a player', `${MARKET}Free agents`, at('market', 'Free agents'), 'Free agents, with whether each one can be added now', 'add player, add, bid, bids, waiver, waivers, waiver claim, claim, pick up, pickup, free agent, free agents, sign player, fcfs, blind bid, bbid, add drop'),
  row('bids', 'See my bids', `${MARKET}My bids`, at('market', 'My bids'), 'Your own blind bids and what they need', 'my bids, my bid, bid, bids, blind bid, blind bids, bbid, waiver, waivers, waiver claim, claims'),
  row('cut', 'Cut a player', `${IN_MOVES} › Cut`, `${MOVES}/cut`, 'Choose a player to see what a cut frees and what it costs', 'cut, cuts, drop, drops, release, releases, waive, cut player, add drop'),
  row('ir', 'Move a player to or from injured reserve', 'Front Office › Roster', at('front-office', 'Roster'), 'Choose a player to see whether the move is open to him', 'ir, injured reserve, place on ir, activate, activate from ir, reserve'),
  row('taxi', 'Move a player to or from the taxi squad', 'Front Office › Roster', at('front-office', 'Roster'), 'Choose a player to see whether the move is open to him', 'taxi, taxi squad, call up, callup, promote, demote, send to taxi'),
  row('lineup', 'Set my lineup', 'Game Day › My Matchup', at('game-day', 'My Matchup'), 'Starters and bench for the week', 'set lineup, set my lineup, lineup, lineups, submit lineup, start sit, starters, bench'),
  row('trade', 'Build a trade', `${MARKET}Trade war room`, TRADE, 'Choose a team, players, picks and salary', 'trade, trades, build trade, propose trade, offer trade, make trade, offer, send offer'),
  row('offers', 'See trade offers', `${MARKET}Trade war room › Offers`, `${TRADE}/offers`, 'Offers you made and offers made to you', 'offer, offers, trade offer, trade offers, pending trades, pending trade, trade, trades, my offers'),
  row('cap', 'See my cap room', 'Front Office › Decisions & Cap Plan', at('front-office', 'Decisions & Cap Plan'), 'This season’s room and the seasons after it', 'cap room, cap, cap space, cap plan, salary cap, room, space, what if, budget'),
]);
const FILLER = new Set(['a', 'an', 'the', 'my', 'to', 'on', 'of', 'for', 'from', 'how', 'do', 'i', 'can', 'player', 'players', 'someone', 'him']);
/** "how do I restructure a player" -> "restructure"; words that are all filler are kept as they are. */
const plain = (text) => { const all = searchKey(text).split(' ').filter(Boolean), left = all.filter((w) => !FILLER.has(w)); return (left.length ? left : all).join(' '); };
/** The tools a query asks for, best first: { rows, sure }. sure: a whole word or phrase of the tool was typed, not only the start of one. */
export function searchActions(query, table = SEARCH_ACTIONS) {
  const q = plain(query); if (q.length < 2) return { rows: [], sure: false };
  // 0: the phrase itself. 1: every word typed is a word of the tool. 2: the start of a phrase, from three letters on.
  const score = (a) => {
    const said = a.words.map(plain), own = new Set([...said, searchKey(a.title)].flatMap((p) => p.split(' ')).filter((w) => !FILLER.has(w)));
    return said.includes(q) ? said.indexOf(q) / 100 : q.includes(' ') && q.split(' ').every((w) => own.has(w)) ? 1 : q.length > 2 && said.some((p) => p.startsWith(q)) ? 2 : null;
  };
  const found = table.map((a, i) => ({ a, i, s: score(a) })).filter((x) => x.s !== null).sort((x, y) => x.s - y.s || x.i - y.i);
  const sure = found.some((x) => x.s < 2);
  return { rows: found.filter((x) => !sure || x.s < 2).map((x) => x.a), sure };
}
const ABOUT = /^(?:season|seasons|year|champion|champions|championship|title|winner|won|who|standings|final|finals|finish|results|playoffs|in|the|of)$/;
/** The season a query is about ("2019", "2014 champion"), or null: one year, and otherwise only words about a season. */
export function seasonAsked(query) {
  const words = searchKey(query).split(' ').filter(Boolean), years = words.filter((w) => /^20\d\d$/.test(w));
  return years.length === 1 && words.every((w) => w === years[0] || ABOUT.test(w)) ? Number(years[0]) : null;
}
