// How Draft Night reaches the league's room server for a live draft. null: it doesn't, in every build. A practice run on one Mac puts its own copy of this file in
// front of the page; nothing in the app can fill it in, and no build script writes it.
//   { practice: true, league, read(path, signal) → { status, body } }
//     league   the players, in the shape of the replay's own data (live_rooms/replay.js)
//     read     one question, answered. There is no way to say what kind of request it is, and nowhere to put anything to send
// practice has to be true. A real draft needs a connection of its own, and the approvals that go with it.
export const SHOW_SERVER = null;
