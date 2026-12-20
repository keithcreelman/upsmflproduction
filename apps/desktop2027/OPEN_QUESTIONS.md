# Open questions (F0)

Each item names what I did in the meantime, so nothing is blocked. "Conflict" means two approved documents disagree.

| ID | Question | What F0 does | Needs |
|---|---|---|---|
| OQ-1 | **Conflict.** R02 names Home's first section "Needs You". NV1-T (applied 2026-12-19) renamed it "Alerts" and approved the wording used in the panel. | Uses "Alerts" everywhere. | Confirm the later ruling governs. |
| OQ-2 | **Conflict.** G2-04 says an SVG icon set replaces the glyphs Barlow lacks (→ ↗ ✓ ▲ ▼ ▾ ⌕), but DEC-1 (the icon set) is still pending. | Glyphs by default (the approved set). The drawn set exists in `components/icons.js` and is OFF. One line switches it. | Keith's ruling on DEC-1. |
| OQ-3 | **Conflict.** R02-1 says the spotlight is "always second" and an owner may pin a section "directly under the spotlight"; R02 §12.1 says the editorial lead rule can put UPS Center above it ("never lower than third"). | Follows §12.1 (the later, reconciled text): a pin sits directly below the spotlight wherever it is. | Confirm. |
| OQ-4 | Where do My Team News and the Market summary sit? R02 says compact items; the five sections are fixed. | Inside "My snapshot" (conservative; no sixth section). | Confirm placement. |
| OQ-5 | What does "retained local work" cover before sign-in exists (G2-07 needs a verified individual)? | Local only: preferences, Home layout, dismissed updates, viewing-as, scenario, the Report an issue draft and queue. A Settings list shows them and one button clears them. Nothing is restored for a verified individual, because there is no sign-in. | Auth review (G2-06, G2-07). |
| OQ-6 | The sanitized `franchises.json` is under `.../chatgpt_handoff_2026-12-20_sanitized/upload/`, not at the path in the task. | Used the real file (names and ids only; 12 franchises, 0001 to 0012). | None. |
| OQ-7 | `moneyCompact(1.5)` prints "$2" (rounding to whole thousands is approved, and "$0K" is banned). | Kept as approved; test updated. | Confirm no half-thousand display is needed. |
| OQ-8 | The phase list shows names and order only. Estimates were described as a judgment to be re-set after M0. | No estimates shown. | Keith: show estimates or not. |
| OQ-9 | Playwright and axe-core are not repository dependencies, so CI cannot run the browser regression. | Browser tests run through `scripts/test_all.mjs` with `UPS_PLAYWRIGHT_DIR`. The offline half runs in the safe suite. | Decide whether to add a pinned, reviewed browser-test job. |
| OQ-10 | Search has no approved scope for F0. | A dialog that searches page names only, opened with "/" or the Search button. | Scope per phase. |
| OQ-11 | Sign out, the Commissioner indicator and any signed-in state need the authentication review. | Sign out is shown disabled. The Commissioner button never renders (no verified commissioner session exists). | G2-06. |
| OQ-12 | `style-src 'self'` forbids inline styles and style attributes. Charts, SVG and some third-party widgets in later phases must use classes and CSSOM. | Enforced by a test now, so it cannot creep in. | Awareness for M4 (Statistics). |
| OQ-13 | Calendar, Rules & Help and UPS Center are header utilities with no designed F0 content. | Honest "Not built yet" pages that name the phase. | Phase order after M6. |
| OQ-14 | Manual passes still owed: VoiceOver and NVDA (FX-1), real Safari on a phone, real Safari zoom, physical-screen contrast spot check (G2-03). | Not done. WebKit emulation only; stated as such. | Keith or a device pass. |
