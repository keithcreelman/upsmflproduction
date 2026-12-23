// Front Office → a player's Actions: which controls each viewer is shown, and what every confirmation says.
//   node tests/front_office_actions_viewer.test.mjs
//
// Runs the REAL site/rosters/v2/front_office.js (tests/fixtures/front_office_v2_harness.mjs) with no network. The page only
// decides what to show; the worker decides what is allowed (tests for that live with worker/src/write_door.js).
import { loadFrontOfficeV2 } from "./fixtures/front_office_v2_harness.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const TEAMS = { "0001": "Team One", "0002": "Team <Two>" };
const player = (fid, over) => Object.assign({
  id: "100", fid, franchise: TEAMS[fid], name: "Pat Example", position: "RB", positionGroup: "RB", nflTeam: "NYJ",
  salary: 10000, years: 2, aav: 10000, type: "Veteran", special: "CL 2|TCV 20K|AAV 10K|Y1-10K, Y2-10K|GTD: 10K",
  isTaxi: false, isIr: false, taxiEligible: false, taxiPermanentPromotion: false, extensionPreviews: [], acquisitionText: "",
}, over || {});

/** cookie: the page's cookies. global: MFL's own franchise_id on the page. me: what loadMe() leaves in STATE.me. */
function page({ cookie = "", global, me = null, query = "" } = {}) {
  const asked = [];
  const { hooks, window } = loadFrontOfficeV2(
    Object.assign({ location: { href: "https://www48.myfantasyleague.com/2026/home/74598" + query, pathname: "/2026/home/74598", origin: "https://www48.myfantasyleague.com" },
      confirm: (m) => { asked.push(m); return false; } }, global === undefined ? {} : { franchise_id: global }),
    { hooks: ["actionsViewer", "slideoverTitleHtml", "otherTeamNotice", "renderActionsTab", "submitRosterMove", "submitRookieOption"], raw: "setCookie: (c) => { document.cookie = c; }" });
  hooks.setCookie(cookie);
  hooks.STATE.me = me;
  return { ...hooks, window, asked };
}
const SIGNED_IN = "MFL_USER_ID=abc";
const WRITE_ACTIONS = /data-action="(?!trade")/;

test("signed out: one sentence, no controls, whatever team the page guesses", () => {
  for (const me of [null, { franchise_id: "0001" }, { isAdmin: true }]) {
    const p = page({ cookie: "MFLPlayerPopup_2026_74598_0001=1", me });
    const html = p.renderActionsTab(player("0001"));
    t.match(html, /Sign in to MFL to manage your roster\./);
    t.ok(!/<button/.test(html), html);
    t.ok(!/commish override/.test(p.slideoverTitleHtml(player("0002"))), "a signed-out visitor is not badged as the commissioner");
  }
});

test("own team: the same controls as before, and no extra words in the confirmation", async () => {
  const p = page({ cookie: SIGNED_IN, global: "0001", me: { franchise_id: "0001", isAdmin: false } });
  const html = p.renderActionsTab(player("0001"));
  t.match(html, /data-action="drop"/); t.match(html, /data-action="deactivate-ir"/); t.match(html, /data-action="trade"/);
  await p.submitRosterMove("drop_player", player("0001"));
  t.equal(p.asked.length, 1);
  t.match(p.asked[0], /^Confirm drop for Pat Example\?/);
});

test("another owner's player: names the team, keeps only the trade hand-off", () => {
  const p = page({ cookie: SIGNED_IN, global: "0001", me: { franchise_id: "0001", isAdmin: false } });
  const html = p.renderActionsTab(player("0002"));
  t.match(html, /Only Team &lt;Two&gt; can change this player's contract or roster spot\./);
  t.ok(!WRITE_ACTIONS.test(html), html);
  t.match(html, /data-action="trade"/);
});

test("commissioner on another team's player: controls stay; every confirmation opens with whose player it is", async () => {
  const p = page({ cookie: SIGNED_IN, global: "0000", me: { franchise_id: "0000", isAdmin: true } });
  t.match(p.slideoverTitleHtml(player("0002")), /commish override/);
  t.match(p.renderActionsTab(player("0002")), /data-action="drop"/);
  for (const action of ["drop_player", "deactivate_ir", "activate_ir", "promote_taxi", "demote_taxi"]) await p.submitRosterMove(action, player("0002"));
  t.equal(p.asked.length, 5);
  for (const m of p.asked) t.match(m, /^NOT YOUR PLAYER\. You are signed in as the commissioner\.\nPat Example is on Team <Two>, and this changes Team <Two>'s roster\.\n\nConfirm /);
});

test("the commissioner sign-in (0000) keeps every control even when the worker's anonymous answer says isAdmin:false", async () => {
  const p = page({ cookie: SIGNED_IN, global: "0000", me: { franchise_id: "0000", isAdmin: false, commishFranchiseId: "" } });
  t.equal(p.actionsViewer(player("0002")), "commish");
  t.match(p.renderActionsTab(player("0002")), /data-action="drop"/);
  await p.submitRosterMove("drop_player", player("0002"));
  t.match(p.asked[0], /^NOT YOUR PLAYER\./);
});

test("commissioner viewing as a team, on that team's own player: an ordinary confirmation", async () => {
  const p = page({ cookie: SIGNED_IN, query: "?franchise_id=0001&admin=1", me: { franchise_id: "0001", isAdmin: true } });
  t.match(p.renderActionsTab(player("0001")), /data-action="drop"/);
  await p.submitRosterMove("drop_player", player("0001"));
  t.match(p.asked[0], /^Confirm drop/);
});

test("signed in, team unknown: nobody is locked out, and the confirmation names the team", async () => {
  // no team at all: loadMe falls back to the worker's isAdmin flag, which is true for everyone, so it must not read as commissioner
  const none = page({ cookie: SIGNED_IN, me: { isAdmin: true } });
  t.equal(none.actionsViewer(player("0002")), "unknown");
  // a team taken only from the popup cookie can be the team last looked at, not the viewer's own
  const guess = page({ cookie: SIGNED_IN + "; MFLPlayerPopup_2026_74598_0001=1", me: { franchise_id: "0001", isAdmin: false } });
  t.equal(guess.actionsViewer(player("0002")), "unknown");
  for (const p of [none, guess]) {
    t.match(p.renderActionsTab(player("0002")), /data-action="drop"/);
    await p.submitRosterMove("drop_player", player("0002"));
    t.match(p.asked[0], /^Pat Example is on Team <Two>\.\n\nConfirm drop/);
  }
});

test("a dry run keeps its controls signed out (it changes nothing)", () => {
  t.match(page({ query: "?dry_run=1" }).renderActionsTab(player("0002")), /data-action="drop"/);
});

test("no confirmation in the Actions panel skips the notice", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../site/rosters/v2/front_office.js", import.meta.url), "utf8");
  const bare = src.split("\n").filter((l) => /window\.confirm\(/.test(l) && !/otherTeamNotice\(p\)/.test(l)).map((l) => l.trim());
  // the owner's own MYM (own team only), and the Tagging tab's confirm
  t.equal(bare.length, 2, bare.join("\n"));
  t.ok(bare.some((l) => /Mid-Year Multi/.test(l)) && bare.some((l) => /confirmText/.test(l)), bare.join("\n"));
});

await run("front office actions by viewer");
