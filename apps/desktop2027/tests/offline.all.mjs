// Every OFFLINE test of apps/desktop2027 (no browser, no server, no network). The repo safe runner reaches this through
// tests/desktop2027_f0.test.mjs. The browser tests (tests/browser/*.check.mjs) need Playwright and are run by scripts/test_all.mjs.
import './deploy_guard.check.mjs';
import './format.check.mjs';
import './format_f0.check.mjs';
import './tokens.check.mjs';
import './no_hardcoded.check.mjs';
import './contrast.check.mjs';
import './logic.check.mjs';
import './build.check.mjs';
import './deploy_private.check.mjs';
import './verify_private.check.mjs';
import './front_office.check.mjs';
import './players.check.mjs';
import './statistics.check.mjs';
import './market.check.mjs';
import './game_day.check.mjs';
import './rookie_draft.check.mjs';

import './auctions.check.mjs';

import './league.check.mjs';

import './utilities.check.mjs';

import './standings_candidate.check.mjs';

import './standings_snapshot.check.mjs';

import './rosters_snapshot.check.mjs';

import './player_scores_snapshot.check.mjs';
import './contracts_snapshot.check.mjs';
import './market_snapshot.check.mjs';
import './draft_snapshot.check.mjs';
import './home_snapshot.check.mjs';
import './postseason_seeds_injuries.check.mjs';
import './hosted_snapshot.check.mjs';
import './center_articles.check.mjs';
import './identity_family.check.mjs';

import './deploy_hosted_snapshot.check.mjs';

import './verify_hosted_snapshot.check.mjs';

import './standings_refresh.check.mjs';

import './standings_bundle.check.mjs';

import './standings_observation.check.mjs';

import './standings_redirect.check.mjs';

import './observed_league_service.check.mjs';

import './hosted_t2.check.mjs';
import './calendar_center.check.mjs';
