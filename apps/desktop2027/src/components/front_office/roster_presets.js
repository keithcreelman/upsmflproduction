// The roster's five ready-made views: the one job each has, its columns in order, how early a column gives way on a narrower screen (0 stays), the headings over them,
// and where each figure goes on a phone. Approved December 30, 2026. A change is for now until an owner saves it under a name of their own, and never alters these.
import { STATS, ZONE } from '../../data/football_stats.js';
import { COUNTS } from '../../data/efficiency.js';
import { XFP_KEYS } from '../../data/expected_points.js';
/** The weeks Upcoming Schedule can show at once, counted from the first one it is looking at. */
export const RUN = Object.freeze(['w0', 'w1', 'w2', 'w3', 'w4', 'w5']);
/** The rates from play-by-play, and the four parts his games fall in. '*' in a view stands for the statistics of the position on show (performance_view.js doesKeys). */
export const PLAYS = Object.freeze(['ef', 'qepa', 'qcpoe', 'ropp', 'rsucc', 'ypr', 'cepa', 'ypt', 'catchp']), SPLITS = Object.freeze(['cboom', 'cstart', 'cbelow', 'cbust']);
const NFL = [...Object.keys(STATS), ...Object.keys(ZONE), ...Object.keys(COUNTS)];
/** groups(season, week, span) -> [[key, heading, short heading, columns]]. span: { regular, latest, amounts }, the weeks a season's figures and a player's latest games cover, and whether amounts are a game or the season's. phone: figure (beside the name), then the rest; compact: the few that stay in the short list. */
export const PRESETS = Object.freeze({
  Overview: {
    about: 'Who plays next, how he has been doing, and what can be done with him.',
    columns: [['nx', 0], ['mu', 1], ['pj', 0], ['tw', 2], ['ppg', 0], ['pr', 3], ['win', 2], ['y0', 1], ['y1', 2]],
    groups: () => [['week', 'Next game', null, ['nx', 'mu', 'pj']], ['now', 'This week', null, ['tw']], ['play', 'Form', null, ['ppg', 'pr']], ['acts', 'What you can do', 'Actions', ['win']], ['cost', 'Salary', null, ['y0', 'y1']]],
    phone: { figure: 'pj', full: ['nx', 'mu', 'tw', 'ppg', 'pr', 'y0', 'y1', 'win'], compact: ['nx', 'mu', 'win'] },
  },
  'Contracts & Cuts': {
    about: 'What each contract costs by year, and what cutting him today would really do.',
    columns: [['type', 4], ['y0', 0], ['y1', 0], ['y2', 1], ['len', 3], ['cut', 0], ['n0', 1], ['cnet', 0], ['n2', 5], ['win', 2]],
    groups: (season) => [['deal', 'On record: the contract', 'On record', ['type', 'y0', 'y1', 'y2', 'len']], ['cuts', 'Worked out: effect on the cap if you cut him today', 'If cut today', ['cut', 'n0', 'cnet', 'n2']], ['acts', 'What you can do', 'Actions', ['win']]],
    phone: { figure: 'y0', full: ['y1', 'y2', 'len', 'cut', 'n0', 'cnet', 'n2', 'type', 'win'], compact: ['y1', 'len', 'cut'] },
  },
  Performance: {
    about: 'Who is producing, and is the work behind it? Pick a position for its own statistics. No contracts here.',
    columns: [['ppg', 0], ['gms', 2], ['avl', 2], ['stw', 0], ['l4', 0], ['vol', 0], ['volt', 1], ['*', 1]],
    groups: (season, week, span) => [['play', `UPS points, ${span.regular}`, 'Season', ['ppg', 'pr', 'apr', 'gms', 'avl', 'stw', 't12', 'con']], ['late', 'Last 4', 'Last 4', ['l4', 'tr']], ['work', 'Work, a game', 'Work', ['vol', 'volt']], ['xp', `Expected points, ${span.regular}`, 'Expected points', [...XFP_KEYS]], ['does', `NFL, ${span.amounts}`, `NFL, ${span.amounts}`, [...NFL, 'main', ...PLAYS]], ['four', `Every game he played, in four parts, ${span.regular}`, 'Boom to bust', SPLITS]],
    phone: { figure: 'ppg', full: [...XFP_KEYS, 'stw', 'l4', 'vol', 'volt', 'gms', 'avl', '*'], compact: [...XFP_KEYS, 'stw', 'l4', 'vol', 'gms', '*'], two: true },
  },
  'Next Season': {
    about: 'Who is signed, who isn’t, and what is still to be decided.',
    columns: [['st27', 0], ['y1', 0], ['y2', 3], ['win', 1], ['x1', 2], ['tagv', 3], ['stw', 2], ['age', 4]],
    groups: (season) => [['deal', `Confirmed for ${season}`, 'Confirmed', ['st27', 'y0', 'y1', 'y2']], ['acts', 'Still to decide', 'To decide', ['win']], ['later', 'What a choice would cost', 'Choices', ['x1', 'tagv']], ['play', 'Strength', null, ['stw', 'age']]],
    phone: { figure: 'y1', full: ['st27', 'y2', 'x1', 'tagv', 'stw', 'age', 'win'], compact: ['st27', 'win'] },
  },
  'Matchups & Projections': {
    about: 'One week’s lineup question: the game, the opponent, and what MFL expects.',
    columns: [['gm', 0], ['act', 1], ['pj', 0], ['lv', 1], ['mu', 0], ['adj', 3], ['foe', 2], ['po', 4]],
    groups: (season, week) => [['week', week, null, ['gm', 'act', 'pj', 'lv']], ['foe', 'The matchup', 'Matchup', ['mu', 'adj', 'foe']], ['ahead', 'What is ahead', 'Ahead', ['po']]],
    phone: { figure: 'pj', full: ['gm', 'mu', 'act', 'lv', 'adj', 'foe', 'po'], compact: ['gm', 'mu', 'act'] },
  },
  'Upcoming Schedule': {
    about: 'The next several weeks side by side: who each player faces, and how much that team gives up to his position.',
    columns: [...RUN.map((w, i) => [w, i < 3 ? 0 : i]), ['savg', 1]],
    groups: () => [['ahead', 'All these weeks', 'Overall', ['savg']]],
    phone: { figure: 'savg', full: [...RUN], compact: RUN.slice(0, 3) },
  },
});
/**
 * Every contract's ready-made views: columns in order and how early each gives way. Who has him and what he is paid never do, because those are what a trade or a claim
 * starts from. phone: a phone lists each contract with all of the view's columns, the figure it is about beside his name. Usual keeps the page's own columns.
 */
