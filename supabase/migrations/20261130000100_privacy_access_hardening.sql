-- Privacy and access-control hardening.
--
-- 1. Public coordinates are coarsened inside Postgres, so exact locations never
--    leave the database through the anon-callable viewport RPC. Filtering also
--    uses the coarsened geometry; filtering on exact geometry would let a caller
--    shrink the viewport to binary-search a sighting's true position.
-- 2. Clients can no longer insert reports or media rows directly. Every write
--    goes through submit_sighting_report.
-- 3. An attached verification run must belong to the submitted taxon, and its
--    canonical names replace any client-supplied names.
-- 4. The RPC enforces a per-caller submission rate limit, because PostgREST
--    callers can bypass the Next.js rate limiter.

-- Sample data flag ----------------------------------------------------------
-- Seeded illustrative sightings are flagged so the public map can label them
-- and they can be removed with one statement.
alter table public.reports add column is_demo boolean not null default false;

-- Coarsening helpers ---------------------------------------------------------

-- Points are rounded to 0.01 degrees (roughly 1 km).
create function public.public_point(location extensions.geography)
returns extensions.geometry
language sql
immutable
set search_path = ''
as $$
  select extensions.st_setsrid(
    extensions.st_makepoint(
      round(extensions.st_x(location::extensions.geometry)::numeric, 2)::double precision,
      round(extensions.st_y(location::extensions.geometry)::numeric, 2)::double precision
    ),
    4326
  );
$$;

-- Boxes expand outward to the 0.01 degree grid, so the published area always
-- contains the reported area and never collapses to zero size.
create function public.public_bbox(bbox extensions.geometry)
returns extensions.geometry
language sql
immutable
set search_path = ''
as $$
  select extensions.st_makeenvelope(
    (floor(extensions.st_xmin(bbox)::numeric * 100) / 100)::double precision,
    (floor(extensions.st_ymin(bbox)::numeric * 100) / 100)::double precision,
    (ceil(extensions.st_xmax(bbox)::numeric * 100) / 100)::double precision,
    (ceil(extensions.st_ymax(bbox)::numeric * 100) / 100)::double precision,
    4326
  );
$$;

revoke all on function public.public_point(extensions.geography) from public;
revoke all on function public.public_bbox(extensions.geometry) from public;

-- 1. Viewport RPC returns and filters on coarsened geometry -------------------

-- The return type gains is_demo, which `create or replace` cannot change.
drop function public.reports_in_view(double precision, double precision, double precision, double precision);

