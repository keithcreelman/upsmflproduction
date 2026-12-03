// The MFL sign-in value a client forwards is handed back to MFL unchanged. MFL's values often end in "=" or "==", so a
// check that kept only the text after the last "=" sent MFL an empty value, and a signed-in owner or commissioner was
// refused. Found 2026-12-03 in the test league: the test account's value ends in "==".
//   node tests/mfl_session_value.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { mflSessionValue, adminAuthority } from "../worker/src/admin_authority.js";
import { checkWrite } from "../worker/src/write_door.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PADDED = "AbCdEfGhIjKlMnOpQrStUvWx==";
const ONE_PAD = "AbCdEfGhIjKlMnOpQrStUvW+/=";
const PLAIN = "AbCdEfGhIjKlMnOpQrStUvWx";
const LG = "74598";

// MFL's myleagues answer for a cookie: it knows these sessions and nothing else (an empty or altered value is a stranger).
function fakeMfl(sessions) {
  const seen = [];
  const fetchImpl = async (u, init) => {
    const raw = (/MFL_USER_ID=([^;]*)/.exec((init && init.headers && init.headers.Cookie) || "") || [])[1] || "";
    const value = decodeURIComponent(raw);
    seen.push(value);
    const fid = sessions[value];
    const league = fid ? [{ league_id: LG, franchise_id: fid }] : [];
    return { ok: true, status: 200, json: async () => ({ leagues: { league } }) };
  };
  return { fetchImpl, seen };
}
const season = async () => ({ ok: true, season: "2026" });

test("the value is kept whole: trailing '=' padding survives, and only a 'MFL_USER_ID=' name prefix is removed", () => {
  t.equal(mflSessionValue(PADDED), PADDED);
  t.equal(mflSessionValue(ONE_PAD), ONE_PAD);
  t.equal(mflSessionValue(PLAIN), PLAIN);
  t.equal(mflSessionValue("MFL_USER_ID=" + PADDED), PADDED);
  t.equal(mflSessionValue(""), "");
  t.equal(mflSessionValue("%E0%A4%A"), "%E0%A4%A", "a value with '%' is sent as it came, never thrown");
  t.equal(mflSessionValue("Ab+cd/ef=="), "Ab+cd/ef==", "a value already decoded is never decoded again");
  t.equal(mflSessionValue("%2B"), "%2B", "never decoded: a literal %2B stays %2B");
  t.equal(mflSessionValue("a%3Bb"), "a%3Bb", "a decoded ';' is never produced");
});

test("write gate: an owner whose value ends in '==' is recognized as their own team (owner route with a team)", async () => {
  for (const tok of [PADDED, ONE_PAD, PLAIN]) {
    const { fetchImpl, seen } = fakeMfl({ [tok]: "0003" });
    const url = new URL(`https://w.test/api/pick?L=${LG}&MFL_USER_ID=${encodeURIComponent(tok)}`);
    const request = new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ L: LG, franchise_id: "0003" }) });
    const r = await checkWrite({ request, url, env: { LEAGUE_ID: LG }, activeSeason: season, fetchImpl });
    t.equal(r.allow, true, `value ${JSON.stringify(tok)}: ${JSON.stringify(r.body)}`);
    t.equal(seen[0], tok, "MFL is asked about exactly the value the client sent");
  }
});

test("write gate: the value MFL is asked about is exactly the value the query carried (a literal %2B included)", async () => {
  const LIT = "Ab%2BcdEfGh==";
  const { fetchImpl, seen } = fakeMfl({ [LIT]: "0003" });
  const url = new URL(`https://w.test/api/pick?L=${LG}&MFL_USER_ID=${encodeURIComponent(LIT)}`);
  const request = new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ L: LG, franchise_id: "0003" }) });
  const r = await checkWrite({ request, url, env: { LEAGUE_ID: LG }, activeSeason: season, fetchImpl });
  t.equal(seen[0], LIT); t.equal(r.allow, true, JSON.stringify(r.body));
});

test("write gate: the fix grants nothing new: another team, an unknown value, and no value are still refused", async () => {
  const { fetchImpl } = fakeMfl({ [PADDED]: "0003" });
  const mk = (q, body) => { const url = new URL(`https://w.test/api/pick?L=${LG}${q}`); return { url, request: new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }; };
  let a = mk(`&MFL_USER_ID=${encodeURIComponent(PADDED)}`, { L: LG, franchise_id: "0005" });
  t.equal((await checkWrite({ ...a, env: { LEAGUE_ID: LG }, activeSeason: season, fetchImpl })).body.code, "not_your_team");
  a = mk(`&MFL_USER_ID=${encodeURIComponent("Zz" + PADDED)}`, { L: LG, franchise_id: "0003" });
  t.equal((await checkWrite({ ...a, env: { LEAGUE_ID: LG }, activeSeason: season, fetchImpl })).body.code, "forbidden");
  a = mk("", { L: LG, franchise_id: "0003" });
  t.equal((await checkWrite({ ...a, env: { LEAGUE_ID: LG }, activeSeason: season, fetchImpl })).body.code, "unauthenticated");
  a = mk(`&MFL_USER_ID=${encodeURIComponent(PADDED)}`, { L: LG, franchise_id: "0003" });
  const url = new URL(`https://w.test/api/draft-status?L=${LG}&MFL_USER_ID=${encodeURIComponent(PADDED)}`);
  const req = new Request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ L: LG }) });
  t.equal((await checkWrite({ request: req, url, env: { LEAGUE_ID: LG }, activeSeason: season, fetchImpl })).body.code, "forbidden", "an owner is still not the commissioner");
});

test("commissioner session: a commissioner whose value ends in '==' is recognized (admin authority)", async () => {
  const { fetchImpl, seen } = fakeMfl({ [PADDED]: "0008" });
  const env = { LEAGUE_ID: LG, COMMISH_FRANCHISE_IDS: "0008" };
  const url = new URL(`https://w.test/admin/x?MFL_USER_ID=${encodeURIComponent(PADDED)}`);
  const r = await adminAuthority({ request: new Request(url), url, env, activeSeason: season, fetchImpl });
  t.equal(r.ok, true, JSON.stringify(r)); t.equal(seen[0], PADDED);
  const { fetchImpl: f2 } = fakeMfl({ [PADDED]: "0003" });
  t.equal((await adminAuthority({ request: new Request(url), url, env, activeSeason: season, fetchImpl: f2 })).ok, false, "an owner's session is not the commissioner's");
});

test("index.js: no session value is cut at its last '=' anywhere in the worker", () => {
  const dir = path.join(ROOT, "worker/src");
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".js"))) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    t.equal(/\.split\("="\)\.pop\(\)/.test(src), false, `${f} still cuts a value at its last "="`);
  }
});

await run("mfl_session_value");
