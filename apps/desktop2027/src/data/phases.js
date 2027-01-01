// The phase list (M0 to M6) from the Gate 2 plan. Names and order only; estimates are deliberately not shown (they are a judgment).
export const PHASES = Object.freeze([
  { id: 'M0', name: 'Foundation, including private hosting', built: true, areas: [], note: 'Tokens, fonts, formats, components, data tiers, report an issue, regression tests.' },
  { id: 'M1', name: 'Shell and Home', built: true, areas: ['Home'], note: 'Header, navigation, Alerts, Home on simulated data.' },
  { id: 'M2', name: 'Front Office (read-only and simulated flows)', built: false, areas: ['Front Office'], note: 'In progress: all six sections are navigable on sample data. Transactions and financial validation remain pending.' },
  { id: 'M3', name: 'Players', built: false, areas: ['Players'], note: 'In progress: Browse, profile, Compare, Watchlist and Injuries on sample data; verified sources and eligibility pending.' },
  { id: 'M4', name: 'Statistics', built: false, areas: ['Statistics'], note: 'In progress: sample rankings, weekly finishes, research and source methods. Historical periods and verified sources pending.' },
  { id: 'M5', name: 'Market (views only)', built: false, areas: ['Market'], note: 'In progress: sample Free agents, My bids, Trade war room and Results; no live eligibility or submissions.' },
  { id: 'M6', name: 'Game Day', built: false, areas: ['Game Day'], note: 'In progress: sample matchup, lineup rehearsal and scoreboard; verified scoring and shared engine pending.' },
]);