create function public.reports_in_view(
  south double precision,
  west double precision,
  north double precision,
  east double precision
)
returns table (
  report_id uuid,
  display_taxon_name text,
  ecological_status public.ecological_status,
  urgency text,
  location_mode public.location_mode,
  location_geojson jsonb,
  location_precision_label text,
  observed_at timestamptz,
  has_thumbnail boolean,
  created_at timestamptz,
  is_demo boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewport extensions.geometry;
begin
  if south is null or west is null or north is null or east is null
    or south < -90 or north > 90 or west < -180 or east > 180
    or south >= north or west >= east
    or north - south > 10 or east - west > 10 then
    raise exception 'Invalid or unreasonably large viewport bounds' using errcode = '22023';
  end if;

  viewport := extensions.st_makeenvelope(west, south, east, north, 4326);

  return query
  with candidates as (
    select
      r.*,
      case
        when r.location is not null then public.public_point(r.location)
        else public.public_bbox(r.location_bbox)
      end as public_geometry
    from public.reports r
    where r.status in ('submitted', 'under_review', 'verified')
      and r.sensitivity_level = 'rounded_public'
      -- Index-friendly prefilter on exact geometry. The 0.01 degree margin
      -- covers every coarsening offset; the final filter below is what decides.
      and (
        (r.location is not null and extensions.st_intersects(
          r.location,
          extensions.st_expand(viewport, 0.01)::extensions.geography
        ))
        or
        (r.location_bbox is not null and extensions.st_intersects(
          r.location_bbox,
          extensions.st_expand(viewport, 0.01)
        ))
      )
  )
  select
    c.id,
    coalesce(c.common_name, c.scientific_name, c.raw_taxon_guess),
    c.ecological_status,
    c.urgency,
    c.location_mode,
    extensions.st_asgeojson(c.public_geometry)::jsonb,
    case when c.location_mode = 'point' then 'rounded point' else 'approximate area' end,
    c.observed_at,
    exists (select 1 from public.report_media rm where rm.report_id = c.id),
    c.created_at,
    c.is_demo
  from candidates c
  where extensions.st_intersects(c.public_geometry, viewport)
  order by c.created_at desc
  limit 200;
end;
$$;

revoke all on function public.reports_in_view(double precision, double precision, double precision, double precision) from public;
grant execute on function public.reports_in_view(double precision, double precision, double precision, double precision) to anon, authenticated, service_role;

-- 2. All writes go through submit_sighting_report ----------------------------

drop policy if exists "Report owners can insert reports" on public.reports;
drop policy if exists "Report owners can insert media" on public.report_media;
revoke insert, update on public.reports from anon, authenticated;
revoke insert, update on public.report_media from anon, authenticated;

-- 3 and 4. Submission RPC: verification must match the taxon, per-caller limit

create or replace function public.submit_sighting_report(
  submission jsonb,
  media jsonb,
  idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  existing_receipt jsonb;
  report_id uuid := gen_random_uuid();
  receipt_id uuid := gen_random_uuid();
  submitted_at timestamptz := now();
  verification_row public.verification_runs%rowtype;
  submitted_taxon_id text := nullif(submission->'taxon'->>'inaturalistTaxonId', '');
  scientific_name_value text := submission->'taxon'->>'scientificName';
  common_name_value text := submission->'taxon'->>'commonName';
  taxon_rank_value text := submission->'taxon'->>'rank';
  ecological_status_value public.ecological_status := 'unknown';
  sensitivity_level_value public.sensitivity_level := 'rounded_public';
  urgency_value text := 'unknown';
  location_mode_value public.location_mode;
  location_value extensions.geography(Point, 4326);
  location_bbox_value extensions.geometry(Polygon, 4326);
  public_geometry extensions.geometry;
  storage_path_value text;
  receipt_value jsonb;
  public_location jsonb;
begin
  if caller_id is null or auth.role() <> 'authenticated' then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if idempotency_key is null or char_length(idempotency_key) not between 8 and 200 then
    raise exception 'Invalid idempotency key' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(caller_id::text || ':' || idempotency_key, 0));
  select rsr.receipt into existing_receipt
  from public.report_submission_receipts rsr
  where rsr.reporter_id = caller_id and rsr.idempotency_key = submit_sighting_report.idempotency_key;
  if existing_receipt is not null then
    return existing_receipt;
  end if;

  -- Mirrors the API limit (10 per 10 minutes) for callers that skip the API.
  if (
    select count(*) from public.reports r
    where r.reporter_id = caller_id and r.created_at > now() - interval '10 minutes'
  ) >= 10 then
    raise exception 'Too many submissions. Wait a few minutes and try again.' using errcode = 'FL429';
  end if;

  if submission->>'verificationId' is not null then
    select * into verification_row
    from public.verification_runs
    where id = (submission->>'verificationId')::uuid;
    if not found then
      raise exception 'Verification not found' using errcode = '22023';
    end if;
    if verification_row.candidate_inaturalist_taxon_id is null
      or submitted_taxon_id is null
      or verification_row.candidate_inaturalist_taxon_id <> submitted_taxon_id then
      raise exception 'Verification does not match the submitted taxon' using errcode = '22023';
    end if;
    -- Canonical identity comes from the server-side verification run.
    scientific_name_value := verification_row.candidate_scientific_name;
    common_name_value := verification_row.candidate_common_name;
    taxon_rank_value := verification_row.candidate_rank;
    ecological_status_value := verification_row.ecological_status;
    sensitivity_level_value := verification_row.sensitivity_level;
    urgency_value := verification_row.urgency;
  end if;

  location_mode_value := (submission->'location'->>'mode')::public.location_mode;
  if location_mode_value = 'point' then
    location_value := extensions.st_setsrid(
      extensions.st_makepoint(
        (submission->'location'->>'longitude')::double precision,
        (submission->'location'->>'latitude')::double precision
      ), 4326
    )::extensions.geography;
    public_geometry := public.public_point(location_value);
    public_location := jsonb_build_object(
      'mode', 'point',
      'latitude', extensions.st_y(public_geometry),
      'longitude', extensions.st_x(public_geometry)
    );
  elsif location_mode_value = 'bounding_box' then
    location_bbox_value := extensions.st_makeenvelope(
      (submission->'location'->>'west')::double precision,
      (submission->'location'->>'south')::double precision,
      (submission->'location'->>'east')::double precision,
      (submission->'location'->>'north')::double precision,
      4326
    );
    public_geometry := public.public_bbox(location_bbox_value);
    public_location := jsonb_build_object(
      'mode', 'bounding_box',
      'south', extensions.st_ymin(public_geometry),
      'west', extensions.st_xmin(public_geometry),
      'north', extensions.st_ymax(public_geometry),
      'east', extensions.st_xmax(public_geometry)
    );
  else
    raise exception 'A resolved location is required' using errcode = '22023';
  end if;

  if media is not null and media <> 'null'::jsonb then
    storage_path_value := media->>'storagePath';
    if storage_path_value not like caller_id::text || '/' || (submission->>'stageId') || '/%' then
      raise exception 'Media path does not belong to caller and stage' using errcode = '42501';
    end if;
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'sighting-media' and name = storage_path_value and owner_id = caller_id::text
    ) then
      raise exception 'Uploaded media object was not found' using errcode = '22023';
    end if;
  end if;

  insert into public.reports (
    id, reporter_id, raw_taxon_guess, scientific_name, common_name, taxon_rank,
    inaturalist_taxon_id, identification_confidence, observed_at, location_mode,
    location, location_bbox, location_source, accuracy_meters, rough_location_text,
    host_status, notes, agent_evidence_summary, ecological_status, sensitivity_level,
    urgency, verification_id, human_confirmed_at
  ) values (
    report_id, caller_id, submission->>'rawTaxonGuess', scientific_name_value,
    common_name_value, taxon_rank_value,
    submitted_taxon_id, (submission->>'identificationConfidence')::numeric,
    (submission->>'observedAt')::timestamptz, location_mode_value, location_value,
    location_bbox_value, (submission->'location'->>'source')::public.location_source,
    (submission->'location'->>'accuracyMeters')::double precision,
    submission->'location'->>'roughDescription', (submission->>'hostStatus')::public.host_status,
    coalesce(submission->>'notes', ''), submission->>'agentEvidenceSummary', ecological_status_value,
    sensitivity_level_value, urgency_value, (submission->>'verificationId')::uuid, submitted_at
  );

  if storage_path_value is not null then
    insert into public.report_media (report_id, owner_id, storage_path, mime_type, size_bytes, width, height)
    values (
      report_id, caller_id, storage_path_value, media->>'mimeType',
      (media->>'sizeBytes')::integer, (media->>'width')::integer, (media->>'height')::integer
    );
  end if;

  receipt_value := jsonb_build_object(
    'receiptId', receipt_id,
    'reportId', report_id,
    'submittedAt', submitted_at,
    'publicReport', jsonb_build_object(
      'id', report_id,
      'displayTaxonName', coalesce(common_name_value, scientific_name_value, submission->>'rawTaxonGuess'),
      'ecologicalStatus', ecological_status_value,
      'urgency', urgency_value,
      'location', public_location,
      'locationPrecisionLabel', case when location_mode_value = 'point' then 'rounded point' else 'approximate area' end,
      'observedAt', submission->>'observedAt',
      'hasThumbnail', storage_path_value is not null,
      'createdAt', submitted_at
    )
  );

  insert into public.report_submission_receipts (id, reporter_id, idempotency_key, report_id, receipt)
  values (receipt_id, caller_id, idempotency_key, report_id, receipt_value);
  return receipt_value;
