# Chipindex

Chipindex tracks poker sessions, buy-ins, player results and group leaderboards. It runs as one Next.js application backed by Supabase.

## Development

Use Node.js 22 and run `npm ci`. Copy `.env.example` to `.env` and set the server-side Supabase URL, anon key and shared sign-in password. Use a disposable Supabase project with the [repository migrations](supabase/README.md). Start the application with `npm run dev`.

See [Architecture](docs/architecture.md) for feature ownership, import rules and how a settlement reaches the database.

## Checks

- `npm test` runs unit, architecture and integration tests, including a clean PGlite migration replay.
- `npm run test:architecture` checks source dependencies in isolation.
- `npx tsc --noEmit` and `npm run build` check route types and the production application.
- `npm run test:e2e` runs Playwright against a running app. See [E2E testing](tests/e2e/README.md) before running it. These tests write data.
