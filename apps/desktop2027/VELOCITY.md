# Velocity (F0)

Wall time is from commit times (UTC); tool-call counts are from this session's transcript, so they include reads, retries and failed calls. Both are approximate. The clock started at 13:34:11Z. Work ran as one agent, with no parallel agents.

| Step | Item | Window (UTC) | Wall time | Tool calls |
|---|---|---|---|---|
| 1 | DEPLOY_SAFETY.md and `deploy_guard.check.mjs` (90 workflows parsed, 15 tests) | 13:34:11 to 13:39:43 | 5m 32s | 60 |
| 3.1 | Tokens generator, fonts, format library with tests (71 + 6), component CSS adapted from the Gate 1C design system, core modules (tier, net guard, store, prefs, events, announcer) | 13:39:43 to 13:49:41 | 9m 58s | 36 |
| 3.2 to 3.7 | Component JS (header and fold, markers, labels, money, cards, tables, cells, identity, ribbon, panels, dialog, toast, controls, icons), simulated data and alerts service, shell and Home, Settings and other screens, Report an issue, build and serve scripts | 13:49:41 to 13:56:30 | 6m 49s | 27 |
| 3.7, 3.8 | Deploy script and example config; offline tests (tokens, hard-coded values, contrast, logic, build and deploy guards) | 13:56:30 to 13:59:06 | 2m 36s | 13 |
| 3.8 | axe on every page and state in three themes (75 runs) and the fixes it found (landmarks, names, marker contrast) | 13:59:06 to 14:06:26 | 7m 20s | 11 |
| 3.8 | Behavior regression: keyboard, focus, announcements, widths, network, preferences, Home, identity, Report an issue; fixes for a focus loss on re-render, a popover that closed itself, a dialog Escape race | 14:06:26 to 14:14:16 | 7m 50s | 16 |
| 3.9 | WebKit phone emulation at 375 and 320, `test_all.mjs`, safe-runner registration, `format.check.mjs` converted to `node:test` | 14:14:16 to 14:15:32 | 1m 16s | 14 |
| 2 | ARCHITECTURE.md, OPEN_QUESTIONS.md, ACCEPTANCE_F0.md, VELOCITY.md, full regression and safe-runner run | 14:15:32 to about 14:25 | about 10m | about 25 |

Total: about 51 minutes and about 200 tool calls for the whole of F0 (Steps 1 to 3 plus docs), against the plan's M0 estimate of 4 to 6 days. The estimate included private hosting, which F0 does not do, and review cycles, which a single agent does not have. Treat this as a floor for foundation code, not a forecast for later phases: the heavy cost is not typing, it is the tests the first real screen will need.

Where the time went: roughly a third on diagnosing three behavior bugs that only a browser test found (focus lost when a screen re-rendered on a preference change, an open Alerts panel closing itself when the header rebuilt, and Escape racing the dialog's first focus). Those are the cases the regression exists to catch.

## A2 deploy-path preparation (2026-12-20, after F0)

Preparation only: nothing deployed, no Cloudflare resource or API touched, nothing pushed. One agent, no parallel agents. Wall time is approximate (the session clock was not logged; it ended with the commit), tool calls are from this session's transcript.

| Item | Wall time | Tool calls |
|---|---|---|
| `deploy_private.mjs` (20 checks, execute path with an injected runner, rollback, placeholder), `verify_private_deploy.mjs`, `build_placeholder.mjs`, shared libs (manifest and allowlist, private log, release notes, finalize, core files, app.css) | about 20 min | about 25 |
| `_headers` per the proposal, `connect-src 'none'` migration (build stamp as a script, no identity fetch, guard refuses all), `build-info.js`, footers, `/phases/` and `/releases/`, per-build release note | about 10 min | about 15 |
| Tests: 40 new offline tests (every refusal with fake inputs and a mock runner; local fake server for the checker), build tests, a recursive walk fix in the owner-name scan | about 12 min | about 20 |
| Runbook, DEPLOY_SAFETY, ACCEPTANCE, OPEN_QUESTIONS, this file, full regression | about 8 min | about 10 |

Total about 50 minutes and about 70 tool calls. Regression after: offline 168 (was 128), axe 75, behavior 12, phone 6; total 262 passed, 0 failed (was 222). The time that mattered was not typing but finding that the proposal's `connect-src 'none'` forbids the two same-origin fetches the page made (`build.json`, the identity manifest), which changed three files and two browser tests.

