// The roster's five ready-made views: what each one is for, its columns in order, how early a column gives way on a narrower screen (0 stays), the headings over them,
// and where each figure goes on a phone. An owner's own order and choice of columns is kept beside these and never changes them.
/** The weeks Upcoming Schedule can show at once, counted from the first one it is looking at. */
export const RUN = Object.freeze(['w0', 'w1', 'w2', 'w3', 'w4', 'w5']), PLAYS = Object.freeze(['ef', 'qepa', 'qcpoe', 'qatt', 'qrun', 'rsucc', 'rypc', 'rcar', 'rtgt', 'cepa', 'ctgt', 'cshr', 'ccat']), SPLITS = Object.freeze(['cboom', 'cstart', 'cbelow', 'cbust']);
/** groups(season, week, span) -> [[key, heading, short heading, columns]]. span: { regular, latest }, the weeks a season's figures and a player's latest games cover. phone: figure (beside the name), then the rest; compact: the few that stay in the short list. */
export const PRESETS = Object.freeze({
  Overview: {
    about: 'Who plays next, how he has been doing, and what can be done with him.',
    columns: [['av', 1], ['nx', 0], ['mu', 1], ['pj', 0], ['tw', 2], ['ppg', 3], ['pr', 5], ['l4', 7], ['win', 2], ['y0', 1], ['y1', 4], ['end', 8]],
    groups: () => [['week', 'Next game', null, ['nx', 'mu', 'pj']], ['now', 'This week', null, ['tw']], ['play', 'Form', null, ['ppg', 'pr', 'l4']], ['plays', 'Efficiency', null, PLAYS], ['acts', 'What you can do', 'Actions', ['win']], ['cost', 'Salary', null, ['y0', 'y1', 'end']]],
    phone: { figure: 'pj', full: ['nx', 'mu', 'tw', 'ppg', 'l4', 'pr', 'y0', 'y1', 'av', 'win'], compact: ['nx', 'mu', 'win'] },
  },
  'Matchups & Projections': {
    about: 'One week’s lineup question: the game, the opponent, and what each player has done.',
    columns: [['gm', 0], ['act', 1], ['pj', 0], ['lv', 1], ['mu', 1], ['foe', 4], ['ppg', 2], ['l4', 3], ['pr', 6], ['l4s', 7], ['po', 5], ['ah', 8]],
    groups: (season, week) => [['week', week, null, ['gm', 'act', 'pj', 'lv', 'mu']], ['foe', 'The other team', 'Opponent', ['foe', 'ga']], ['play', 'His form', 'Form', ['ppg', 'l4', 'pr', 'l4s']], ['ahead', 'What is ahead', 'Ahead', ['ah', 'po']]],
    phone: { figure: 'pj', full: ['gm', 'mu', 'act', 'lv', 'ppg', 'l4', 'foe', 'po'], compact: ['gm', 'mu', 'act'] },
  },
  'Upcoming Schedule': {
    about: 'The next several weeks side by side: who each player faces, and how much that team gives up to his position.',
    columns: [...RUN.map((w, i) => [w, i < 3 ? 0 : i]), ['savg', 1], ['ppg', 2], ['l4', 6], ['pr', 7]],
    groups: () => [['ahead', 'All these weeks', 'Overall', ['savg']], ['play', 'His form', 'Form', ['ppg', 'l4', 'pr']]],
    phone: { figure: 'savg', full: [...RUN, 'ppg', 'l4', 'pr'], compact: RUN.slice(0, 3) },
  },
  'Contracts & Cuts': {
    about: 'What each contract costs by year, and what cutting him today would really do.',
    columns: [['type', 3], ['y0', 0], ['y1', 0], ['y2', 1], ['len', 3], ['win', 1], ['cut', 0], ['n0', 1], ['cnet', 0], ['n2', 5], ['cend', 8], ['ppg', 3], ['srk', 6], ['eff', 7]],
    groups: (season) => [['deal', 'On record: the contract', 'On record', ['type', 'y0', 'y1', 'y2', 'len']], ['acts', 'What you can do', 'Actions', ['win']], ['cuts', 'Worked out: effect on the cap if you cut him today', 'If cut today', ['cut', 'n0', 'cnet', 'n2']], ['after', 'If cut later', 'Later', ['cend']], ['play', 'Value', null, ['ppg', 'pr', 'srk', 'eff']]],
    phone: { figure: 'y0', full: ['y1', 'y2', 'len', 'cut', 'n0', 'cnet', 'type', 'ppg', 'eff', 'win'], compact: ['y1', 'len', 'cut'] },
  },
  Performance: {
    about: 'How he has scored: how much, how lately, how steadily, and doing what. No contracts here.',
    columns: [['ppg', 0], ['pr', 0], ['pts', 4], ['l4', 1], ['tr', 1], ['stw', 1], ['gms', 2], ['con', 2], ['key', 3], ['fin', 6]],
    groups: (season, week, span) => [['play', `Season, ${span.regular}`, 'Season', ['ppg', 'pr', 'apr', 'pts']], ['late', `Last 4, ${span.latest}`, 'Last 4 games', ['l4', 'tr', 'l4s']], ['even', `When he plays, and how often, ${span.regular}`, 'When he plays', ['stw', 't12', 'gms', 'con']], ['does', `NFL statistics a game, ${span.regular}`, 'NFL, a game', ['key', 'st0', 'st1', 'st2', 'st3', 'st4', 'st5', 'st6']], ['plays', `Efficiency and chances, ${span.regular}`, 'Efficiency', PLAYS], ['four', `Every game he played, in four parts, ${span.regular}`, 'Boom to bust', SPLITS], ['weeks', 'Week by week', 'Weeks', ['fin']]],
    phone: { figure: 'ppg', full: ['stw', 'gms', 'con', 'pr', 'l4', 'tr', 'pts', 'key'], compact: ['stw', 'gms', 'con', 'pr', 'l4', 'tr'], two: true },
  },
  'Next Season': {
    about: 'Who is signed, who isn’t, and what is still to be decided.',
    columns: [['st27', 0], ['y1', 0], ['y2', 3], ['len', 4], ['win', 1], ['x1', 2], ['tagv', 3], ['cend', 7], ['ppg', 2], ['pr', 5], ['age', 6]],
    groups: (season) => [['deal', `Confirmed for ${season}`, 'Confirmed', ['st27', 'y0', 'y1', 'y2', 'len']], ['acts', 'Still to decide', 'To decide', ['win']], ['later', 'What a choice would cost', 'Choices', ['x1', 'tagv', 'cend']], ['play', 'Worth keeping?', 'Form', ['ppg', 'pr', 'l4', 'age']]],
    phone: { figure: 'y1', full: ['st27', 'y2', 'len', 'x1', 'tagv', 'ppg', 'pr', 'age', 'win'], compact: ['st27', 'win'] },
  },
});
/**
 * Every contract's ready-made views: columns in order and how early each gives way. Who has him and what he is paid never do, because those are what a trade or a claim
 * starts from. phone: a phone lists each contract with all of the view's columns, the figure it is about beside his name. Usual keeps the page's own columns.
 */