end;
$$;

revoke all on function public.submit_sighting_report(jsonb, jsonb, text) from public;
grant execute on function public.submit_sighting_report(jsonb, jsonb, text) to authenticated, service_role;

-- Owner and non-owner report detail reads coarsen with the same helpers.
create or replace function public.report_public_location_geojson(report_uuid uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select extensions.st_asgeojson(
    case
      when location is not null then public.public_point(location)
      else public.public_bbox(location_bbox)
    end
  )::jsonb
  from public.reports
  where id = report_uuid;
$$;

revoke all on function public.report_public_location_geojson(uuid) from public;
grant execute on function public.report_public_location_geojson(uuid) to service_role;

-- 5. Function EXECUTE grants --------------------------------------------------
-- Supabase's default privileges grant EXECUTE on new public functions directly
-- to anon and authenticated, so `revoke ... from public` alone left
-- report_location_geojson (exact coordinates for any report, including
-- private ones) callable through PostgREST. Revoke explicitly, and stop new
-- functions from being exposed by default.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

revoke execute on function public.report_location_geojson(uuid) from anon, authenticated;
revoke execute on function public.report_public_location_geojson(uuid) from anon, authenticated;
revoke execute on function public.public_point(extensions.geography) from anon, authenticated;
revoke execute on function public.public_bbox(extensions.geometry) from anon, authenticated;
revoke execute on function public.set_updated_at() from anon, authenticated;
revoke execute on function public.enforce_report_media_owner() from anon, authenticated;
revoke execute on function public.submit_sighting_report(jsonb, jsonb, text) from anon;
