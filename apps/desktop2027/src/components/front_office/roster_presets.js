// The roster's five ready-made views: what each one is for, its columns in order, how early a column gives way on a narrower screen (0 stays), the headings over them,
// and where each figure goes on a phone. An owner's own order and choice of columns is kept beside these and never changes them.
/** groups(season, week) -> [[key, heading, short heading, columns]]. phone: figure (beside the name), then the rest; compact: the few that stay in the short list. */
export const PRESETS = Object.freeze({
  'Roster Overview': {
    about: 'Who plays next, how he has been doing, and what can be done with him.',
    columns: [['av', 1], ['nx', 0], ['mu', 1], ['pj', 0], ['tw', 2], ['ppg', 3], ['pr', 5], ['l4', 7], ['win', 2], ['y0', 1], ['y1', 4], ['end', 8]],
    groups: () => [['week', 'Next game', null, ['nx', 'mu', 'pj']], ['now', 'This week', null, ['tw']], ['play', 'This season', 'Season', ['ppg', 'pr', 'l4']], ['acts', 'What you can do', 'Actions', ['win']], ['cost', 'Salary', null, ['y0', 'y1', 'end']]],
    phone: { figure: 'pj', full: ['nx', 'mu', 'tw', 'ppg', 'l4', 'pr', 'y0', 'y1', 'av', 'win'], compact: ['nx', 'mu', 'tw'] },
  },
  'Matchups & Projections': {
    about: 'One week’s lineup question: the game, the opponent, and what each player has done.',
    columns: [['gm', 0], ['act', 1], ['pj', 0], ['lv', 1], ['mu', 1], ['foe', 4], ['ppg', 2], ['l4', 3], ['pr', 6], ['l4s', 7], ['po', 5], ['ah', 8]],
    groups: (season, week) => [['week', week, null, ['gm', 'act', 'pj', 'lv', 'mu']], ['foe', 'The other team', 'Opponent', ['foe', 'ga']], ['play', 'His form', 'Form', ['ppg', 'l4', 'pr', 'l4s']], ['ahead', 'What is ahead', 'Ahead', ['ah', 'po']]],
    phone: { figure: 'pj', full: ['gm', 'mu', 'act', 'lv', 'ppg', 'l4', 'foe', 'po'], compact: ['gm', 'mu', 'act'] },
  },
  'Contracts & Cuts': {
    about: 'What each contract costs by year, and what cutting him today would really do.',
    columns: [['type', 3], ['y0', 0], ['y1', 0], ['y2', 1], ['len', 2], ['win', 5], ['cut', 0], ['n0', 2], ['cnet', 1], ['n2', 4], ['cend', 8], ['ppg', 3], ['srk', 6], ['eff', 7]],
    groups: (season) => [['deal', 'On record: the contract', 'On record', ['type', 'y0', 'y1', 'y2', 'len']], ['acts', 'What you can do', 'Actions', ['win']], ['cuts', 'Worked out: if you cut him today', 'If cut today', ['cut', 'n0', 'cnet', 'n2']], ['after', 'If cut later', 'Later', ['cend']], ['play', 'What he gives for it', 'Value', ['ppg', 'pr', 'srk', 'eff']]],
    phone: { figure: 'y0', full: ['y1', 'y2', 'len', 'cut', 'n0', 'cnet', 'type', 'ppg', 'eff', 'win'], compact: ['y1', 'len', 'cut'] },
  },
  Performance: {
    about: 'How he has scored: how much, how lately, how steadily, and doing what. No contracts here.',
    columns: [['ppg', 0], ['pr', 0], ['pts', 1], ['gms', 1], ['l4', 1], ['tr', 1], ['con', 2], ['t12', 4], ['key', 3], ['fin', 6]],
    groups: () => [['play', 'This season', 'Season', ['ppg', 'pr', 'apr', 'pts', 'gms']], ['late', 'Lately', null, ['l4', 'tr', 'l4s']], ['even', 'How steady', 'Steady', ['con', 't12']], ['does', 'What he does, a game', 'A game', ['key', 'st0', 'st1', 'st2', 'st3', 'st4', 'st5', 'st6']], ['weeks', 'Week by week', 'Weeks', ['fin']]],
    phone: { figure: 'ppg', full: ['pr', 'pts', 'gms', 'l4', 'tr', 'con', 't12', 'key'], compact: ['pr', 'l4', 'tr'] },
  },
  'Next Season': {
    about: 'Who is signed, who isn’t, and what is still to be decided.',
    columns: [['st27', 0], ['y1', 0], ['y2', 3], ['len', 4], ['win', 1], ['x1', 2], ['tagv', 3], ['cend', 7], ['ppg', 2], ['pr', 5], ['age', 6]],
    groups: (season) => [['deal', `Confirmed for ${season + 1}`, 'Confirmed', ['st27', 'y1', 'y2', 'len']], ['acts', 'Still to decide', 'To decide', ['win']], ['later', 'What a choice would cost', 'Choices', ['x1', 'tagv', 'cend']], ['play', 'Worth keeping?', 'Form', ['ppg', 'pr', 'l4', 'age']]],
    phone: { figure: 'y1', full: ['st27', 'y2', 'len', 'x1', 'tagv', 'ppg', 'pr', 'age', 'win'], compact: ['st27', 'win'] },
  },
});
export const WEEKLY = 'Matchups & Projections', NEXT = 'Next Season', CUTS = 'Contracts & Cuts', FORM = 'Performance';
/** A view kept under the name it had before December 27, 2026. */
export const RENAMED = Object.freeze({ Contracts: CUTS, 'Off-season': NEXT, Usual: 'Roster Overview' });
/** Columns an owner can add to any view, beside the ones already in one of the five. */
export const EXTRA = Object.freeze(['apr', 'l4s', 'foe', 'ga', 'po', 'type', 'stat', 'calls', 'yl', 'end', 'aav', 'tcv', 'gtd', 'ern', 'epw', 'pcap', 'bye', 'age']);
/** These belong to one chosen week, so only Matchups & Projections offers them; the ones for his next game are the other way round. */
export const WEEK_ONLY = Object.freeze(['gm', 'act', 'lv', 'ga', 'foe', 'l4s', 'ah', 'po']), NEXT_ONLY = Object.freeze(['nx', 'tw']);
