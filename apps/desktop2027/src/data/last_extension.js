// Which team made the last extension on each contract that ends after this season: player -> franchise. Pure data.
// Read December 27, 2026 from the contract text MFL shows for each player ("Ext: …", the last team named), and checked against the league's own extension posts for every
// player who has changed teams since. A trade alone can't answer it: a team often extends a player as its last act before trading him, and he may come back.
export const LAST_EXTENDED_BY = Object.freeze({
  season: 2026, readOn: '2026-12-27',
  by: Object.freeze({ 12626: '0006', 14104: '0006', 14823: '0010', 14832: '0011', 14835: '0009', 14836: '0005', 15708: '0010', 15710: '0012', 15753: '0002', 15754: '0010', 15757: '0006', 15794: '0005', 16150: '0005', 16184: '0010', 16186: '0006', 16188: '0004' }),
});
/** The franchise that last extended him, or null when it isn't on record here. */
export const lastExtendedBy = (id) => LAST_EXTENDED_BY.by[id] ?? null;
