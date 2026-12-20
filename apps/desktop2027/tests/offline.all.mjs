// Every OFFLINE test of apps/desktop2027 (no browser, no server, no network). The repo safe runner reaches this through
// tests/desktop2027_f0.test.mjs. The browser tests (tests/browser/*.test.mjs) need Playwright and are run by scripts/test_all.mjs.
import './deploy_guard.test.mjs';
import './format.test.mjs';
import './format_f0.test.mjs';
import './tokens.test.mjs';
import './no_hardcoded.test.mjs';
import './contrast.test.mjs';
import './logic.test.mjs';
import './build.test.mjs';
