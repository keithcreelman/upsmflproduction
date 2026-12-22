# Deployment safety audit: Desktop 2.0 foundation (F0)

Audited 2026-12-20 for branch `claude/desktop2-foundation-f0` (cut from `6180ab9d`, the live 2.0 commit), a draft PR from it into `main`, and any change under `apps/desktop2027/**`.
Everything here was read from files and local git. Nothing was fetched or run against GitHub or Cloudflare.

## Verdict: SAFE (for what the repository can show), with two things only GitHub or Cloudflare can confirm

| Question | Answer | Evidence |
|---|---|---|
| Does a **push of the branch** start any workflow? | **No.** All 8 workflows with a `push` trigger are limited to `branches: [main]`. | Re-derived for every workflow by `tests/deploy_guard.check.mjs` ("a push of this branch starts nothing"). Deploy triggers: `.github/workflows/deploy-worker.yml:29-35` (`push`, `branches: [main]`, paths `worker/**`, `docs/league_context_v1.md`, `site/shared/contract_windows.js`); `.github/workflows/pages-deploy.yml:21-28` (`push`, `branches: [main]`, paths `site/**` and the two header/footer files). |
| Does a **draft PR** from it start anything that deploys or writes? | **No.** Four workflows start (list below); none has a deploy or write step, and none that reads a secret can run for this branch. | `node apps/desktop2027/scripts/audit_workflows.mjs` (and `--ref origin/main`). |
| Does a **change under `apps/desktop2027/**`** match any path filter? | **No.** No workflow names `apps/desktop2027`, and no `apps/**` or `**` pattern exists in a deploy workflow. The only `apps/` filters are `apps/mobile2027/**` (`beta-shared-check.yml:20`, absent on current main) and `apps/mfl_site/**` (`purge-jsdelivr.yml:31`, a `push` to `main` that only purges a CDN cache). | Test "no workflow path filter names apps/desktop2027...". |
| Is `apps/` a **bundle input for the worker**? | **No.** `worker/wrangler.toml:2` `main = "src/index.js"`. The worker imports exactly three files from outside `worker/src`: `docs/league_context_v1.md` (`worker/src/anthropic_explain.js:11`, `worker/src/rule_draft_agent.js:20`) and `site/shared/contract_windows.js` (`worker/src/acquisition_index.js:10`). The static assets folder is `./fpa_store` (`worker/wrangler.toml:289-291`); the text rule is `**/league_context_v1.md` (`:321-323`). `scripts/check_worker_bundle_paths.mjs` already proves bundle membership on every PR. | Test "the worker bundle cannot read apps/desktop2027". |
| Does this folder import anything that could pull in another deployed file? | **No.** `src/` imports only inside `apps/desktop2027/`. | Test "imports nothing from outside its own folder". |

**Verdict: SAFE.** A push, a draft PR, or edits under `apps/desktop2027/**` cannot trigger a deploy to the worker, GitHub Pages or the site, and cannot start any workflow that writes to D1, MFL, Discord or the repository.

## The four workflows a pull request from this branch does start (all offline checks)

| Workflow | Why it starts | What it does | Why it is safe here |
|---|---|---|---|
| `safe-tests.yml:33-34` | `pull_request`, no filter | Runs `node scripts/safe_tests/run.mjs` inside a loopback-only network namespace | References no secret; read-only token; no deploy. It discovers only `tests/*.test.mjs` and `pipelines/**/test_*.py` (`tests/safe_suite.json`), so files under `apps/desktop2027/` are not run unless a file under `tests/` is added (see "Registration" below). |
| `check-worker-bundle-paths.yml:14-15` | `pull_request`, no filter | `npx wrangler deploy --dry-run --outdir ... --metafile ...` (line 33), then reads the metafile | `--dry-run` is a local build: no credential is given and nothing is uploaded (header comment, lines 7-12). |
| `lint-rule-integration-pr.yml:21-24, 20` | `pull_request` into `main` | Counts unchecked boxes in the PR body | The job runs only if the title starts with `Rule Integration:` (line 20); it does not check out code. |
| `ups-center-post-build-trigger.yml` on current `origin/main` (`:17-18`), or `ups-center-post-build-check.yml:23-25` (`pull_request_target`) in the audited tree | `pull_request` / `pull_request_target`, no filter | The trigger is an `echo`; the check uses secrets | Every job is gated to `wire/auto/` branches (`ups-center-post-build-trigger.yml:28`; `ups-center-post-build-check.yml:49-52` in the audited tree). This branch is not one. Do not name a branch `wire/auto/...`. |