export const LEAGUE_VIEWS = Object.freeze({
  Usual: { columns: null, phone: { figure: 'y0', full: ['own', 'y1', 'y2', 'len', 'ppg', 'pr', 'cut', 'win'] } },
  Contracts: { columns: [['own', 0], ['type', 4], ['y0', 0], ['y1', 0], ['y2', 1], ['len', 2], ['cut', 1], ['cnet', 3], ['cend', 5], ['gtd', 6], ['tcv', 7], ['aav', 8], ['srk', 9], ['stat', 10]], phone: { figure: 'y0', full: ['own', 'y1', 'y2', 'len', 'cut', 'cnet', 'type', 'cend', 'gtd', 'tcv', 'aav', 'srk', 'stat'] } },
  Performance: { columns: [['own', 0], ['y0', 0], ['ppg', 0], ['pr', 1], ['stw', 1], ['gms', 3], ['avl', 4], ['l4', 2], ['pts', 4], ['eff', 5], ['age', 6]], phone: { figure: 'ppg', full: ['own', 'y0', 'pr', 'stw', 'gms', 'avl', 'l4', 'pts', 'eff', 'age'], two: true } },
  Efficiency: { columns: [['own', 0], ['y0', 0], ['*', 0], ['stw', 2], ['ppg', 3], ['xfp', 3], ['l4', 5], ['y1', 4], ['len', 6]], phone: { figure: 'y0', full: ['own', 'stw', 'ppg', ...XFP_KEYS, '*', 'l4', 'y1', 'len'], two: true } },
  'Off-season': { columns: [['own', 0], ['y1', 0], ['len', 1], ['ppg', 2], ['x1', 1], ['tagv', 2], ['cend', 4], ['y2', 3], ['age', 6]], phone: { figure: 'y1', full: ['own', 'len', 'ppg', 'x1', 'tagv', 'cend', 'y2', 'age'] } },
});
/** The five an owner picks from, in order (approved December 29, 2026). Several weeks side by side is the other half of Matchups & Projections, with columns of its own. */
export const VIEWS = Object.freeze(['Overview', 'Contracts & Cuts', 'Performance', 'Next Season', 'Matchups & Projections']);
export const WEEKLY = 'Matchups & Projections', SCHEDULE = 'Upcoming Schedule', NEXT = 'Next Season', CUTS = 'Contracts & Cuts', FORM = 'Performance';
/** A view kept under a name it had before December 29, 2026. */
export const RENAMED = Object.freeze({ Contracts: CUTS, 'Off-season': NEXT, Usual: 'Overview', 'Roster Overview': 'Overview' });
/** The names no owner's view can have, by table: every UPS view and what older ones were called. The tables and Settings both ask here, so a name refused in one is refused in the other. */
const OLDER = ['Overview', 'Usual', 'Contracts', 'Performance', 'Off-season'], names = (views) => Object.freeze([...new Set([...Object.keys(views), ...Object.keys(RENAMED), ...VIEWS, ...OLDER])]);
export const UPS_NAMES = Object.freeze({ roster: names(PRESETS), league: names(LEAGUE_VIEWS) });
/** Every column an owner can add to a view, in the categories approved December 30, 2026. A column stands in one of them only, so searching finds it once. */
export const CATEGORIES = Object.freeze([
  ['Performance', ['ppg', 'pr', 'apr', 'pts', 'l4', 'l4s', 'tr', 'gms', 'avl', 'nstw', 'nboom', 'nbust', 'nt12', 'con', 'stw', ...SPLITS, 't12', 'fin']],
  ['Opportunity and usage', ['vol', 'volt', 'xfp', 'ef', 'passatt', 'rush', 'rshare', 'tgt', 'tshare', 'air', 'rz20', 'rz10', 'rz5', 'rztd', 'rzshare', 'kneel', 'tgt20', 'ez']],
  ['Matchups and projections', ['nx', 'tw', 'gm', 'act', 'pj', 'lv', 'mu', 'adj', 'ga', 'foe', 'ah', 'po', ...RUN, 'savg']],
  ['Contracts and salary', ['type', 'y0', 'y1', 'y2', 'len', 'win', 'cut', 'n0', 'cnet', 'n2', 'cend', 'x1', 'tagv', 'aav', 'tcv', 'gtd', 'ern', 'epw', 'pcap', 'srk', 'eff']],
  ['Roster and player information', ['own', 'st27', 'stat', 'calls', 'age', 'bye']],
  ['Position-specific statistics', ['*', 'main', 'qepa', 'qcpoe', 'comp', 'passyds', 'passtd', 'intt', 'ropp', 'rsucc', 'ypr', 'rushyds', 'rushtd', 'cepa', 'ypt', 'catchp', 'rec', 'recyds', 'rectd', 'td', 'tkl', 'solo', 'ast', 'sack', 'tfl', 'qbh', 'pd', 'inti', 'ff', 'fr', 'fg', 'fga', 'fgp', 'fgu45', 'fg4559', 'fg60', 'fg50', 'xp', 'punts', 'pavg', 'in20', 'in10', 'in5', 'in20p']],
]);
export const EVERY = Object.freeze(CATEGORIES.flatMap(([, list]) => list));
/** These belong to one chosen week, so only Matchups & Projections offers them; the ones for his next game are the other way round. The weeks side by side belong to its next weeks. */
export const WEEK_ONLY = Object.freeze(['gm', 'act', 'lv', 'adj', 'ga', 'foe', 'l4s', 'ah', 'po']), NEXT_ONLY = Object.freeze(['nx', 'tw']), RUN_ONLY = Object.freeze([...RUN, 'savg']);
