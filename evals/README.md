# EasyCart evaluation studio

The studio lives beside the mobile and backend projects. Run these commands from the repository root with Node 22+, Python 3 and the existing mobile dependencies installed.

```sh
npm --prefix evals ci
(cd evals && npx playwright install chromium)
npm --prefix mobile-app run export:web
python3 evals/serve-export.py
```

In a second terminal, run `npm --prefix evals start` and open http://127.0.0.1:4177. Select **Mobile journey** and click **Run suite**. Playwright drives a 390 × 844 Chromium page through sign-in and registration. The iframe refreshes with Playwright captures during the run. This tests Expo Web. Device permissions, secure storage and native navigation need separate device coverage.

The **Backend load** suite expects the normal backend on its configured port connected to a disposable local test database. It checks the health JSON and reports error count and p95 across 20 reads with two workers. The initial one-second threshold is a smoke-test budget. It provides no estimate of production capacity.

## Adding automations

Add named actions and explicit assertions in `scenarios/mobile.mjs`. Use stable accessible locators and synthetic accounts. The same suites run headlessly via `npm --prefix evals run mobile` and `npm --prefix evals run load`. Both return a nonzero exit code on failure. Mobile CI runs the browser suite after export. The database-dependent load suite runs on demand.

## Proposed AI evaluation process

1. Start with versioned cases for a customer cart, checkout retry, coupon rejection and role-specific routing. Record setup, expected UI, API status and expected database changes. Use an isolated tenant and deterministic fixtures.
2. Grade exact totals, stock deltas, permissions and navigation in code. Capture the first failed step, sanitized error, expected result and elapsed time. Keep request bodies, customer screenshots and credentials out of model input.
3. On failure, give an optional model the sanitized observations and case definition. Ask for a failure category, supporting step IDs, a suspected cause and one suggested regression case. Require an “insufficient evidence” response when appropriate. Keep its output advisory.
4. Evaluate the evaluator on labeled historical failures and passing controls. Compare category accuracy, unsupported diagnoses, false alarms, latency and cost before enabling a model or prompt change. Promote suggested cases after human review. Gate pushes on deterministic checks.

The studio retains the latest 12 runs in server memory across both suites. Select a run to inspect its timings, captured frame or latency samples. AI settings hold an optional key in tab memory until refresh. No provider requests are made.

Customer, Admin and Delivery have separate browser suites and profile-specific results. Admin uses a synthetic session and API fixtures. Delivery covers public onboarding. Run each from the dashboard or with the mobile, admin and delivery npm scripts. When another service occupies backend port 5000, run the backend with PORT=5001 and start the studio with EVAL_BACKEND_PORT=5001. Load tests require a healthy database connection.

## Full test suite

Choose **Run full suite** from the overview or run `npm --prefix evals run full`. The runner executes all three device profiles for each role, all three load profiles, then the backend unit and integration test inventories. Expand a row for its result. Runs continue after failures. The CLI prints a JSON report and exits nonzero for failure or blocked coverage.

Provide CI_SUPABASE_URL and CI_SUPABASE_SERVICE_ROLE_KEY for a disposable, migrated integration database when starting the studio or CLI. The integration suite creates test records. Without this configuration it is marked blocked. Browser suites require the mobile preview on port 8081. The load suite requires a healthy backend on EVAL_BACKEND_PORT, PORT, or the PORT from backend/.env, in that order (fallback 5000).