For a pull request GitHub runs the merge result (and takes `pull_request_target` from the base branch), so `origin/main` is audited too. The local ref was at `853683cc` (2026-12-20 13:24Z) and differs from `6180ab9d` in six workflow files (the UPS Center check was split in two, `pages-deploy.yml` gained a sign-in-value scan, `beta-shared-check.yml` was removed, two nflverse follow-ups were added). `deploy-worker.yml`, `safe-tests.yml`, `check-worker-bundle-paths.yml` and `worker/wrangler.toml` are byte-identical on both. The guard test runs on both trees.

## Workflows that write but cannot start for this branch

77 of the 90 workflows have no `push` or `pull_request` trigger at all. Of those, `schedule`, `workflow_run` and `repository_dispatch` events always read the workflow file from the default branch, so a branch cannot add or change what they do. `workflow_dispatch` (77 workflows) runs only when a person starts it and picks a branch. A dispatch **from this branch** would run the same file `main` has, but on this branch's checkout, with the repository secrets. **Do not start any workflow with `--ref claude/desktop2-foundation-f0`.** (Nothing in this folder changes what they do.)

Workflows with a deploy or write step (`audit_workflows.mjs` lists them): `deploy-worker.yml`, `pages-deploy.yml`, the D1 `--remote` jobs, the `git push` data refreshers. None can start for this branch (`starts_here=false` for each).

## What the repository cannot show (not verified, and not required to be)

1. **Cloudflare dashboard.** If a Cloudflare Pages or Workers Builds project were connected to this GitHub repository through the dashboard's Git integration, it would build on every branch regardless of the workflows. Nothing in the repository says one is: the worker deploys from `deploy-worker.yml`, and Mobile 2.0 publishes by a direct-upload script (`apps/mobile2027/scripts/deploy_preview.mjs`). Keith can confirm in Cloudflare (Workers & Pages, Settings, Builds) that no project is connected to `upsmflproduction`.
2. **GitHub settings.** Pages source (should be "GitHub Actions"), and any ruleset. These do not add deploys; they could only remove protection.

## Smallest guard, if the integrator wants one more layer

