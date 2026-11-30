import type { DemoScenario } from "@/features/demo/demo-scenarios";
import type { TaxonCandidate } from "@/features/taxonomy/contracts";
import type { EcologicalVerification } from "@/features/verification/contracts";
import {
  createFloraLinkTools,
  type FloraLinkToolDefinition,
  type FloraLinkToolName,
} from "@/features/webmcp/register-floralink-tools";

export interface DemoToolCall {
  id: number;
  tool: FloraLinkToolName;
  args: unknown;
  result?: unknown;
  status: "running" | "ok" | "error";
  durationMs?: number;
  /** The scripted agent's reasoning for making this call. */
  rationale: string;
}

export type DemoEvent =
  | { type: "thought"; text: string }
  | { type: "call"; call: DemoToolCall }
  | { type: "finished"; outcome: "staged" | "blocked" | "failed"; message: string };

export interface RunAgentDemoOptions {
  scenario: DemoScenario;
  onEvent: (event: DemoEvent) => void;
  signal: AbortSignal;
  /** Pause between steps so a person can follow along. */
  stepDelayMs?: number;
  tools?: FloraLinkToolDefinition[];
  now?: () => Date;
}

function isOk(result: unknown): result is { ok: true } & Record<string, unknown> {
  return Boolean(result && typeof result === "object" && (result as { ok?: unknown }).ok === true);
}

function errorMessage(result: unknown) {
  const error = (result as { error?: { message?: unknown } } | null)?.error;
  return typeof error?.message === "string" ? error.message : "The tool call failed.";
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (ms <= 0) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/**
 * A scripted stand-in for a browsing agent. It invokes FloraLink's real WebMCP
 * tool handlers (the same definitions registered with document.modelContext)
 * against the live API routes, then stops at the human-confirmation boundary:
 * no tool can submit, so neither can the demo.
 */
export async function runAgentDemo({
  scenario,
  onEvent,
  signal,
  stepDelayMs = 650,
  tools = createFloraLinkTools(),
  now = () => new Date(),
}: RunAgentDemoOptions) {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  let nextId = 1;

  async function call(tool: FloraLinkToolName, args: unknown, rationale: string) {
    const definition = byName.get(tool);
    if (!definition) throw new Error(`Tool ${tool} is not available.`);
    const entry: DemoToolCall = { id: nextId++, tool, args, status: "running", rationale };
    onEvent({ type: "call", call: { ...entry } });
    const startedAt = performance.now();
    const result = await definition.execute(args, { signal });
    signal.throwIfAborted();
    const settled: DemoToolCall = {
      ...entry,
      result,
      status: isOk(result) ? "ok" : "error",
      durationMs: Math.round(performance.now() - startedAt),
    };
    onEvent({ type: "call", call: settled });
    await wait(stepDelayMs, signal);
    return result;
  }

  onEvent({ type: "thought", text: scenario.hypothesis });
  await wait(stepDelayMs, signal);

  const current = (await call(
    "get_staged_sighting",
    {},
    "Read the live interface first so I never overwrite a person's draft.",
  )) as { draft: unknown };
  if (current.draft) {
    onEvent({
      type: "finished",
      outcome: "blocked",
      message:
        "A draft is already open. A well-behaved agent will not overwrite it, so submit or discard that draft and run the demo again.",
    });
    return;
  }

  const search = await call(
    "search_taxa",
    {
      query: scenario.searchQuery,
      limit: 3,
      ...(scenario.locationHint ? { location_hint: scenario.locationHint } : {}),
    },
    `Resolve my guess "${scenario.searchQuery}" to a canonical iNaturalist taxon.`,
  );
  if (!isOk(search) || !Array.isArray(search.data) || search.data.length === 0) {
    onEvent({
      type: "finished",
      outcome: "failed",
      message: `Taxonomy lookup failed: ${errorMessage(search)} A real agent would stage the raw guess instead of inventing a species.`,
    });
    return;
  }
  const taxon = search.data[0] as TaxonCandidate;
  onEvent({
    type: "thought",
    text: `Top candidate: ${taxon.commonName ?? taxon.scientificName} (${taxon.scientificName}, iNaturalist ${taxon.inaturalistTaxonId}).`,
  });

  const verificationResult = await call(
    "verify_ecological_relevance",
    {
      inaturalist_taxon_id: taxon.inaturalistTaxonId,
      scientific_name: taxon.scientificName,
      jurisdiction: "US-MA",
      ...(scenario.locationHint ? { location: scenario.locationHint } : {}),
    },
    "Check Massachusetts authority records and nearby occurrence context.",
  );
  const verification = isOk(verificationResult)
    ? (verificationResult.data as EcologicalVerification)
    : null;
  onEvent({
    type: "thought",
    text: verification
      ? `Regional status: ${verification.ecologicalStatus.replaceAll("_", " ")}, ${verification.urgency} urgency.`
      : "Verification is unavailable, so I will stage the sighting as unverified rather than guess a status.",
  });

  const observedAt = new Date(now().getTime() - scenario.observedHoursAgo * 3_600_000);
  const staged = await call(
    "stage_sighting_report",
    {
      raw_taxon_guess: taxon.commonName ?? taxon.scientificName,
      taxon,
      identification_confidence: scenario.identificationConfidence,
      location: scenario.location,
      observed_at: observedAt.toISOString(),
      host_status: scenario.hostStatus,
      notes: scenario.notes,
      agent_evidence_summary: scenario.evidenceSummary,
      ...(verification
        ? { verification_id: verification.verificationId, verification }
        : {}),
    },
    "Stage the structured draft in the visible review UI for a person to check.",
  );
  if (!isOk(staged)) {
    onEvent({ type: "finished", outcome: "failed", message: `Staging failed: ${errorMessage(staged)}` });
    return;
  }

  const missing = Array.isArray(staged.missingOrUncertainFields)
    ? (staged.missingOrUncertainFields as string[])
    : [];
  onEvent({
    type: "finished",
    outcome: "staged",
    message:
      missing.length > 0
        ? `Stopped at the human boundary. Before anyone can submit, a person must fix: ${missing.join(" ")}`
        : "Stopped at the human boundary. The agent has no submit tool: review the draft, add a photo if you like, and confirm it yourself.",
  });
}
