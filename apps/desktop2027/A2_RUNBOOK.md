# A2 runbook: first private deploy of the Desktop 2.0 test site (one page)

Status: **prepared, not run.** A2 is not granted. Nothing here has been executed: no Cloudflare resource exists, no API was called, nothing was uploaded.
Every step below is marked **Keith** (needs your Cloudflare account or your decision) or **Claude** (a command, run only after A2 is granted). Cloudflare labels can change; the proposal (`A2_PRIVATE_HOSTING_PROPOSAL.md`, section 7) is the source for what each setting must be.
Setup used by every Claude command (zsh): `cf() { CLOUDFLARE_API_TOKEN="$(security find-generic-password -a "$USER" -s ups-desktop2-test-cf-token -w)" "$@"; }` The deploy script never reads the token; wrangler does, from that one command's environment.

## Before A2 (Keith, about 25 minutes, Cloudflare dashboard on the Mac)
| # | Who | Step |
|---|---|---|
| K1 | Keith | Billing shows the plan you expect. Zero Trust exists or not, and says **Free**. Workers & Pages shows under 100 projects. Zero Trust > Access shows no application that collides. |
| K2 | Keith | If Zero Trust is new: create it with a neutral team name (it appears in the login address), choose **Free** (payment details are required, no charge). |
| K3 | Keith | Zero Trust > Settings > Authentication: add **One-time PIN**. |
| K4 | Keith | Create the reusable group "UPS Desktop 2.0 reviewers" with your own email only. |
| K5 | Keith | My Profile > API Tokens > create a token with **Cloudflare Pages: Edit** only, **30-day expiry**, no Access permission. Store it: `security add-generic-password -a "$USER" -s ups-desktop2-test-cf-token -w` (it prompts; never paste it in chat). Tell Claude only the **expiry date**. |

## After A2 is granted: first deploy, in this order
| # | Who | Step and command |
|---|---|---|
| C0 | Claude | Record the token expiry (no secret): `mkdir -p ~/.config/ups-desktop2-test && printf '{"expires_utc":"YYYY-MM-DDT00:00:00Z","permissions":["pages_edit"],"declared_utc":"%s"}\n' "$(date -u +%FT%TZ)" > ~/.config/ups-desktop2-test/token_declaration.json && chmod 600 ~/.config/ups-desktop2-test/token_declaration.json` |
| C1 | Claude | Preflight on the pushed, clean branch: `node apps/desktop2027/scripts/test_all.mjs` (must be all green; it records the result for this commit), then `node apps/desktop2027/scripts/build_placeholder.mjs && node apps/desktop2027/scripts/build.mjs`, then both dry runs: `node apps/desktop2027/scripts/deploy_private.mjs --placeholder` and `node apps/desktop2027/scripts/deploy_private.mjs`. Every line must read PASS except `confirmation` and `env_flag` (PENDING). |
| C2 | Claude | Create the empty project: `cf npx wrangler pages project create ups-desktop2-test --production-branch main` |
| K6 | Keith | Pages project > Settings > **Enable Access policy** (Zero Trust creates two applications). Edit the generated policy so **both** `ups-desktop2-test.pages.dev` and `*.ups-desktop2-test.pages.dev` are protected; Allow = group "UPS Desktop 2.0 reviewers"; session 7 days; One-time PIN only; no Bypass. Tell Claude "Access is on". |
| C3 | Claude | Logged-out check of the still-empty project: `node apps/desktop2027/scripts/verify_private_deploy.mjs https://ups-desktop2-test.pages.dev` must show PASS (redirect to Access). Same checks by hand: `node apps/desktop2027/scripts/verify_private_deploy.mjs https://ups-desktop2-test.pages.dev --print-curl`. |
| K7 | Keith | Say "go, placeholder" in chat. |
| C4 | Claude | Only after K7: `printf 'Confirmed by the commissioner: build %s on %s\n' "<placeholder build ID from the dry run>" "$(date -u +%F)" > apps/desktop2027/.deploy_confirmed`, then `UPS_DESKTOP2_DEPLOY_APPROVED=1 cf node apps/desktop2027/scripts/deploy_private.mjs --placeholder --execute` |
| C5 | Claude | Verify logged out on **both** addresses (the hash address is printed by the deploy): `node apps/desktop2027/scripts/verify_private_deploy.mjs https://ups-desktop2-test.pages.dev --hash-address https://<hash>.ups-desktop2-test.pages.dev` must end `RESULT: pass`. Any FAIL: stop, tell Keith, do not continue. |
| K8 | Keith | Say "go, M0" in chat (this is the one manual approval the standing authorization needs before it can start). |
| C6 | Claude | Only after K8: write a new `.deploy_confirmed` for the M0 build ID, then `UPS_DESKTOP2_DEPLOY_APPROVED=1 cf node apps/desktop2027/scripts/deploy_private.mjs --execute`, then repeat C5. |
| K9 | Keith | **iPhone first sign-in** (below). Reply "I'm in, build ID shown." |
| C7 | Claude | Give Keith the link and what to tap; write the private log entry is automatic. Optional signed-in header check: Keith saves the `CF_Authorization` cookie value to a mode-600 file, then `node apps/desktop2027/scripts/verify_private_deploy.mjs <address> --cookie-file <file> --require-signed-in` (confirms `/build.json` equals the local build and `Cache-Control: no-store`). |
| K10 | Keith | Only if you want routine drops: say the standing-authorization sentence from proposal section 5 (30 days, at most 6 drops per UTC day). Claude then writes `~/Code/MFL/ups3_research_private/gate1c/ds/a2_standing_authorization.json` with `granted_utc`, `expires_utc` (30 days) and `"first_m0_approved": true`. |

## iPhone first-sign-in check (Keith)
1. Open `https://ups-desktop2-test.pages.dev` in Safari. **Expect:** a Cloudflare sign-in page asking for your email, not the site.
2. Enter your email, tap Send code, type the 6-digit code from your email. **Expect:** the test site opens with a blue "Simulated data" ribbon.
3. Scroll to the footer. **Expect:** "Build f0-..." with today's date. Tap it: the Build stamp page shows the same ID. Tap "Phase list": M0 and M1 say "In this build", M2 to M6 say "Not built yet".
4. Close Safari, open the address again. **Expect:** no new code request (the session lasts 7 days).
5. In a private tab, open the hash address from the deploy output. **Expect:** the sign-in page, never the site.

## Revoke, roll back, take offline
| Need | Who | How |
|---|---|---|
| Roll back to an earlier build | Claude | `UPS_DESKTOP2_DEPLOY_APPROVED=1 cf node apps/desktop2027/scripts/deploy_private.mjs --rollback <commit40> --execute` (restores a stored build that was logged as deployed; not counted in the daily limit). Or Keith: Pages > Deployments > "Rollback to this deployment". |
| Stop all deploys at once | Keith | Delete the API token (My Profile > API Tokens). Also: say "revoke A2 standing authorization" and Claude deletes `a2_standing_authorization.json`. |
| Lock the site | Keith | Zero Trust > Access: remove your email from the group (nobody can sign in), or delete the Pages project. |
| End a lost phone's session | Keith | Zero Trust > Access > Users: revoke the session; remove the email from the group if needed. |
