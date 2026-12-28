// A made-up contract history in the shape the private build's has (scripts/contract_history_private.py). No player, team or deal here is real.
import { HISTORY_VERSION } from '../../src/data/contract_history.js';
const head = { version: HISTORY_VERSION, first: 2011, last: 2025, asOf: '2026-12-26', rulings: { 'n1': 'The commissioner let this contract stand as filed.' },
  // kept and then tagged again; that second one, kept until it ran out; won by another team; let go before the auction
  tags: [{ y: 2021, p: '504', t: 1, r: 'e', k: 't', o: 38, m: 41, q: 20210501, b: 20220301, a: 2, c: 1, x: [20220501, 'x', 8, 61] }, { y: 2020, p: '504', t: 1, r: 'a', k: 'f', m: 30, q: 20200501 },
    { y: 2013, p: '503', t: 1, r: 'w', k: 'f', o: 35, m: 40, q: 20130601, d: 20130610, w: 7 }, { y: 2012, p: '502', t: 8, r: 'd', k: 'o', m: 12, q: 20120501, d: 20120701, i: 'A made-up note' }] };
const book = {
  // five contracts: a draft pick extended, restructured and traded; a waiver claim; two short stays; and one still running through 2027
  501: [
    { k: '201906021900-DRF', h: 'd', t: 2, y: [2019, 2021], p: 5, o: [5, 5, 5], s: [[2019, [[1, 16, 2, 5, 2021, 'CC']]], [2020, [[1, 9, 2, 5, 2021, 'CC'], [10, 16, 3, 5, 2022, 'CR']]], [2021, [[1, 17, 3, 8, 2023, 'DC']], [10, 2023]], [2022, [[1, 17, 3, 12, 2023, 'RD']], null, [['y', 2022]]]],
      e: [{ e: 'T', d: 20201110, t: 3, u: 2 }, { e: 'E', d: [20201110, 20201120], y: 2022, t: 3, b: 1, q: 'i', s: [[2020, 5], [2021, null], [2022, 12]] }, { e: 'R', d: 20210801, t: 3, s: [[2021, 8], [2022, 12]], q: 's' }], x: ['c', 20230301, 1], r: ['n1'], a: 'f' },
    { k: '202309200900-CLM', h: 'w', t: 4, y: [2023, 2023], p: 12, o: [12], c: '201906021900-DRF', s: [[2023, [[3, 10, 4, 12, 2023, 'CC']]]], x: ['c', 20231115, 1] },
    { k: '202311220900-BID', h: 'b', t: 5, y: [2023, 2023], p: 1, o: [1], s: [[2023, [[12, 12, 5, 1, 2023, 'CC']]]], x: ['c', 20231129, 1] },
    { k: '202312030900-FCF', h: 'f', t: 6, y: [2023, 2023], p: 1, o: [1], s: [[2023, [[14, 15, 6, 1, 2023, 'CC']]]], x: ['e', [20231220, 20240301], 0] },
    { k: '202507251200-AUC', h: 'a', t: 2, y: [2025, 2026], p: 10, o: [15, 5], s: [[2025, [[1, 17, 2, 15, 2026, 'CC']]]], e: [{ e: 'A', d: 20250726, t: 2, y: 2026, l: 'h', s: [[2025, 15], [2026, 5, 1]] }, { e: 'E', d: 20250901, y: 2027, t: 2, s: [[2025, 15], [2026, 5], [2027, 20]] }], n: [2, 2027] }],
  // terms not on record, then a value that was one of two while the day it changed is unknown
  502: [
    { k: '201208010900-LOD', h: 'c', t: 8, y: [2012, null], p: null, o: null, s: [[2012, [[1, 2, 8, null, null, 'UU']]]], x: ['m', 20120920, 0] },
    { k: '201208300900-AUC', h: 'a', t: 1, y: [2012, 2012], p: 2, o: [2], b: 1, s: [[2012, [[4, 6, 1, null, 2012, 'UC', [2, 9, null, null]], [7, 16, 1, 9, 2012, 'RC']]]], e: [{ e: 'C', d: [20121001, 20121020], m: 9, t: 1, i: 'His 2012 salary went from $2,000 to $9,000' }], x: ['e', 20130301, 0] }],
  // tagged and kept, on a request alone; tagged and lost, its end not logged; drafted before the day his file starts; picked up and cut between two weeks; then years added before a season and during one
  504: [
    { k: '202008010900-AUC', h: 'a', t: 1, y: [2020, 2020], p: 30, o: [30], s: [[2020, [[1, 16, 1, 30, 2020, 'CC']]], [2021, [[1, 17, 1, 41, 2021, 'CC']]]], x: ['e', 20220301, 0],
      e: [{ e: 'G', d: 20210501, t: 1, y: 2021, m: 41, o: 38, k: 't', q: 's', s: [[2021, 41]], z: 'k' }] },
    { k: '202205010900-ERA', h: 'x', t: 8, y: [2022, 2022], p: 61, o: [61], g: [1], s: [[2022, [[1, 17, 8, 61, 2022, 'CC']]]], x: ['u', 20230505, 0] },
    { k: '202311180900-OTH', h: 'd', t: 6, y: [2023, 2025], o: [2, null, null], z: 20230628, s: [[2023, [[1, 17, 6, 2, 2025, 'CC']]]], x: ['c', 20240719, 2] },
    { k: '202412180900-BID', h: 'b', t: 3, y: [2024, 2024], p: 1, o: [1], s: [], e: [{ e: 'T', d: 20241219, t: 5, u: 3 }], x: ['c', 20241220, 1] },
    // years added before the season with a different pay each year, and an MYM with only this season's change on record
    { k: '202508060730-BID', h: 'b', t: 9, y: [2025, 2025], p: 7, o: [7], s: [[2025, [[1, 5, 9, 4, 2027, 'CC']]]], e: [{ e: 'P', d: 20250811, t: 9, y: 2027, s: [[2025, 4], [2026, 4], [2027, 13]] }], x: ['c', 20251010, 2] },
    { k: '202510200900-BID', h: 'b', t: 7, y: [2025, 2025], p: 4, o: [4], s: [[2025, [[8, 17, 7, 6, 2027, 'CC']]]], e: [{ e: 'Y', d: 20251022, t: 7, y: 2027, l: 'f', s: [[2025, 6], [2026, 6], [2027, 6]] }, { e: 'C', d: 20251022, m: 6, i: 'His 2025 salary went from $4,000 to $6,000' }], x: ['c', 20260110, 2] }],
  // tagged by one team and won by another: his contract ends there, and the next one begins. Then years added as part of a trade, the paperwork later that day, and a salary the commissioner set
  503: [{ k: '201108230417-AUC', h: 'a', t: 1, y: [2011, 2012], p: 1, o: [1, 1], s: [[2011, [[1, 16, 1, 1, 2012, 'CC']]], [2012, [[1, 16, 1, 1, 2012, 'RC']]]], e: [{ e: 'G', d: 20130601, t: 1, y: 2013, o: 35, z: 'w' }], x: ['g', 20130610, 1] },
    { k: '201306101200-ERA', h: 'x', t: 7, y: [2013, 2013], p: 40, o: [40], g: [1], s: [[2013, [[1, 16, 1, 40, 2014, 'CC']]], [2014, [[1, 16, 1, 60, 2014, 'SC']], [45, null]]], e: [{ e: 'E', d: 20130620, t: 7, y: 2014, s: [[2013, 40], [2014, 60]], w: ['o', 20130620, '19:12'] }, { e: 'T', d: 20130620, h: '08:06', t: 1, u: 7 }], x: ['e', 20150301, 0] }],
  // the season being played: a contract cut during it, one that began and ended in it after a trade, a week's stay, and the one he has now
  505: [
    { k: '202407151200-AUC', h: 'a', t: 9, y: [2024, 2026], p: 6, o: [6, 6, 6], s: [[2024, [[1, 17, 9, 6, 2026, 'CC']]], [2025, [[1, 17, 9, 6, 2026, 'CC']]]], x: ['c', 20261011, 1], l: [6, 2026] },
    { k: '202610150900-BID', h: 'b', t: 4, y: [2026], p: 27, s: [], e: [{ e: 'T', d: 20261029, h: '09:10', t: 5, u: 4 }, { e: 'Y', d: 20261029, h: '18:05', y: 2027, t: 5, s: [[2026, 27], [2027, 27]] }], x: ['c', 20261125, 2], l: [27, 2027] },
    { k: '202611260900-FCF', h: 'f', t: 6, y: [2026], s: [], x: ['c', 20261203, 1] },
    { k: '202612040900-BID', h: 'b', t: 3, y: [2026], p: 3, s: [], n: [3, 2028] }],
  // still running, and with a team that isn't the one the reviewed seasons end on
  506: [{ k: '202308011200-AUC', h: 'a', t: 1, y: [2023, 2025], p: 9, o: [9, 9, 9], s: [[2023, [[1, 17, 1, 9, 2025, 'CC']]], [2024, [[1, 17, 2, 9, 2025, 'CC']]], [2025, [[1, 17, 4, 9, 2026, 'CC']]]], e: [{ e: 'T', d: 20240501, t: 2, u: 1 }, { e: 'T', d: 20250501, t: 4, u: 2 }, { e: 'T', d: 20260601, t: 8, u: 4 }], n: [8, 2026] }],
};
/** ids: {made-up id: the id to write instead}, for a test whose players have their own. */
export const madeUpHistory = (ids = {}) => [JSON.stringify({ ...head, tags: head.tags.map((t) => ({ ...t, p: ids[t.p] ?? t.p })) }), ...Object.entries(book).map(([id, c]) => `${ids[id] ?? id}|Sample, ${id}|RB|${JSON.stringify(c)}`)].join('\n');
export const madeUpModule = (ids) => `export const CONTRACT_HISTORY_TEXT = ${JSON.stringify(madeUpHistory(ids))};\n`;
/** A made-up review in the shape of the private one. */
export const MADE_UP_REVIEW = { version: HISTORY_VERSION, baseline: '3.2', asOf: '2026-12-26', rulings: { 'DR-MADEUP-01': { date: '2026-12-27', about: 'A made-up player', text: 'The filed length stands. MFL’s one year stays beside it as evidence.' } },
  items: [
    { id: 'OI-901', status: 'Open', need: 'decide', found: 'A made-up finding about both records.', kind: 'contract', category: 'Records disagree', seasons: [2025], player: 'Sample, One', title: 'Sample, One', playerId: '501', contractId: '501-202507251200-AUC', teams: [2], confidence: 'Medium', known: 'Final season 2026. Medium confidence', shown: 'the chosen value, both records shown, never High', question: 'Which record is right about the salary in 2025?', missing: 'x',
      evidence: [['Agreed terms', '2025', 'through 2026, $15,000', 'Forum t1 post 1', '2025-08-01'], ['Event', null, 'Trade', 'Logged', '2025-09-01 to 2025-09-04']], conflicts: [['2025', 'salary', '15000.0', '10000.0', 'MFL', 'x', 'y', true]], rulings: ['DR-MADEUP-01'], related: ['CRR-901'] },
    { id: 'OI-902', status: 'Open', need: 'missing', kind: 'contract', category: 'Commissioner load', seasons: [2020], player: 'Sample, Two', title: 'Sample, Two', playerId: '502', contractId: null, teams: [8], confidence: 'Unknown', known: 'On the roster of 0008 on Mar 31, 2020', shown: 'Unknown, no value', question: 'What were the length and salary while he was on the roster?', missing: 'x', evidence: [], conflicts: [], rulings: [], related: [] },
    { id: 'OI-903', status: 'Open', need: 'financial', kind: 'financial', category: 'Penalties', seasons: [2022], player: null, title: '0011, 2 cuts', playerId: null, contractId: null, teams: [11], confidence: 'Not graded', known: '$3,150 on the commissioner\'s list', shown: 'penalty report only', question: 'Which cuts make up the MFL total?', missing: 'x', evidence: [], conflicts: [], rulings: [], related: [] },
    { id: 'CRR-901', status: 'Settled by ruling', need: 'resolved', kind: 'contract', category: 'Contract length', seasons: [2025], player: 'Sample, One', title: 'Two years filed, one year in MFL', playerId: '501', contractId: null, teams: [], confidence: 'See the outcome', known: null, shown: null, question: null, missing: null, outcome: 'It stands as filed.', evidence: [], conflicts: [], rulings: ['DR-MADEUP-01'], related: [] }],
  corrections: [
    { id: 'UC-9001', approval: 'Proposed', class: 'material', effect: 'adds', why: 'The approved package lacks 2026', terms: 'agreed terms', change: 'Salaries first agreed', player: 'Sample, One', pos: 'RB', playerId: '501', contractId: '501-202507251200-AUC', teams: [2], seasons: [2025, 2026], was: '$15,000 in 2025, blank in 2026', now: '$15,000 in 2025, $5,000 in 2026', confidence: 'Reconstructed', proof: 'Each year is stated by the owner’s own post', notProved: 'No MFL record gives 2026.', decide: false, openItem: 'OI-901', evidence: [['The team’s post', '2025-08-01', 'States every year (“15 and 5”)', 'League forum, t1 post 1']], history: [['2026-12-27', 'Added'], ['2026-12-28', 'Checked again']] },
    { id: 'UC-9002', approval: 'Withdrawn', class: 'material', effect: 'changes', why: 'x', terms: 'type of change', change: 'Years added before the season', player: 'Sample, Two', pos: 'RB', playerId: '502', contractId: '502-201208300900-AUC', teams: [1], seasons: [2012], was: 'Mid-Year Multi', now: 'Years added before the season', confidence: null, proof: 'A made-up record says otherwise.', notProved: null, decide: false, openItem: null, evidence: [['League rule', null, 'A made-up rule', 'League rule']], history: [['2026-12-28', 'Withdrawn']] }],
  tags: [{ id: 'TN-901', season: 2022, team: 1, player: 'Sample, Four', pos: 'RB', playerId: '504', type: 'Offense tag', price: 12000, asked: '2022-05-01', outcome: 'Withdrawn', why: 'A made-up reason: team 0001 chose someone else', source: 'A made-up form' }],
  errorsAre: 'A made-up sentence about one corrected team-week.',
  errors: [{ id: 'EE-901', season: 2019, week: 6, team: 4, wronglyOver: 7000, now: 'not over the cap', changed: 'Sample, One: $19,000 (active) to $12,000 (active)', why: 'a made-up reason', fixedIn: 'v3.2', firstSix: true }] };