None is required. If an extra layer is wanted, the smallest is a `paths-ignore: ["apps/desktop2027/**"]` on `pull_request` of `check-worker-bundle-paths.yml` (saves one CI job; changes a workflow file, so it is the integrator's call, not made here). Not recommended: it would also remove the check from PRs that edit the worker alongside this folder.

## Registration with the safe test runner (one minimal entry, optional)

`scripts/safe_tests/run.mjs` discovers `tests/*.test.mjs` only, and its self-test fails if a file a stock `node --test` would collect is not classified in `tests/safe_suite.json`. So this folder's test files are named `*.check.mjs` (not collected by stock `node --test`) and are reached only through the registration file below. To run this folder's offline unit tests (format library, deploy guard, build/token generation: no browser, no server, no network) in CI and in `node scripts/safe_tests/run.mjs`, one file is added: `tests/desktop2027_f0.test.mjs`. It imports the offline tests and nothing else. It touches no workflow and no manifest. Browser tests (axe, keyboard, widths, network log) need Playwright and a local server; they run only through `apps/desktop2027/scripts/test_all.mjs`.

## How to re-run this audit

```
node apps/desktop2027/scripts/audit_workflows.mjs              # working tree
node apps/desktop2027/scripts/audit_workflows.mjs --ref origin/main
node --test apps/desktop2027/tests/deploy_guard.check.mjs
```

The guard test also proves it can fail: a synthetic workflow with a path-less `push` and `wrangler deploy` is flagged, and it fails if any new workflow starts for this branch without being added to its reviewed list.

## The A2 deploy path: `scripts/deploy_private.mjs` (prepared 2026-12-20; never run, no Cloudflare call made)

`deploy_preview.mjs` (F0) is still a script that refuses everything and contains no upload code. `deploy_private.mjs` is the reviewed path A2 would use. It is dry run by default, and it is the **only** file that can invoke `wrangler pages deploy`, only inside `execute()`, only with `--execute`, only when the runner is passed in by the direct-run block at the bottom of the file. Importing it runs nothing. The tests never pass a real runner.

**Fixed:** project `ups-desktop2-test`, branch `main` (the project's production branch, whose address sits behind Access). **Argument refusals:** every wrangler flag, a positional folder, `--project-name`, `--branch`, `--config`, repeats, a short or malformed `--rollback` commit, and `--placeholder` with `--rollback`.

**Checks (all run in a dry run too; each re-derives its answer, nothing is trusted from the manifest):**

| Check | Refuses when |
|---|---|
| folder, allowlist | the folder is missing; any file is not on the exact allowlist (images, maps, `.env`, `_worker.js`, `functions/`, a second site, links or devices); a required file is missing |
| stamp, tier, stamp_flags | `build.json` has other keys, is dirty or a dev build, is the wrong kind, its ID does not match its commit and digest, tier is not Simulated, network is not `none`, artwork is not `none` |
| hashes | any file hash differs from `MANIFEST.sha256`, a file is unlisted or absent, the digest recomputed from the files differs from `build.json` |
| commit, tree_clean, pushed | the build's commit is not HEAD (rollback: not the requested commit); the working tree has any change or untracked file; the commit is not on a pushed `origin/claude/desktop2*` branch (local remote refs; no fetch) |
| source_equal | any JS, `boot.js`, `index.html`, font, `app.css` (re-assembled), `_headers` or `robots.txt` differs from what the named commit builds, even when the manifest was re-written to match |
| tests | no regression record for this exact commit, a failure, or the browser suite did not run |
| csp, headers | CSP is not `connect-src 'none'` with `default-src 'self'` and `frame-ancestors 'none'`, or has a wildcard, `unsafe-*` or an outside origin; `_headers` is not the generated set (noindex, no-referrer, nosniff, frame deny, no-store with the detach-then-set pattern); `robots.txt` is not Disallow |
| network_allowlist | `NETWORK_ALLOWLIST` in the built guard is not exactly empty |
| scan_secrets | any of 10 secret patterns (private key, GitHub, `sk-`, AWS, Slack, bearer, JWT, key or password assignment, Cloudflare or MFL credential lines, session cookie values) in any built text file |
| scan_network | `fetch(`, `new XMLHttpRequest`, `new WebSocket`, `new EventSource`, `sendBeacon(`, workers or service workers, dynamic `import(`, a protocol-relative address, or any `http(s)://` address other than the W3C SVG namespace in JS; an outside `src`, `href`, `url()` or `@import` in HTML and CSS |
| token | no token declaration; expired; under 24 hours left; not exactly one permission `pages_edit` (the token itself is never read) |
| daily_limit | 6 or more `attempt` lines for today (UTC) in the private log; the log exists but cannot be read. Rollbacks do not count |
| rollback_known | (`--rollback`) the stored build is not a logged drop with the same commit and digest |
| confirmation | (needed unless a valid standing authorization is in force after a first full deploy) `.deploy_confirmed` does not name this build ID and today's UTC date. A placeholder always needs it. Pending in a dry run; refused with `--execute` |
| env_flag | (`--execute`) `UPS_DESKTOP2_DEPLOY_APPROVED` is not exactly `1`. Pending in a dry run |

**Writes (only after the upload command, and only with `--execute`):** an `attempt` line first (so a failed upload still counts), then a `deployed` line; a copy of the built folder (last 10 kept) and the release note into the private folder, never into this repository. A dry run writes nothing.

**It still cannot start from a push or PR.** No workflow names `deploy_private`, `verify_private_deploy`, the project `ups-desktop2-test` or this folder (test "the script text ... cannot start from a push or PR", plus the unchanged `deploy_guard.check.mjs`). It runs only when someone runs it in a terminal.

**Post-deploy checker `verify_private_deploy.mjs`:** read-only, GET only, follows no redirect, sends no cookie unless one is supplied through the environment or a file, accepts only `ups-desktop2-test.pages.dev` addresses (and loopback for its own tests). Logged out, `/` and `/build.json` on the main and hash addresses must redirect to Access; a 200 is reported as "the site is public".

**What this audit still cannot show:** how Cloudflare joins or detaches `Cache-Control`; that the Access policy covers the hash address; wrangler's exact flags on the installed version; the iPhone sign-in. Each is checked by the first dry run with wrangler installed or by `verify_private_deploy.mjs` after the first deploy, and each is listed in `A2_RUNBOOK.md`.

Re-run: `node --test apps/desktop2027/tests/deploy_private.check.mjs apps/desktop2027/tests/verify_private.check.mjs apps/desktop2027/tests/deploy_guard.check.mjs`.
