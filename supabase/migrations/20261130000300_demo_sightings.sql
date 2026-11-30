-- Illustrative sample sightings so the public map shows each urgency level,
-- both location modes, and the protected-species privacy path.
--
-- Every row is flagged is_demo = true and labelled "Sample" in the UI; none is
-- a real field record. Remove them all with:
--   delete from public.reports where is_demo;
--   delete from auth.users where id = 'd3e0d3e0-0000-4000-8000-000000000000';

insert into auth.users (id, instance_id, aud, role, is_anonymous, raw_app_meta_data, created_at, updated_at)
values (
  'd3e0d3e0-0000-4000-8000-000000000000',
  '00000000-0000-0000-0000-000000000000',
  'authenticated',
  'authenticated',
  true,
  '{"provider": "floralink-demo"}'::jsonb,
  now(),
  now()
)
on conflict (id) do nothing;

with samples (
  id, raw_guess, scientific_name, common_name, taxon_id, observed_at,
  point_lng, point_lat, bbox, host_status, status, sensitivity, urgency, notes
) as (
  values
    ('d3e0d3e0-0001-4000-8000-000000000001'::uuid, 'Emerald ash borer', 'Agrilus planipennis', 'Emerald Ash Borer', '70057',
     '2026-07-14T13:20:00Z'::timestamptz, -71.1498, 42.3872, null::double precision[], 'damaged', 'invasive', 'rounded_public', 'priority',
     'D-shaped exit holes and woodpecker flecking on three ash trees.'),
    ('d3e0d3e0-0001-4000-8000-000000000002', 'Spotted lanternfly', 'Lycorma delicatula', 'Spotted Lanternfly', '324726',
     '2026-09-03T16:05:00Z', null, null, array[-71.82, 42.255, -71.79, 42.275], 'unknown', 'invasive', 'rounded_public', 'priority',
     'Adults on tree-of-heaven along a rail corridor.'),
    ('d3e0d3e0-0001-4000-8000-000000000003', 'Asian longhorned beetle', 'Anoplophora glabripennis', 'Asian Longhorned Beetle', '128525',
     '2026-08-21T14:40:00Z', -71.7840, 42.2895, null, 'damaged', 'regulated_invasive', 'rounded_public', 'priority',
     'Round exit holes on a red maple inside the quarantine zone.'),
    ('d3e0d3e0-0001-4000-8000-000000000004', 'Japanese knotweed', 'Reynoutria japonica', 'Japanese knotweed', '914922',
     '2026-08-09T11:00:00Z', null, null, array[-71.245, 42.368, -71.232, 42.374], 'unknown', 'invasive', 'rounded_public', 'priority',
     'Dense stand along the riverside path.'),
    ('d3e0d3e0-0001-4000-8000-000000000005', 'Purple loosestrife', 'Lythrum salicaria', 'purple loosestrife', '61321',
     '2026-07-30T15:30:00Z', -71.3330, 42.4740, null, 'unknown', 'invasive', 'rounded_public', 'priority',
     'Flowering patch at the wetland edge.'),
    ('d3e0d3e0-0001-4000-8000-000000000006', 'Hemlock woolly adelgid', 'Adelges tsugae', 'Hemlock Woolly Adelgid', '61513',
     '2026-05-18T12:10:00Z', -72.1900, 42.5310, null, 'damaged', 'invasive', 'rounded_public', 'priority',
     'White woolly masses at needle bases on eastern hemlock.'),
    ('d3e0d3e0-0001-4000-8000-000000000007', 'Garlic mustard', 'Alliaria petiolata', 'garlic mustard', '56061',
     '2026-05-02T10:45:00Z', null, null, array[-71.128, 42.296, -71.118, 42.302], 'unknown', 'invasive', 'rounded_public', 'priority',
     'Second-year plants flowering under the canopy.'),
    ('d3e0d3e0-0001-4000-8000-000000000008', 'Queen Anne''s lace (suspected giant hogweed)', 'Daucus carota', 'wild carrot', '76610',
     '2026-07-08T17:15:00Z', -72.6412, 42.3251, null, 'healthy', 'introduced', 'rounded_public', 'review',
     'Reported as giant hogweed; umbels and stem size match wild carrot.'),
    ('d3e0d3e0-0001-4000-8000-000000000009', 'Eastern white pine', 'Pinus strobus', 'eastern white pine', '52391',
     '2026-10-11T14:00:00Z', -71.1140, 42.2120, null, 'healthy', 'native', 'rounded_public', 'routine',
     'Mature stand, no visible damage.'),
    ('d3e0d3e0-0001-4000-8000-000000000010', 'Sugar maple', 'Acer saccharum', 'sugar maple', '52543',
     '2026-10-04T15:20:00Z', -73.1880, 42.3410, null, 'healthy', 'native', 'rounded_public', 'routine',
     'Healthy roadside maples in fall color.'),
    ('d3e0d3e0-0001-4000-8000-000000000011', 'Small orange-and-black beetle on milkweed', null, null, null,
     '2026-08-15T13:00:00Z', -72.5600, 42.0760, null, 'unknown', 'unknown', 'rounded_public', 'unknown',
     'Unidentified beetle; no species match selected.'),
    -- Protected species: private sensitivity, so it never reaches the public map.
    ('d3e0d3e0-0001-4000-8000-000000000012', 'Blanding''s turtle', 'Emydoidea blandingii', 'Blanding''s Turtle', '39885',
     '2026-06-06T09:30:00Z', -71.3600, 42.4600, null, 'healthy', 'protected', 'private', 'review',
     'Adult crossing a trail. Sample protected-species record; hidden from the public map.')
)
insert into public.reports (
  id, reporter_id, raw_taxon_guess, scientific_name, common_name, taxon_rank,
  inaturalist_taxon_id, observed_at, location_mode, location, location_bbox,
  location_source, host_status, notes, ecological_status, sensitivity_level,
  urgency, human_confirmed_at, is_demo
)
select
  s.id,
  'd3e0d3e0-0000-4000-8000-000000000000',
  s.raw_guess,
  s.scientific_name,
  s.common_name,
  case when s.taxon_id is null then null else 'species' end,
  s.taxon_id,
  s.observed_at,
  (case when s.bbox is null then 'point' else 'bounding_box' end)::public.location_mode,
  case when s.bbox is null then
    extensions.st_setsrid(extensions.st_makepoint(s.point_lng, s.point_lat), 4326)::extensions.geography
  end,
  case when s.bbox is not null then
    extensions.st_makeenvelope(s.bbox[1], s.bbox[2], s.bbox[3], s.bbox[4], 4326)
  end,
  (case when s.bbox is null then 'manual_pin' else 'manual_bbox' end)::public.location_source,
  s.host_status::public.host_status,
  s.notes,
  s.status::public.ecological_status,
  s.sensitivity::public.sensitivity_level,
  s.urgency,
  s.observed_at + interval '1 hour',
  true
from samples s
on conflict (id) do nothing;
