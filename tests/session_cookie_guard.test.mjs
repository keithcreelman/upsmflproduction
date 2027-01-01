// The files GitHub Pages publishes must never hold an MFL sign-in value. Every value below is made up.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { findSessionValues, scan, PUBLISHED } from "../scripts/check_no_session_cookie.mjs";

const FAKE = "ZZ11notARealValue22ZZ33yy%3D%3D";

test("flags a sign-in value in an address, a JSON field and an account label", () => {
  assert.equal(findSessionValues(`"page_url": "https://x/y?L=1&MFL_USER_ID=${FAKE}&T=d"`).length, 1);
  assert.equal(findSessionValues(`"mfl_user_id": "${FAKE}",`).length, 1);
  assert.equal(findSessionValues(`"submitted_by_label": "MFL ${FAKE} | Commish"`).length, 1);
});

test("ignores the name on its own, empty fields and obvious placeholders", () => {
  for (const ok of ['readCookie("MFL_USER_ID")', '"mfl_user_id": ""', "?MFL_USER_ID=abc123def456ghi789jkl012", "MFL_USER_ID=" + "' + encodeURIComponent(uid)"]) {
    assert.deepEqual(findSessionValues(ok), []);
  }
});

test("nothing Pages publishes holds one", () => {
  assert.deepEqual(scan(PUBLISHED), []);
});

test("the Pages deploy runs the check before building what it publishes", () => {
  const wf = fs.readFileSync(".github/workflows/pages-deploy.yml", "utf8");
  const guard = wf.indexOf("node scripts/check_no_session_cookie.mjs");
  assert.ok(guard > 0 && guard < wf.indexOf("Build artifact"));
});
