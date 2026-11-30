import { randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  checkRateLimit,
  clientKeyFromRequest,
  rateLimitedResponse,
  rateLimitPolicies,
} from "@/lib/rate-limit";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createServiceSupabaseClient } from "@/lib/supabase-service";

const idSchema = z.string().uuid();
const PUBLIC_STATUSES = new Set(["submitted", "under_review", "verified"]);
const SIGNED_URL_TTL_SECONDS = 300;

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Responses vary by session cookie and owner responses carry exact coordinates
// and signed media URLs, so nothing from this route may be stored by a cache.
const NO_STORE = { "Cache-Control": "private, no-store", Vary: "Cookie" };

type GeoJson =
  | { type: "Point"; coordinates: [number, number] }
  | { type: "Polygon"; coordinates: [number, number][][] }
  | null;

function locationFromGeoJson(geometry: GeoJson) {
  if (geometry?.type === "Point") {
    return {
      mode: "point" as const,
      latitude: geometry.coordinates[1],
      longitude: geometry.coordinates[0],
    };
  }
  if (geometry?.type === "Polygon") {
    const coordinates = geometry.coordinates.flat();
    const longitudes = coordinates.map(([longitude]) => longitude);
    const latitudes = coordinates.map(([, latitude]) => latitude);
    return {
      mode: "bounding_box" as const,
      south: Math.min(...latitudes),
      west: Math.min(...longitudes),
      north: Math.max(...latitudes),
      east: Math.max(...longitudes),
    };
  }
  return null;
}

function notFound(requestId: string) {
  return NextResponse.json(
    { ok: false, error: { code: "REPORT_NOT_FOUND", message: "The report is unavailable.", retryable: false }, requestId },
    { status: 404, headers: NO_STORE },
  );
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = randomUUID();

  const rateLimit = checkRateLimit(
    rateLimitPolicies.reportDetail,
    clientKeyFromRequest(request),
  );
  if (!rateLimit.allowed) return rateLimitedResponse(requestId, rateLimit);

  const parsedId = idSchema.safeParse((await context.params).id);
  if (!parsedId.success) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_REPORT_ID", message: "Provide a valid report ID.", retryable: false }, requestId },
      { status: 400, headers: NO_STORE },
    );
  }

  const sessionClient = await createServerSupabaseClient();
  const { data: authData } = await sessionClient.auth.getUser();
  const service = createServiceSupabaseClient();
  const { data: report, error } = await service
    .from("reports")
    .select("id, reporter_id, status, raw_taxon_guess, scientific_name, common_name, taxon_rank, inaturalist_taxon_id, identification_confidence, observed_at, location_mode, location_source, accuracy_meters, rough_location_text, host_status, notes, agent_evidence_summary, ecological_status, sensitivity_level, urgency, verification_id, human_confirmed_at, created_at")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (error || !report) return notFound(requestId);

  const isOwner = Boolean(authData.user && authData.user.id === report.reporter_id);
  const publiclyVisible =
    PUBLIC_STATUSES.has(report.status) && report.sensitivity_level === "rounded_public";
  if (!isOwner && !publiclyVisible) return notFound(requestId);

  const { data: media } = await service
    .from("report_media")
    .select("storage_path, mime_type, width, height")
    .eq("report_id", report.id)
    .maybeSingle();

  const base = {
    id: report.id,
    displayTaxonName: report.common_name ?? report.scientific_name ?? report.raw_taxon_guess,
    ecologicalStatus: report.ecological_status,
    urgency: report.urgency,
    observedAt: report.observed_at,
    locationPrecisionLabel: report.location_mode === "point" ? "rounded point" : "approximate area",
    hasEvidencePhoto: Boolean(media),
    createdAt: report.created_at,
  };

  if (!isOwner) {
    // Coordinates are coarsened inside Postgres. Evidence photos are private:
    // non-owners learn only whether one exists, never a URL to it.
    const { data: geoJson } = await service.rpc("report_public_location_geojson", {
      report_uuid: report.id,
    });
    return NextResponse.json(
      {
        ok: true,
        data: { ...base, ownerView: false, media: null, location: locationFromGeoJson(geoJson as GeoJson) },
        requestId,
      },
      { headers: NO_STORE },
    );
  }

  let mediaUrl: string | null = null;
  if (media) {
    const { data: signed } = await service.storage
      .from("sighting-media")
      .createSignedUrl(media.storage_path, SIGNED_URL_TTL_SECONDS);
    mediaUrl = signed?.signedUrl ?? null;
  }
  const { data: geoJson } = await service.rpc("report_location_geojson", {
    report_uuid: report.id,
  });

  return NextResponse.json(
    {
      ok: true,
      data: {
        ...base,
        ownerView: true,
        location: locationFromGeoJson(geoJson as GeoJson),
        media: media
          ? { url: mediaUrl, mimeType: media.mime_type, width: media.width, height: media.height, expiresInSeconds: SIGNED_URL_TTL_SECONDS }
          : null,
        rawTaxonGuess: report.raw_taxon_guess,
        scientificName: report.scientific_name,
        commonName: report.common_name,
        taxonRank: report.taxon_rank,
        inaturalistTaxonId: report.inaturalist_taxon_id,
        identificationConfidence: report.identification_confidence,
        locationSource: report.location_source,
        accuracyMeters: report.accuracy_meters,
        roughLocationText: report.rough_location_text,
        hostStatus: report.host_status,
        notes: report.notes,
        agentEvidenceSummary: report.agent_evidence_summary,
        verificationId: report.verification_id,
        humanConfirmedAt: report.human_confirmed_at,
      },
      requestId,
    },
    { headers: NO_STORE },
  );
}
