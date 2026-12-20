# UPS Desktop 2.0 foundation (F0): architecture

Plain static ES modules, no framework, no bundler: the same pattern as `apps/mobile2027`. The build copies an explicit file list, concatenates CSS, records a SHA-256 manifest and refuses a dirty tree unless `--dev`. Everything lives under `apps/desktop2027/`; nothing outside it is read at run time.

## Layout

```
tokens/        ups-tokens.json (v0.1.4, the one design-value file) + the reviewed reference CSS
fonts/         self-hosted Barlow and Barlow Condensed (woff2, OFL notice)
src/format/    the one formatting library (money, stamps, records, team codes, labels, rookie slots)
src/core/      tier, net_guard, store (localStorage), prefs, events, announcer, urgency, router, app_state
src/data/      SIMULATED fixtures only: franchises (names and ids), scenarios, alerts service, phase list
src/components/  header (+fold), marker, label, stamp, money, card, table, cell, identity, ribbon, panel (popover, menu,
               Alerts panel), dialog, toast, banner, controls, state, footer, icons (one module, one switch)
src/screens/   home, settings, my reports, phase list, build, component library, planned-area stubs
src/feedback/  Report an issue (pure report builder + dialog)
scripts/       build.mjs, serve.mjs, deploy_preview.mjs (refuses), test_all.mjs, audit_workflows.mjs, lib/
tests/         offline tests (node:test) and tests/browser/ (Playwright: axe, behavior, WebKit phone emulation)
```

## Data flow (source, transformation, store, serve, UI)

F0 has one source: simulated fixtures in `src/data/`. Franchise names and ids are the only league-derived fields (from the sanitized identity list). The alerts service deduplicates events by key, separates required actions (counted) from optional updates (not counted), runs every check, and says "No alerts" only when all ran. `core/app_state.js` holds the viewing-as franchise, scenario and dismissed updates and persists them with the preferences through `core/store.js` (localStorage only, one key prefix, in-memory fallback). Screens are `defineScreen()` records; the router renders them under a ribbon. The page is built from DOM nodes, never HTML strings, so data cannot become markup.

## Rules the code enforces (and the tests prove)

| Rule | Where |
|---|---|
| No hard-coded design values: every color, size, space, radius and width is a `--ups-*` token (CSS literals only 0, 100%, 1, ch counts) | `tests/no_hardcoded.check.mjs` |
| No hard-coded league values outside `src/data` and `src/format` (GC-1) | same |
| Generated token CSS equals the reviewed v0.1.4 CSS; three themes only | `tests/tokens.check.mjs` |
| Every text/background token pair meets 4.5:1 in dark, light and high contrast | `tests/contrast.check.mjs` |
| Unknown is never $0 (no `|| 0` on a possibly empty value; tables sort unknowns last and print Not available) | `tests/format_f0.check.mjs`, browser behavior test |
| Every screen carries a data tier; F0 allows only Simulated; a screen without one cannot be defined, so it cannot render | `core/tier.js`, `tests/logic.check.mjs`, browser test on every route |
| No network at all: empty cross-origin allowlist, the guard refuses every request, strict CSP (`connect-src 'none'`, no inline script or style); the build stamp arrives as `build-info.js`, never through a request | `core/net_guard.js`, `scripts/lib/dist_config.mjs`, browser "no network" test |
| One polite live region; each outcome announced once; a toast is never the only carrier (Messages list) | `core/announcer.js`, `components/toast`, browser announcements test |
| Focus returns to the opener after a dialog, popover or toast closes; focus never lost to the page body on re-render | `components/dialog`, `components/panel`, `app.js renderScreen` |

## Tiers

`core/tier.js` is the only owner: Simulated, Verified read-only, Authorized test transaction. F0 allows only Simulated (`F0_ALLOWED`). Raising it is a one-line, reviewed change that also needs a data route; nothing else in the code knows the tier names.

## Build and serve

`node apps/desktop2027/scripts/build.mjs [--dev]` writes `dist/` (git-ignored): `index.html`, `boot.js` (pre-paint theme), `app.css`, `js/**`, `fonts/woff2/*`, `build-info.js` and `build.json` (build ID, commit, UTC date, artifact digest, tests, tier), `MANIFEST.sha256`, `_headers`, `robots.txt`, `phases/` (M0 to M6 with state and release-note links), `build/` (stamp page) and `releases/` (one generated note per build). No identity manifest or artwork file ships. `scripts/serve.mjs` serves `dist/` on 127.0.0.1:8830 with the same headers as `_headers`. `deploy_preview.mjs` (F0, refuses everything, no upload code) is superseded by `deploy_private.mjs` (A2 path: dry run by default, 20 checks, the only code that can call `wrangler pages deploy`, and only with `--execute`, an environment flag and a confirmation file; see `DEPLOY_SAFETY.md` and `A2_RUNBOOK.md`). `verify_private_deploy.mjs` is the read-only post-deploy check; `build_placeholder.mjs` makes the content-free first deploy.

## Extending

A new area is a new `defineScreen()` in `src/screens/` and a router registration in `app.js`; its CSS file goes in `CSS_ORDER` (`scripts/lib/dist_config.mjs`). Artwork arrives (after the artwork review) as a script that sets `window.__UPS_IDENTITY__`, plus images under `identity/` and an allowlist change in `scripts/lib/dist_manifest.mjs`; the six identity slots need no component change. The icon set switches in one line (`ICON_SET` in `components/icons.js`).
