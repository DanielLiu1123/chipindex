# Playwright checks

Use a disposable database. The tests create unique groups, players, memberships and sessions via the real HTTP routes. They intentionally exercise updates, deletion, duplicate requests and failed writes. No test selects an existing group to write to. The application has no hard-delete API for groups or players, so the browser suite leaves fixtures in its target database.

CI starts a clean Supabase stack on the ephemeral runner, replays migrations, builds the app and runs Chromium. It needs no hosted credentials. Locally, run `npx playwright install chromium`, start the app at `http://localhost:3000` against a throwaway database and export the same `SHARED_PASSWORD` to the test shell. Then run `npm run test:e2e`.

For a remote Preview, set `E2E_BASE_URL` to the trusted HTTPS deployment origin, set a unique alphanumeric `E2E_RUN_ID` and enable `E2E_ALLOW_WRITES=true`. For protected deployments, supply a private Playwright storage state path via `E2E_STORAGE_STATE`. Include only deployment access cookies. The authentication scenario needs to start signed out of Chipindex.

Discard the test database after use. For a shared Preview, identify the run by its exact `zz-e2e-<run-id>-` prefix, verify group and player ownership and remove only that run's fixture IDs using an administrative connection. Never commit cookies or credentials.
