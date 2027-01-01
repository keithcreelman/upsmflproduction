// How the rooms reach the room server. null: they don't, in every build. The practice events that run on one Mac (tests/rehearsal/) put their own copy of this
// file in front of the page; nothing in the app can fill it in, and no build script writes it.
//   {practice: true, league, ask(method, path, body, signal) → {status, body}, pace?, sendMs?}
//     league   the players, in the shape of the replay's own data (replay.js): names, free agents, expired rookies, rookies
//     pace     how fast this event's clock runs against a real one. 1 when left out
// practice has to be true. A real auction needs a connection of its own, and the approvals that go with it.
export const ROOMS_SERVER = null;
