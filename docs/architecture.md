# Module boundaries

Start with the business operation. Each feature owns its UI, state, contracts, queries, mutations and local tests as needed.

| Directory | Responsibility |
| --- | --- |
| `src/features/auth` | Sign-in, cookie authentication and protected route handlers |
| `src/features/groups` | Group settings, membership, player names and the player directory used by session forms |
| `src/features/chips` | Buy-in limits, chip accounting, exchange rates, units and values |
| `src/features/sessions` | Session lifecycle and persistence, with forms, buy-ins, live play, history and pagination |
| `src/features/players` | Individual player profiles, cumulative results, charts and history |
| `src/features/leaderboard` | Standings, filters, rankings and leaderboard history |
| `src/features/navigation` | Group switching and route navigation |

## Where a change belongs

For a settlement change, start in `src/features/sessions/live`. The live hook calls `src/features/sessions/api/client.ts`. The route in `src/app/api` authenticates the request and parses it with the session command parser. The live mutation calls `src/features/sessions/server/command.ts`, which owns the typed RPC boundary. Database changes go in a new migration under `supabase/migrations`.

Keep Next.js route files, route configuration and layout in `src/app`. Put screen implementations and business rules in the owning feature. Import the module you need directly so client code can use contracts without loading database or cookie access.

Use `src/shared` for infrastructure and generic UI. It cannot depend on features. A rule used by several screens can still have one business owner. For example, both player history and the leaderboard use chip calculations from `src/features/chips`.

## Dependency rules

- Route configuration, layouts and HTTP entry points stay in `src/app`. Screens live in feature `pages` folders. Navigation uses the Next.js proxy in `src/proxy.ts`.
- Feature components and hooks access HTTP through `api/client.ts`. Place reusable request types and validation in `contracts`. Import concrete modules with `@/` (mapped to `src/`) or use relative imports for siblings.
- Keep business calculations under `domain` independent of UI, framework and persistence code. They can import other domain modules permitted by the feature dependency rules, pure utilities and shared errors.
- Mark feature `server` modules and the database connection with `import 'server-only'`. Server pages can compose client components. Browser hooks, forms, components and HTTP adapters cannot reach the database or server modules, even through a helper.
- Keep tests beside the implementation. Place scenarios spanning independent features in `tests/integration`, browser journeys in `tests/e2e` and environment setup in `tests/setup`.

## Verification

Run `npm test` for feature tests, cross-feature scenarios in `tests/integration` and the dependency check in `tests/architecture/module-boundaries.test.ts`. The check covers static imports, type imports, re-exports and literal paths passed to import() or require() in production TypeScript. Review the allowed dependencies there before adding a new edge. Run `npx tsc --noEmit` and `npm run build` to verify route types, client/server boundaries and CSS resolution.

Architecture tests scan TypeScript source under `src`, including type-only references and literal lazy imports. They check the feature dependency map, domain purity, server/client separation and circular imports. Runtime-computed module names are outside the static graph.