export const LEAGUE_VIEWS = Object.freeze({
  Usual: { columns: null, phone: { figure: 'y0', full: ['own', 'y1', 'y2', 'end', 'ppg', 'pr', 'cut', 'win'] } },
  Contracts: { columns: [['own', 0], ['type', 4], ['y0', 0], ['y1', 0], ['y2', 1], ['end', 2], ['cut', 1], ['cnet', 3], ['cend', 5], ['gtd', 6], ['tcv', 7], ['aav', 8], ['srk', 9], ['stat', 10]], phone: { figure: 'y0', full: ['own', 'y1', 'y2', 'end', 'cut', 'cnet', 'type', 'cend', 'gtd', 'tcv', 'aav', 'srk', 'stat'] } },
  Performance: { columns: [['own', 0], ['y0', 0], ['ppg', 0], ['pr', 1], ['stw', 1], ['gms', 3], ['l4', 2], ['pts', 4], ['eff', 5], ['age', 6]], phone: { figure: 'ppg', full: ['own', 'y0', 'pr', 'stw', 'gms', 'l4', 'pts', 'eff', 'age'], two: true } },
  Efficiency: { columns: [['own', 0], ['y0', 0], ['key', 0], ['stw', 2], ['ppg', 3], ['l4', 5], ['y1', 4], ['end', 6]], phone: { figure: 'y0', full: ['own', 'stw', 'ppg', 'key', ...PLAYS, 'l4', 'y1', 'end'], two: true } },
  'Off-season': { columns: [['own', 0], ['y1', 0], ['end', 1], ['ppg', 2], ['x1', 1], ['tagv', 2], ['cend', 4], ['y2', 3], ['age', 6]], phone: { figure: 'y1', full: ['own', 'end', 'ppg', 'x1', 'tagv', 'cend', 'y2', 'age'] } },
});
/** The five an owner picks from, in order (approved December 29, 2026). Several weeks side by side is the other half of Matchups & Projections, with columns of its own. */
export const VIEWS = Object.freeze(['Overview', 'Contracts & Cuts', 'Performance', 'Next Season', 'Matchups & Projections']);
export const WEEKLY = 'Matchups & Projections', SCHEDULE = 'Upcoming Schedule', NEXT = 'Next Season', CUTS = 'Contracts & Cuts', FORM = 'Performance';
/** A view kept under a name it had before December 29, 2026. */
export const RENAMED = Object.freeze({ Contracts: CUTS, 'Off-season': NEXT, Usual: 'Overview', 'Roster Overview': 'Overview' });
/** Columns an owner can add to any view, beside the ones already in one of the views. */
export const EXTRA = Object.freeze([...PLAYS, ...SPLITS, 't12', 'apr', 'l4s', 'foe', 'ga', 'po', 'type', 'stat', 'calls', 'yl', 'end', 'aav', 'tcv', 'gtd', 'ern', 'epw', 'pcap', 'bye', 'age']);
/** These belong to one chosen week, so only Matchups & Projections offers them; the ones for his next game are the other way round. The weeks side by side belong to its next weeks. */
export const WEEK_ONLY = Object.freeze(['gm', 'act', 'lv', 'ga', 'foe', 'l4s', 'ah', 'po']), NEXT_ONLY = Object.freeze(['nx', 'tw']), RUN_ONLY = Object.freeze([...RUN, 'savg']);
