import type { StagedSightingReport } from "@/features/reports/report-contracts";
import type { TaxonCandidate } from "@/features/taxonomy/contracts";
import {
  ecologicalVerificationSchema,
  type EcologicalVerification,
} from "@/features/verification/contracts";

export class VerificationRequestError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
    this.name = "VerificationRequestError";
  }
}

/**
 * Runs the same server-side regional verification the agent tool uses, for a
 * taxon a person selected in the review card.
 */
export async function requestRegionalVerification(
  taxon: TaxonCandidate,
  draft: Pick<StagedSightingReport, "location" | "hostStatus" | "identificationConfidence">,
  signal?: AbortSignal,
): Promise<EcologicalVerification> {
  const location =
    draft.location.mode === "point"
      ? { mode: "point", latitude: draft.location.latitude, longitude: draft.location.longitude }
      : draft.location.mode === "bounding_box"
        ? {
            mode: "bounding_box",
            south: draft.location.south,
            west: draft.location.west,
            north: draft.location.north,
            east: draft.location.east,
          }
        : undefined;

  let response: Response;
  try {
    response = await fetch("/api/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inaturalistTaxonId: taxon.inaturalistTaxonId,
        scientificName: taxon.scientificName,
        location,
        hostStatus: draft.hostStatus,
        identificationConfidence: draft.identificationConfidence,
      }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new VerificationRequestError("The regional status check could not reach FloraLink.", true);
  }

  const body = (await response.json().catch(() => null)) as
    | { ok: true; data: unknown }
    | { ok: false; error?: { message?: string; retryable?: boolean } }
    | null;
  if (!response.ok || !body?.ok) {
    const error = body && !body.ok ? body.error : undefined;
    throw new VerificationRequestError(
      error?.message ?? "The regional status check failed.",
      error?.retryable ?? response.status >= 500,
    );
  }
  const parsed = ecologicalVerificationSchema.safeParse(body.data);
  if (!parsed.success) {
    throw new VerificationRequestError("The regional status response could not be verified.", true);
  }
  return parsed.data;
}
