// League › History › Reports Library: every league report, the question it answers, how far back it goes, whether it exists yet, and its one home.
// state: ready · partly · later. A report without a home has no link. Wording is plain; a report that isn't built says so instead of opening an empty page.
const at = (label, href) => ({ label, href });
const L = 'league/', H = L + 'history/';
export const REPORT_STATES = Object.freeze({ ready: 'Available', partly: 'Partial', later: 'Not available yet' });
export const LEAGUE_REPORTS = Object.freeze([
  ['Champions and history', [
    ['Champions', 'Who won each season, and as which team', '2010–2025', 'ready', at('History › Champions', H + 'champions')],
    ['Season archive', 'Final order, records and scoring of any past season', '2010–2025. Seeds from 2014', 'ready', at('History › Season archive', H + 'season-archive')],
    ['Owner careers', 'Each owner’s seasons, team names, titles and finishes', '2010–2025', 'ready', at('History › Owner careers', H + 'owner-careers')],
    ['Record book', 'Best and toughest seasons, and single-week scores', '2010–2025, regular seasons', 'ready', at('History › Records', H + 'records')],
    ['Division cycles', 'Who shared a division, and how strong each one was', '2011–2025', 'ready', at('History › Division cycles', H + 'division-cycles')],
    ['Past playoffs', 'Every bracket, title game and the picks they set', '2010–2025', 'ready', at('Game Day › Playoffs', 'game-day/playoffs')]]],
  ['Rivalries and competition', [
    ['Head-to-head', 'Your record against each owner', 'Regular season 2012 and 2020–2025. Playoffs 2010–2025', 'partly', at('History › Rivalries', H + 'rivalries')],
    ['All-Play', 'How each team does against everyone, every week', 'This season. Past seasons in the archive', 'ready', at('Standings › All-Play', L + 'standings/all-play')],
    ['Weekly scores', 'Every team’s score each week and the weekly highs', 'This season', 'ready', at('Standings › Weekly', L + 'standings/weekly')],
    ['Forecast history', 'Each saved season forecast, with the day it was made', '2026, 10 saved forecasts', 'partly', at('Standings › Forecast history', L + 'standings/forecast-history')],
    ['Scoring by position', 'Where each team’s points came from', null, 'later', null],
    ['Schedule strength', 'How hard each team’s opponents were', null, 'later', null]]],
  ['Rookie Draft', [
    ['Draft history', 'Every rookie pick and who made it', '2012–2026', 'ready', at('Rookie Draft › History', 'rookie-draft/history')],
    ['Next draft order', 'Who holds each first-round pick', '2027', 'ready', at('Standings › Final standings', L + 'standings/final-standings')],
    ['Draft tendencies', 'What each owner tends to pick', null, 'later', null],
    ['Hit rates', 'How often picks at each spot worked out', null, 'later', null]]],
  ['Auctions', [
    ['Auction results', 'Who won each player, and the price', '2026', 'partly', at('Auctions › League results', 'auctions/league-results')],
    ['Auction spending', 'What each team spent', '2026', 'partly', at('Auctions › Auction summary', 'auctions/auction-summary')],
    ['Auction purchases', 'What each player has scored since being won', '2026', 'partly', at('Statistics › Value', 'statistics/value')],
    ['Price history', 'What similar players cost in earlier years', null, 'later', null]]],
  ['Trades', [
    ['Trades and moves', 'Every recorded move', '2026', 'partly', at('League › Transactions', L + 'transactions')],
    ['Traded picks', 'Who holds each future pick, and where it came from', '2027', 'ready', at('Transactions › Traded picks', L + 'transactions/traded-picks')],
    ['Trade results', 'What each traded player did before and after', '2026', 'partly', at('Statistics › Value', 'statistics/value')]]],
  ['Contracts and cap', [
    ['Salary commitments', 'What every team owes, by season', '2026 on', 'ready', at('Cap Plan › Compare teams', 'front-office/cap-plan/compare-teams')],
    ['Adjustments and penalties', 'Charges and credits on your cap', '2026', 'partly', at('Front Office › Adjustments & Penalties', 'front-office/adjustments-and-penalties')],
    ['Contract activity', 'Signings, extensions, tags and cuts', '2026', 'partly', at('Front Office › Activity & History', 'front-office/activity-and-history')],
    ['Rulings and penalties', 'What the commissioner has posted', null, 'later', null]]],
  ['Statistics', [
    ['Player stats', 'Points and NFL stats for every player', '2011–2026', 'ready', at('Statistics › Player stats', 'statistics/player-stats')],
    ['Player records', 'The best weeks, seasons and careers', '2011–2026, regular seasons', 'ready', at('Statistics › Records', 'statistics/records')],
    ['Positions by era', 'What each position has scored under each set of rules', '2011–2026', 'ready', at('Statistics › Positions by era', 'statistics/positions-by-era')],
    ['Stat corrections', 'Scores that changed after the games', '2026, since the December 15 read', 'partly', at('Statistics › Stat corrections', 'statistics/stat-corrections')],
    ['Advanced player value', 'Points compared with a replacement player', null, 'later', null]]],
].flatMap(([category, rows]) => rows.map(([name, answers, covers, state, home]) => Object.freeze({ category, name, answers, covers, state, home }))));
export const REPORT_GROUPS = Object.freeze([...new Set(LEAGUE_REPORTS.map((r) => r.category))]);
/** League › Franchises › League trackers: one index, each tracker in its own home. */
export const LEAGUE_TRACKERS = Object.freeze([
  ['Franchise tags', 'Tags in place this season, and what a tag would cost', 'ready', at('Front Office › Contract Actions', 'front-office/contract-actions')],
  ['Contract deadlines', 'Every contract date and window', 'ready', at('League › Calendar', L + 'calendar')],
  ['Draft picks', 'Who holds every pick', 'ready', at('Rookie Draft › All picks', 'rookie-draft/all-picks')],
  ['Cap commitments', 'Every team’s salary by season', 'ready', at('Cap Plan › Compare teams', 'front-office/cap-plan/compare-teams')],
  ['Playoff status', 'Seeds, byes and both brackets', 'ready', at('Game Day › Playoffs', 'game-day/playoffs')],
  ['Injured reserve and taxi', 'How many each team has', 'ready', at('League › Franchises', L + 'franchises')],
  ['Auction nominations', 'Nominations made and still owed', 'later', null],
  ['Expired Rookie Auction', 'Who has been kept and at what price', 'later', null],
  ['Posted rule violations', 'Only what the commissioner has posted', 'later', null],
].map(([name, answers, state, home]) => Object.freeze({ name, answers, state, home })));
