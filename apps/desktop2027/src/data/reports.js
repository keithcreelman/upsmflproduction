// League › History › Reports Library: every league report, the question it answers, how far back it goes, whether it exists yet, and its one home.
// state: ready · partly · building · later. A report that can't be opened yet has no link: planned says where it will be. Wording is plain.
const at = (label, href) => ({ label, href });
const L = 'league/', H = L + 'history/';
export const REPORT_STATES = Object.freeze({ ready: 'Available', partly: 'Partial', building: 'In development', later: 'Not available yet' });
export const LEAGUE_REPORTS = Object.freeze([
  ['League and owner history', [
    ['Champions and finishes', 'Who won each season and where everyone finished, under that season’s team name', '2010–2025 · 2010 labeled Redraft auction', 'ready', at('History › Champions', H + 'champions')],
    ['Season archive and brackets', 'Any past season’s standings, scoring and brackets', '2010–2025 · seeds where MFL’s bracket was read', 'partly', at('History › Season archive', H + 'season-archive')],
    ['Owner careers and records', 'Each owner’s seasons, team names, titles and finishes', '2010–2025', 'ready', at('History › Owner careers', H + 'owner-careers')],
    ['Record book', 'Best and toughest seasons, and single-week scores', '2010–2025 · regular seasons', 'ready', at('History › Records', H + 'records')],
    ['Division cycles', 'Division membership and standings by three-year cycle', '2011–2025', 'ready', at('History › Division cycles', H + 'division-cycles')],
    ['Weekly high scores, consolation history, team timelines', 'Proposed reports', null, 'building', 'History']]],
  ['Rivalries and competitive performance', [
    ['Head-to-head and rivalries', 'Series record against any owner, across new team names', 'Regular season 2012 and 2020–2025 · playoffs 2010–2025', 'partly', at('History › Rivalries', H + 'rivalries')],
    ['All-Play', 'How each team scored against the whole league, week by week', '2010–2025 seasons and 2026 to date', 'ready', at('Standings › All-Play', L + 'standings/all-play')],
    ['Weekly scores and trends', 'Every team’s score and place each week', '2026', 'ready', at('Standings › Weekly', L + 'standings/weekly')],
    ['Starter scoring by position', 'What each team’s starters score at all nine positions, per start', '2026 · any weeks, playoffs apart', 'ready', at('Franchises › Performance', L + 'franchises/performance')],
    ['Strength of schedule, lineup efficiency trends', 'Proposed reports', null, 'building', 'Standings']]],
  ['Rookie Draft', [
    ['Draft history', 'Every rookie pick and who made it', 'Since 2012 · 2012–2017 from the league workbook', 'ready', at('Rookie Draft › History', 'rookie-draft/history')],
    ['Next draft order', 'Who holds each first-round pick', '2027 · Projected until MFL records it', 'ready', at('Standings › Final standings', L + 'standings/final-standings')],
    ['Owner draft tendencies', 'How each owner drafts, by round and position', null, 'building', 'Rookie Draft › History'],
    ['Draft-day trades and draft value', 'Picks traded on draft day; value by slot', null, 'building', 'Rookie Draft › History'],
    ['Hit rates', 'Proposed · needs validation', null, 'building', 'Rookie Draft › History']]],
  ['Auctions', [
    ['Free Agent Auction results', 'Winning prices by year', '2026 · earlier years not connected', 'partly', at('Auctions › League results', 'auctions/league-results')],
    ['Auction spending', 'What each team spent', '2026', 'partly', at('Auctions › Auction summary', 'auctions/auction-summary')],
    ['Auction purchases', 'What each player has scored since being won', '2026', 'partly', at('Statistics › Value', 'statistics/value')],
    ['Market index, ERA and tag history, auction value', 'Proposed reports', 'ERA records before 2022 unknown', 'building', 'Auctions › Comparables']]],
  ['Trades', [
    ['Trade history and partners', 'Every completed trade and who trades with whom', '2026', 'partly', at('League › Transactions', L + 'transactions')],
    ['Traded picks', 'Who holds each future pick, and where it came from', '2027', 'ready', at('Transactions › Traded picks', L + 'transactions/traded-picks')],
    ['Trade results', 'What each traded player did before and after', '2026', 'partly', at('Statistics › Value', 'statistics/value')]]],
  ['Financials', [
    ['Contract ledger', 'Every contract action in one record', null, 'later', 'League › Transactions'],
    ['Salary adjustments', 'Posted adjustments by year', '2026 · your own team', 'partly', at('Front Office › Adjustments & Penalties', 'front-office/adjustments-and-penalties')],
    ['Commitments', 'Future salary by franchise', '2026 on', 'ready', at('Cap Plan › Compare teams', 'front-office/cap-plan/compare-teams')],
    ['Contract activity', 'Signings, extensions, tags and cuts', '2026 · your own team', 'partly', at('Front Office › Activity & History', 'front-office/activity-and-history')],
    ['Cut history', 'Releases and their cap charges', 'Many older cut charges lack a player', 'building', 'League › Transactions'],
    ['Disciplinary history', 'Rulings, fines, forfeited picks', 'No public record yet', 'later', 'League › Rulings and penalties']]],
  ['Statistics & Methods', [
    ['Player stats and season highs', 'Points and NFL stats for every player, and the best weeks', '2011–2026', 'ready', at('Statistics › Player stats', 'statistics/player-stats')],
    ['Player records', 'The best weeks, seasons and careers', '2011–2026, regular seasons', 'ready', at('Statistics › Records', 'statistics/records')],
    ['Positions by era', 'What each position has scored under each set of rules', '2011–2026', 'ready', at('Statistics › Positions by era', 'statistics/positions-by-era')],
    ['Stat Corrections', 'Every change to a published score: original and revised value, class, when it was found and what it affected', '2026, since the December 15 read', 'partly', at('Statistics › Stat corrections', 'statistics/stat-corrections')],
    ['Forecast history', 'Each saved playoff and title forecast with its calculation date, compared with what happened. No original is on record for 2021–2025', '2026, 10 saved forecasts', 'partly', at('Standings › Forecast history', L + 'standings/forecast-history')],
    ['Forecast method and replay', 'How the forecast works and how a 2021–2025 replay of its preseason version scored', 'Replay of 2021–2025, made Sep 12, 2026', 'ready', at('Standings › Forecast history', L + 'standings/forecast-history')],
    ['Advanced analytics', 'Expected points, points above replacement, dynasty trends', 'Shown only after validation', 'building', 'Statistics']]],
].flatMap(([category, rows]) => rows.map(([name, answers, covers, state, home]) => Object.freeze({ category, name, answers, covers, state, home: typeof home === 'string' ? null : home, planned: typeof home === 'string' ? home : null }))));
export const REPORT_GROUPS = Object.freeze([...new Set(LEAGUE_REPORTS.map((r) => r.category))]);
/** League › Franchises › League trackers: one index, each tracker in its own home. official: the commissioner's own decisions, listed apart from activity. */
export const LEAGUE_TRACKERS = Object.freeze([
  ['Franchise tags', 'Tags in place this season, and what a tag would cost', 'ready', at('Front Office › Contract Actions', 'front-office/contract-actions')],
  ['Contract deadlines', 'Every contract date and window', 'ready', at('League › Calendar', L + 'calendar')],
  ['Draft picks', 'Who holds every pick', 'ready', at('Rookie Draft › All picks', 'rookie-draft/all-picks')],
  ['Cap commitments', 'Every team’s salary by season', 'ready', at('Cap Plan › Compare teams', 'front-office/cap-plan/compare-teams')],
  ['Playoff status', 'Seeds, byes and both brackets', 'ready', at('Game Day › Playoffs', 'game-day/playoffs')],
  ['Injured reserve and taxi', 'How many each team has', 'ready', at('League › Franchises', L + 'franchises')],
  ['Auction nominations', 'Nominations made and still owed', 'later', null],
  ['Expired Rookie Auction', 'Who has been kept and at what price', 'later', null],
  ['Rulings and penalties', 'Violations, fines and forfeited picks, each with its decision and date', 'later', null, true],
].map(([name, answers, state, home, official = false]) => Object.freeze({ name, answers, state, home, official })));
