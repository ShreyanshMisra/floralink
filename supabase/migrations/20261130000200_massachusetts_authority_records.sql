-- Expanded Massachusetts authority records (checked 2026-11-30).
--
-- regional_taxon_status is FloraLink's only source of ecological status;
-- iNaturalist supplies taxon identity and occurrence context, never status.
-- Scientific names and taxon IDs match iNaturalist's canonical taxa so both
-- the ID lookup and the scientific-name fallback resolve.
--
-- Classification rules used here:
--   regulated_invasive  under an active federal/state quarantine or federal
--                       noxious weed eradication program in Massachusetts
--   invasive            listed on the MDAR Prohibited Plant List or named by
--                       DCR/MDAR as an invasive pest
--   introduced          non-native per USDA PLANTS, not listed as invasive
--   native              native per USDA PLANTS
--   protected           listed under the Massachusetts Endangered Species Act
--                       (321 CMR 10.90); always `private`, so exact and rounded
--                       locations stay off the public map.

insert into public.regional_taxon_status (
  jurisdiction, scientific_name, inaturalist_taxon_id, status, sensitivity_level,
  authority_name, authority_url, authority_record_id, effective_date,
  last_checked_at, notes
)
values
  -- Regulated invasive -------------------------------------------------------
  ('US-MA', 'Anoplophora glabripennis', '128525', 'regulated_invasive', 'rounded_public',
   'Massachusetts Department of Conservation and Recreation',
   'https://www.mass.gov/guides/asian-longhorned-beetle-in-massachusetts',
   'asian-longhorned-beetle', null, '2026-11-30T00:00:00Z',
   'Asian longhorned beetle is under a federal and state quarantine in Worcester County; the Cooperative Eradication Program removes infested trees.'),
  ('US-MA', 'Heracleum mantegazzianum', '130228', 'regulated_invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-heracleum-mantegazzianum', null, '2026-11-30T00:00:00Z',
   'Giant hogweed is a federal noxious weed on the Massachusetts Prohibited Plant List; MDAR runs a site-by-site eradication program. Sap causes severe skin burns, so do not touch it.'),

  -- Invasive: forest pests ---------------------------------------------------
  ('US-MA', 'Adelges tsugae', '61513', 'invasive', 'rounded_public',
   'Massachusetts Department of Conservation and Recreation',
   'https://www.mass.gov/info-details/current-forest-health-threats',
   'hemlock-woolly-adelgid', null, '2026-11-30T00:00:00Z',
   'DCR lists hemlock woolly adelgid as an introduced pest damaging eastern hemlock statewide; biocontrol beetles have been released.'),

  -- Invasive: MDAR Prohibited Plant List -------------------------------------
  ('US-MA', 'Persicaria perfoliata', '131249', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-persicaria-perfoliata', null, '2026-11-30T00:00:00Z',
   'Mile-a-minute vine (listed as Polygonum perfoliatum) is banned from import, sale, and propagation in Massachusetts.'),
  ('US-MA', 'Reynoutria japonica', '914922', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-reynoutria-japonica', null, '2026-11-30T00:00:00Z',
   'Japanese knotweed (also listed as Fallopia japonica) is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Celastrus orbiculatus', '64540', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-celastrus-orbiculatus', null, '2026-11-30T00:00:00Z',
   'Oriental (Asiatic) bittersweet is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Alliaria petiolata', '56061', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-alliaria-petiolata', null, '2026-11-30T00:00:00Z',
   'Garlic mustard is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Lythrum salicaria', '61321', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-lythrum-salicaria', null, '2026-11-30T00:00:00Z',
   'Purple loosestrife is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Ailanthus altissima', '57278', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-ailanthus-altissima', null, '2026-11-30T00:00:00Z',
   'Tree-of-heaven is on the Massachusetts Prohibited Plant List and is a preferred host of spotted lanternfly.'),
  ('US-MA', 'Berberis thunbergii', '58727', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-berberis-thunbergii', null, '2026-11-30T00:00:00Z',
   'Japanese barberry is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Frangula alnus', '55972', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-frangula-alnus', null, '2026-11-30T00:00:00Z',
   'Glossy buckthorn is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Rosa multiflora', '78882', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-rosa-multiflora', null, '2026-11-30T00:00:00Z',
   'Multiflora rose is on the Massachusetts Prohibited Plant List.'),
  ('US-MA', 'Vincetoxicum nigrum', '208963', 'invasive', 'rounded_public',
   'Massachusetts Department of Agricultural Resources',
   'https://www.mass.gov/info-details/massachusetts-prohibited-plant-list',
   'prohibited-plant-vincetoxicum-nigrum', null, '2026-11-30T00:00:00Z',
   'Black swallow-wort (listed as Cynanchum louiseae) is on the Massachusetts Prohibited Plant List.'),

  -- Introduced ---------------------------------------------------------------
  ('US-MA', 'Daucus carota', '76610', 'introduced', 'rounded_public',
   'USDA NRCS PLANTS Database',
   'https://plants.usda.gov/plant-profile/DACA6',
   'DACA6', null, '2026-11-30T00:00:00Z',
   'Wild carrot (Queen Anne''s lace) is introduced in the lower 48 states but is not on the Massachusetts Prohibited Plant List. It is often mistaken for giant hogweed.'),

  -- Native -------------------------------------------------------------------
  ('US-MA', 'Pinus strobus', '52391', 'native', 'rounded_public',
   'USDA NRCS PLANTS Database',
   'https://plants.usda.gov/plant-profile/PIST',
   'PIST', null, '2026-11-30T00:00:00Z',
   'Eastern white pine is native to Massachusetts.'),
  ('US-MA', 'Acer saccharum', '52543', 'native', 'rounded_public',
   'USDA NRCS PLANTS Database',
   'https://plants.usda.gov/plant-profile/ACSA3',
   'ACSA3', null, '2026-11-30T00:00:00Z',
   'Sugar maple is native to Massachusetts.'),
  ('US-MA', 'Ulmus americana', '53547', 'native', 'rounded_public',
   'USDA NRCS PLANTS Database',
   'https://plants.usda.gov/plant-profile/ULAM',
   'ULAM', null, '2026-11-30T00:00:00Z',
   'American elm, the Massachusetts state tree, is native.'),

  -- Protected (MESA): private sensitivity keeps them off the public map ------
  ('US-MA', 'Emydoidea blandingii', '39885', 'protected', 'private',
   'MassWildlife Natural Heritage and Endangered Species Program',
   'https://www.mass.gov/regulations/321-CMR-1000-massachusetts-endangered-species-act',
   'mesa-emydoidea-blandingii', null, '2026-11-30T00:00:00Z',
   'Blanding''s turtle is listed as Threatened under the Massachusetts Endangered Species Act.'),
  ('US-MA', 'Crotalus horridus', '30746', 'protected', 'private',
   'MassWildlife Natural Heritage and Endangered Species Program',
   'https://www.mass.gov/regulations/321-CMR-1000-massachusetts-endangered-species-act',
   'mesa-crotalus-horridus', null, '2026-11-30T00:00:00Z',
   'Timber rattlesnake is listed as Endangered under the Massachusetts Endangered Species Act.'),
  ('US-MA', 'Glyptemys insculpta', '39865', 'protected', 'private',
   'MassWildlife Natural Heritage and Endangered Species Program',
   'https://www.mass.gov/regulations/321-CMR-1000-massachusetts-endangered-species-act',
   'mesa-glyptemys-insculpta', null, '2026-11-30T00:00:00Z',
   'Wood turtle is listed as Special Concern under the Massachusetts Endangered Species Act.')
on conflict (jurisdiction, scientific_name, inaturalist_taxon_id, authority_name)
do update set
  status = excluded.status,
  sensitivity_level = excluded.sensitivity_level,
  authority_url = excluded.authority_url,
  authority_record_id = excluded.authority_record_id,
  effective_date = excluded.effective_date,
  last_checked_at = excluded.last_checked_at,
  notes = excluded.notes;
