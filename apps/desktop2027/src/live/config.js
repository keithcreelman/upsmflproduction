// The league server's address is NOT here: the page asks its own site, and only the relay (hosted-live/read_relay.js) knows where the league is.
// Only a build stamped `network: "read-only"` is connected (scripts/lib/hosted_snapshot.mjs stamps it); every other build isn't.
export const LIVE_CONFIG = Object.freeze({ leagueId: '74598', season: '2026', projections: 'mfl' });
export const isConnectedBuild = (stamp) => !!stamp && stamp.network === 'read-only' && stamp.tier === 'hosted-snapshot-candidate';
