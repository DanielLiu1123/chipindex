# Module boundaries

Start with the business operation. Each feature owns its UI, state, contracts, queries, mutations and local tests as needed.

| Directory | Responsibility |
| --- | --- |
| `features/auth` | Sign-in, cookie authentication and protected route handlers |
| `features/groups` | Group settings, membership, player names and the player directory used by session forms |
| `features/chips` | Buy-in limits, chip accounting, exchange rates, units and values |
| `features/sessions` | Session lifecycle and persistence, with forms, buy-ins, live play, history and pagination |
| `features/players` | Individual player profiles, cumulative results, charts and history |
| `features/leaderboard` | Standings, filters, rankings and leaderboard history |
| `features/navigation` | Group switching and route navigation |

## Where a change belongs

For a settlement change, start in `features/sessions/live`. The live hook calls `features/sessions/client.ts`. The route in `app/api` authenticates the request and parses it with the session command parser. The live mutation calls `features/sessions/session-command.ts`, which owns the typed RPC boundary. Database changes go in a new migration under `supabase/migrations`.

Keep Next.js route files, route configuration and layout in `app`. Put screen implementations and business rules in the owning feature. Import the module you need directly so client code can use contracts without loading database or cookie access.

Use `shared` for infrastructure and generic UI. It cannot depend on features. A rule used by several screens can still have one business owner. For example, both player history and the leaderboard use chip calculations from `features/chips`.

## Verification

Run `npm test` for feature tests, cross-feature scenarios in `tests/integration` and the dependency check in `tests/module-boundaries.test.ts`. The check covers static imports, type imports, re-exports and literal paths passed to import() or require() in production TypeScript. Review the allowed dependencies there before adding a new edge. Run `npx tsc --noEmit` and `npm run build` to verify route types, client/server boundaries and CSS resolution.
