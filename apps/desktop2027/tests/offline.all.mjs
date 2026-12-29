// Every OFFLINE test of apps/desktop2027 (no browser, no server, no network). The repo safe runner reaches this through
// tests/desktop2027_f0.test.mjs. The browser tests (tests/browser/*.check.mjs) need Playwright and are run by scripts/test_all.mjs.
import './all_listed.check.mjs';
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
import './player_stats.check.mjs';
import './matchups.check.mjs';
import './roster_presets.check.mjs';
import './efficiency.check.mjs';
import './market_finds.check.mjs';
import './usable_week.check.mjs';
import './statistics_fingerprint.check.mjs';
import './planner.check.mjs';
import './planner_golden.check.mjs';
import './planner_combos.check.mjs';
import './planner_properties.check.mjs';
import './planner_stale.check.mjs';
import './planner_conflicts.check.mjs';
import './planner_surfaces.check.mjs';
import './planner_trade_cap.check.mjs';
import './planner_review.check.mjs';
import './planner_scenarios.check.mjs';
import './planner_live_parity.check.mjs';
import './plans.check.mjs';
import './plans_private.check.mjs';
import './statistics.check.mjs';
import './market.check.mjs';
import './game_day.check.mjs';
import './rookie_draft.check.mjs';

import './auctions.check.mjs';

import './league.check.mjs';

import './utilities.check.mjs';
import './rules_help.check.mjs';
import './style_names.check.mjs';
import './viewer.check.mjs';

import './standings_candidate.check.mjs';

import './standings_snapshot.check.mjs';

import './rosters_snapshot.check.mjs';

import './player_scores_snapshot.check.mjs';
import './contract_history.check.mjs';
import './salary_sources.check.mjs';
import './contract_identity.check.mjs';
import './contract_history_apart.check.mjs';
import './contracts_snapshot.check.mjs';
import './contract_canon.check.mjs';
import './market_snapshot.check.mjs';
import './everyone_snapshot.check.mjs';
import './projections.check.mjs';
import './lineup_rules.check.mjs';
import './lineup_notice.check.mjs';
import './hindsight_history.check.mjs';
import './draft_snapshot.check.mjs';
import './ownership_register.check.mjs';
import './home_snapshot.check.mjs';
import './alerts_league.check.mjs';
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
import './transactions_snapshot.check.mjs';
import './front_office_real.check.mjs';
import './player_profile.check.mjs';
import './live_connect.check.mjs';
import './live_phone_copy.check.mjs';
import './sign_in_server.check.mjs';
import './live_relay.check.mjs';
import './saved_door.check.mjs';
import './account.check.mjs';
import './live_services.check.mjs';
import './live_overlay.check.mjs';
import './trade_offers.check.mjs';
import './trade_sample.check.mjs';
import './trade_core.check.mjs';
import './roster_limit.check.mjs';
import './market_actions.check.mjs';
import './trade_views.check.mjs';
import './trade_ledger.check.mjs';
import './bid_outcomes.check.mjs';
import './bid_plan.check.mjs';
import './block_plan.check.mjs';
import './market_results.check.mjs';
import './player_reads.check.mjs';
import './owner_answers.check.mjs';
import './season_model.check.mjs';
import './finished_weeks.check.mjs';
import './data_labels.check.mjs';
import './live_refresh.check.mjs';
import './regular_season.check.mjs';
import './live_points.check.mjs';
import './game_day_week.check.mjs';
import './that_week.check.mjs';
import './today.check.mjs';
import './site_search.check.mjs';
import './tag_prices.check.mjs';
import './tag_limits.check.mjs';
import './business_rules.check.mjs';
import './offseason_tools.check.mjs';
import './playoffs_history.check.mjs';
import './live_rooms_engine.check.mjs';
import './live_rooms_actions.check.mjs';
import './live_rooms_server.check.mjs';
import './auction_room.check.mjs';
import './auction_clocks.check.mjs';
import './nomination_days.check.mjs';
import './auction_past.check.mjs';
import './playoffs_model.check.mjs';
import './playoffs_today.check.mjs';
import './pregame.check.mjs';
import './league_clock.check.mjs';
import './qa_planner.check.mjs';
import './qa_lineups.check.mjs';
import './qa_hindsight_gaps.check.mjs';
import './qa_ownership.check.mjs';
import './draft_order.check.mjs';
import './mock_draft.check.mjs';
import './draft_class.check.mjs';
import './private_drafts.check.mjs';
import './names.check.mjs';
import './commissioner.check.mjs';
import './private_keys.check.mjs';
import './draft_book.check.mjs';
import './loads_without_page.check.mjs';
import './statistics_book.check.mjs';
import './league_history.check.mjs';
import './center_front.check.mjs';
import './home_utilities.check.mjs';
import './home_season.check.mjs';
import './home_alerts.check.mjs';
import './exceptions_and_league.check.mjs';
import './shell_panels.check.mjs';
import './office_first_round.check.mjs';
import './office_taxi.check.mjs';
import './taxi_callups.check.mjs';
import './office_option.check.mjs';
import './office_record.check.mjs';
import './office_adjustments.check.mjs';
import './office_auction_years.check.mjs';
import './office_plan_done.check.mjs';
import './office_rulings_plans.check.mjs';
import './office_tags.check.mjs';
import './points_earned.check.mjs';
import './nfl_board.check.mjs';
import './bye_cost.check.mjs';
import './held_names.check.mjs';
import './league_calendar.check.mjs';
import './league_standings.check.mjs';
import './league_more.check.mjs';
import './clinching.check.mjs';
import './market_facts.check.mjs';
import './draft_night.check.mjs';
import './draft_night_live.check.mjs';
import './draft_night_server.check.mjs';

// A test file missing from this list would pass on its own and never run here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
test('every offline test file is in this list',()=>{
  const here=new URL('.',import.meta.url),listed=readFileSync(new URL('offline.all.mjs',here),'utf8');
  assert.deepEqual(readdirSync(here).filter(f=>f.endsWith('.check.mjs')&&!listed.includes(`import './${f}';`)),[]);
});
import './browse_model.check.mjs';
import './injury_list.check.mjs';
import './player_groups_read.check.mjs';
import './watchlist.check.mjs';
import './compare.check.mjs';
import './profile_facts.check.mjs';
import './cap_room_shared.check.mjs';
import './nav.check.mjs';
import './closing_words.check.mjs';
import './contract_review_server.check.mjs';
import './owner_names.check.mjs';
import './view_state.check.mjs';
import './center_live.check.mjs';
