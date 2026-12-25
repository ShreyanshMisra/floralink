# FloraLink

Next.js and Supabase (Postgres with PostGIS). Needs Node 22 and pnpm.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`.
- After changing `supabase/`: `pnpm test:db`. It needs Docker and `npx supabase start`.

## What the code doesn't show

- Agents may only stage a draft. Never add a tool that submits a report, because a person has to confirm it.
- WebMCP tools are defined once, in `src/features/webmcp/register-floralink-tools.ts`. The in-app demo uses the same ones.
- Push database migrations before deploying app code that needs them. Ask before pushing to the live database.
- Treat new functions in the `public` schema as callable by anyone. In the migration that adds one, `revoke execute on function ... from public, anon, authenticated`, then grant what it needs.
- Exact locations go only to the report's owner. Public reads go through the functions that round them.
