// SIMULATED FIXTURE: franchise names and IDs only, from the identity handoff list (2026-12-20). No owner names, colors, mascots or artwork.
// This is the F0 stand-in for the league's franchise list. Real data arrives in a later tier (T1) through a reviewed route.
export const SIMULATED = true;
export const SIM_FRANCHISES = Object.freeze([
  Object.freeze({ id: "0001", name: "L.A. Looks" }),
  Object.freeze({ id: "0002", name: "CBP" }),
  Object.freeze({ id: "0003", name: "Gride" }),
  Object.freeze({ id: "0004", name: "Pure Greatness" }),
  Object.freeze({ id: "0005", name: "HammerTime" }),
  Object.freeze({ id: "0006", name: "The Long Haulers" }),
  Object.freeze({ id: "0007", name: "Sex Manther" }),
  Object.freeze({ id: "0008", name: "Real Deal Creel" }),
  Object.freeze({ id: "0009", name: "C-Town Chivalry" }),
  Object.freeze({ id: "0010", name: "Blake Bombers" }),
  Object.freeze({ id: "0011", name: "Cleon Ca$h" }),
  Object.freeze({ id: "0012", name: "Hawks" }),
]);
export const franchiseById = (id) => SIM_FRANCHISES.find((f) => f.id === id) || null;
export const DEFAULT_VIEWING_AS = SIM_FRANCHISES[0].id;
