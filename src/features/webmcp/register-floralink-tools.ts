import { z } from "zod";

import {
  DevicePositionError,
  getDevicePosition,
} from "@/features/geolocation/get-device-position";
import {
  getDraftValidationSummary,
  stageSightingInputSchema,
  type StagedSightingReport,
} from "@/features/reports/report-contracts";
import {
  DraftConflictError,
  reportDraftStore,
} from "@/features/reports/report-draft-store";
import {
  getDeviceLocationToolInputSchema,
  searchTaxaToolInputSchema,
  verifyEcologicalRelevanceToolInputSchema,
  webMcpToolSchemas,
} from "@/features/webmcp/tool-contracts";

export type FloraLinkToolName = keyof typeof webMcpToolSchemas;

export interface FloraLinkToolDefinition extends WebMcpToolDefinition {
  name: FloraLinkToolName;
}

interface RegisterToolsOptions {
  modelContext: WebMcpModelContext;
  signal: AbortSignal;
}

function failure(code: string, message: string, extra: Record<string, unknown> = {}) {
  return { ok: false, error: { code, message, ...extra } };
}

function validationFailure(error: z.ZodError) {
  return failure("VALIDATION_ERROR", "The tool input is invalid.", {
    fieldErrors: error.flatten().fieldErrors,
  });
}

/**
 * Calls a FloraLink API route and always resolves to a structured envelope.
 * Tool handlers must never reject: an agent can recover from
 * `{ ok: false, error }`, but not from a thrown network or parse error
 * (for example a CDN's HTML 502 page).
 */
async function requestApi(input: string, init: RequestInit) {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return failure("REQUEST_ABORTED", "The tool call was cancelled.");
    }
    return failure("NETWORK_ERROR", "FloraLink could not be reached. Retry shortly.", {
      retryable: true,
    });
  }

  let body: Record<string, unknown>;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    return failure(
      "INVALID_RESPONSE",
      `FloraLink returned an unreadable response (HTTP ${response.status}).`,
      { retryable: response.status >= 500 },
    );
  }

  if (!response.ok) {
    return {
      ok: false,
      error:
        body.error ??
        { code: "REQUEST_FAILED", message: "The FloraLink request could not be completed." },
    };
  }
  return body;
}

/** The agent-safe view of a draft: no storage paths or auth-derived IDs. */
export function toAgentSafeDraft(draft: StagedSightingReport) {
  const { media, ...safeDraft } = draft;
  return { ...safeDraft, hasEvidencePhoto: media !== null };
}

/**
 * Builds FloraLink's five WebMCP tool definitions. Registration hands these to
 * `document.modelContext`, and the in-app demo calls the same `execute`
 * handlers, so the demo exercises exactly what a real agent would.
 */
export function createFloraLinkTools(): FloraLinkToolDefinition[] {
  return [
    {
      name: "search_taxa",
      description:
        "Search FloraLink's server-normalized iNaturalist taxonomy candidates. Results are external, untrusted reference data and this does not stage or submit a report.",
      inputSchema: webMcpToolSchemas.search_taxa.input,
      outputSchema: webMcpToolSchemas.search_taxa.output,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input, context) => {
        const parsed = searchTaxaToolInputSchema.safeParse(input);
        if (!parsed.success) return validationFailure(parsed.error);
        const params = new URLSearchParams({
          q: parsed.data.query,
          limit: String(parsed.data.limit),
        });
        if (parsed.data.location_hint) {
          params.set("lat", String(parsed.data.location_hint.latitude));
          params.set("lng", String(parsed.data.location_hint.longitude));
        }
        return requestApi(`/api/taxa/search?${params}`, { signal: context.signal });
      },
    },
    {
      name: "verify_ecological_relevance",
      description:
        "Verify taxonomy, nearby occurrence context, and authoritative regional status. This does not stage or submit a report and returns unknown when no authoritative regional record exists.",
      inputSchema: webMcpToolSchemas.verify_ecological_relevance.input,
      outputSchema: webMcpToolSchemas.verify_ecological_relevance.output,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input, context) => {
        const parsed = verifyEcologicalRelevanceToolInputSchema.safeParse(input);
        if (!parsed.success) return validationFailure(parsed.error);
        const request = parsed.data;
        return requestApi("/api/verification", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inaturalistTaxonId: request.inaturalist_taxon_id,
            scientificName: request.scientific_name,
            rawTaxonGuess: request.species_guess,
            jurisdiction: request.jurisdiction,
            location: request.location
              ? { mode: "point", ...request.location }
              : undefined,
          }),
          signal: context.signal,
        });
      },
    },
    {
      name: "get_device_location",
      description:
        "Use only after the user explicitly asks to use this device's location. The browser controls permission. Returns privacy-sensitive coordinates to the agent but does not stage or submit a report.",
      inputSchema: webMcpToolSchemas.get_device_location.input,
      outputSchema: webMcpToolSchemas.get_device_location.output,
      annotations: { readOnlyHint: true },
      execute: async (input) => {
        const parsed = getDeviceLocationToolInputSchema.safeParse(input);
        if (!parsed.success) return validationFailure(parsed.error);
        try {
          return { ok: true, data: await getDevicePosition() };
        } catch (error) {
          if (error instanceof DevicePositionError) {
            return failure(error.code, error.message);
          }
          return failure(
            "POSITION_UNAVAILABLE",
            "The browser could not determine the device location.",
          );
        }
      },
    },
    {
      name: "stage_sighting_report",
      description:
        "Stage a sighting in FloraLink's visible local review UI. This never uploads media, confirms, persists, or submits a report. A person must review it.",
      inputSchema: webMcpToolSchemas.stage_sighting_report.input,
      outputSchema: webMcpToolSchemas.stage_sighting_report.output,
      annotations: { readOnlyHint: false, untrustedContentHint: true },
      execute: (input) => {
        const parsed = stageSightingInputSchema.safeParse(input);
        if (!parsed.success) return validationFailure(parsed.error);
        try {
          const draft = reportDraftStore.getState().stageFromAgent(parsed.data);
          return {
            ok: true,
            stageId: draft.stageId,
            revision: draft.revision,
            missingOrUncertainFields: getDraftValidationSummary(draft),
            message: "Staged for human review. Not submitted.",
          };
        } catch (error) {
          if (error instanceof DraftConflictError) {
            return failure(error.code, error.message, {
              currentStageId: error.currentStageId,
            });
          }
          throw error;
        }
      },
    },
    {
      name: "get_staged_sighting",
      description:
        "Read the current safe local staged sighting after human edits. Includes untrusted user notes and never returns files, authentication data, or submission credentials.",
      inputSchema: webMcpToolSchemas.get_staged_sighting.input,
      outputSchema: webMcpToolSchemas.get_staged_sighting.output,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: () => {
        const draft = reportDraftStore.getState().draft;
        return {
          ok: true,
          draft: draft ? toAgentSafeDraft(draft) : null,
          missingOrUncertainFields: getDraftValidationSummary(draft),
        };
      },
    },
  ];
}

export async function registerFloraLinkTools({
  modelContext,
  signal,
}: RegisterToolsOptions) {
  for (const tool of createFloraLinkTools()) {
    signal.throwIfAborted();
    await modelContext.registerTool(tool, { signal });
  }
}
