# FloraLink

Next.js and Supabase (Postgres with PostGIS). Needs Node 22 and pnpm.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`.
- After changing `supabase/`: `pnpm test:db`. It needs Docker and `npx supabase start`.

## What the code doesn't show

- Agents may only stage a draft. Never add a tool that submits a report, because a person has to confirm it.
- WebMCP tools are defined once, in `src/features/webmcp/register-floralink-tools.ts`. The in-app demo uses the same ones.
- Push database migrations before deploying app code that needs them. Ask before pushing to the live database.
- Supabase lets `anon` and `authenticated` run new public functions by default. Revoke from both by name, because `revoke ... from public` is not enough.
- Exact locations must not leave the database. Public reads go through the functions that round them.
