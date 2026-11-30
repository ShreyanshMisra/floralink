# FloraLink

**License: [MIT](LICENSE)** · **Live:** [floralinkmcp.vercel.app](https://floralinkmcp.vercel.app)

FloraLink is a WebMCP-powered biodiversity reporting app. A browsing agent turns a messy field observation into structured ecological data and stages it directly in the live interface. A person reviews the draft, adds evidence, and is the only one who can submit it.

The Massachusetts-focused MVP combines iNaturalist taxonomy, sourced regional authority records (MDAR, DCR, MassWildlife, USDA PLANTS), a Leaflet map, and private photo handling. It preserves uncertainty instead of inventing a species or a precise location.

<img width="1885" height="991" alt="FloraLink map with a staged agent draft" src="https://github.com/user-attachments/assets/90bb14ec-de3c-440a-aff2-82828f3b840f" />

**No WebMCP browser?** Click **Try agent demo**. A scripted agent calls the same registered tool handlers against the live APIs, with a tool-call inspector showing arguments, responses, and latency, and stops at the human-confirmation boundary.

## Why

Field observations are messy: *"saw some shiny green beetles on the ash trees by the trail this morning."* Turning that into usable data means resolving a taxon, checking its regional status, pinning a location, and attaching evidence. An LLM agent is good at the first three, but letting it write to a public scientific dataset invites made-up species and false-precision coordinates. FloraLink splits the work: the agent researches and drafts; a person publishes.

## Architecture and trust boundaries

```mermaid
flowchart LR
  subgraph Agent["Agent-accessible (untrusted input)"]
    A[Browsing agent] -->|document.modelContext| T1[search_taxa]
    A --> T2[verify_ecological_relevance]
    A --> T3[stage_sighting_report]
    A --> T4[get_staged_sighting]
    T3 --> D[(Zustand draft<br/>sessionStorage)]
    T4 -.->|no media paths,<br/>no auth IDs| D
  end

  subgraph Server["Server (Next.js routes)"]
    T1 --> S1["/api/taxa/search<br/>iNaturalist"]
    T2 --> S2["/api/verification<br/>authority table + iNaturalist"]
  end

  subgraph Human["Human-only"]
    D --> R[Review card]
    P[Photo] -->|canvas re-encode<br/>strips EXIF| ST[(Private storage)]
    R -->|Confirm sighting| API["/api/reports<br/>Idempotency-Key"]
  end

  subgraph DB["Postgres / PostGIS (RLS)"]
    API --> RPC["submit_sighting_report<br/>security definer"]
    RPC --> REP[(reports)]
    REP --> V["reports_in_view<br/>coarsened in SQL"]
  end

  V --> MAP[Public map]
```

There is no submit tool. The only write path to `reports` is the `submit_sighting_report` RPC, which requires an authenticated session and an explicit human acknowledgement. Clients have no direct `INSERT` privilege.

## Key engineering decisions

- **WebMCP staging instead of autonomous writes.** Agents act through `document.modelContext` tools that can only stage a local draft. Optimistic revisions (`expected_stage_id`/`expected_revision`) reject stale agent writes after a human edit.
- **Status comes from authority records, not the model.** Ecological status is read from `regional_taxon_status` (22 sourced Massachusetts records). At submission the database re-reads the verification run, checks that it belongs to the submitted taxon, and takes canonical names from it, so a client cannot attach an invasive verdict to a different species.
- **Privacy enforced in the database.** `reports_in_view` rounds points to 0.01° and widens boxes to the same grid *inside Postgres*, and filters on the coarsened geometry so a shrinking viewport cannot binary-search an exact position. Protected species (MESA) are `private` and never published. Evidence photos stay in a private bucket; only the reporting session can get a signed URL.
- **Uncertainty is modelled, not hidden.** PostGIS `geography(Point)` and `geometry(Polygon)` columns represent exact points versus approximate areas, and an `unresolved` location blocks submission until a person places it.
- **Idempotent, transactional submission.** The `stageId:revision` idempotency key and an advisory lock make retries return the original receipt, and the report, media row, and receipt commit together.
- **Browser-side EXIF stripping.** Photos are decoded and re-encoded on a canvas (JPEG, or WebP when the browser can encode it), so GPS metadata never leaves the device unless the person explicitly applies it as the location.

## WebMCP tools

Defined once in [`src/features/webmcp/register-floralink-tools.ts`](src/features/webmcp/register-floralink-tools.ts) and used both for `document.modelContext.registerTool(...)` and by the in-app demo:

| Tool | Effect |
| --- | --- |
| `search_taxa` | iNaturalist taxonomy candidates (read-only) |
| `verify_ecological_relevance` | Authority status, urgency, nearby occurrence context (read-only) |
| `get_device_location` | Browser-permissioned device position (read-only) |
| `stage_sighting_report` | Stages a draft in the visible review UI; never submits |
| `get_staged_sighting` | Reads the agent-safe draft after human edits |

## Running locally

```bash
pnpm install
npx supabase start            # Postgres + PostGIS, auth, storage
cp .env.example .env.local    # fill in the keys printed by `supabase status`
pnpm dev
```

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test` (Vitest), and `pnpm test:db` (pgTAP RLS and privacy tests). CI runs all of them.

Sample sightings shipped by migration are flagged `is_demo` and labelled **Sample** on the map. Remove them with `delete from public.reports where is_demo;`.

## Built with

Next.js, React, TypeScript, Zustand, Supabase, PostgreSQL/PostGIS, Leaflet, and the iNaturalist API.
