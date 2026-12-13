# Database lifecycle

Run `npm ci && npm test` on Node 22. The session-command suite starts an empty
PGlite database, provisions the Supabase roles and default table privileges,
replays all SQL files in version order, runs the rollback-only view checks,
then tests the command RPCs as anon. It uses no hosted project or credentials.
Run concurrency tests against a separate Postgres instance with multiple connections.
PGlite serializes calls on one connection.

## Migration history

The first eleven versions recover the project's legacy migrations. The group
backfill uses a neutral name for legacy installs and skips seed data on an
empty database. Never replay the legacy conversion or drops on an existing
database. The shared project already recorded these versions. The two read
migrations were registered as applied after comparing all seven view definitions,
invoker flags and the index against the installed objects. The command migration
was deployed via Supabase migration tooling.

## Release

1. Link the Supabase CLI to the intended project and compare `supabase migration list`
   with the filenames. Stop on any unexpected drift. For a fresh project verify
   the server role has the required table grants. Local integration tests simulate
   the existing project's anon-key access model.
2. Review `supabase db push --dry-run` and apply pending versions with
   `supabase db push` before deploying the application. Use a new timestamped
   migration for every subsequent schema change. Keep chipindex_internal outside
   the exposed API schemas. All functions execute with caller privileges.
3. Verify authenticated operations through Preview. Use isolated fixtures,
   check their removal and compare versions again before releasing.
4. Roll back application code first if needed. The previous build can still read
   the tables. Retain receipts and revisions. Avoid running old and new writers
   on the same sessions because legacy writers do not acquire the command lock.

## Write contract

Use a UUID v4 request_id for create, import, edit and settlement. Keep it for
retries of the same command. Reusing it with a different payload returns 409.
Batch purchases retain their per-event UUIDs. Supply expected_revision from
the snapshot for edits and settlement. Stale commands return 409 even when
force is true. Both fields are optional for old clients. Only RPC writers
participate in this protocol. The existing anon access model is unchanged.
