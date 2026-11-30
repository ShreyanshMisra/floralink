// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { demoScenarios } from "@/features/demo/demo-scenarios";
import { runAgentDemo, type DemoEvent } from "@/features/demo/run-agent-demo";
import { reportDraftStore } from "@/features/reports/report-draft-store";

const taxon = {
  inaturalistTaxonId: "70057",
  scientificName: "Agrilus planipennis",
  commonName: "Emerald Ash Borer",
  rank: "species",
  matchScore: null,
  matchedName: "emerald ash borer",
  imageUrl: null,
  sourceUrl: "https://www.inaturalist.org/taxa/70057",
};

const verification = {
  verificationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  state: "verified",
  taxon,
  jurisdiction: "US-MA",
  ecologicalStatus: "invasive",
  sensitivityLevel: "rounded_public",
  urgency: "priority",
  nearbyObservationCount: 12,
  nearbyRadiusKm: 50,
  warnings: [],
  sources: [],
};

function stubApi({ verificationOk = true } = {}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.startsWith("/api/taxa/search")) {
      return Response.json({ ok: true, data: [taxon] });
    }
    if (url === "/api/verification") {
      return verificationOk
        ? Response.json({ ok: true, data: verification })
        : Response.json(
            { ok: false, error: { code: "UPSTREAM_UNAVAILABLE", message: "down" } },
            { status: 503 },
          );
    }
    throw new Error(`Unexpected request ${url}`);
  });
}

async function run(scenario = demoScenarios[0]) {
  const events: DemoEvent[] = [];
  await runAgentDemo({
    scenario,
    stepDelayMs: 0,
    signal: new AbortController().signal,
    onEvent: (event) => events.push(event),
    now: () => new Date("2026-11-30T15:00:00Z"),
  });
  return events;
}

beforeEach(() => {
  sessionStorage.clear();
  reportDraftStore.setState({
    hydrated: true,
    draft: null,
    reviewOpen: false,
    announcement: "",
    locationEditMode: "idle",
    locationEditAnchor: null,
  });
});
afterEach(() => vi.restoreAllMocks());

describe("runAgentDemo", () => {
  it("runs the real tool chain and stops at the human boundary", async () => {
    stubApi();
    const events = await run();

    const settled = events.filter(
      (event): event is Extract<DemoEvent, { type: "call" }> =>
        event.type === "call" && event.call.status !== "running",
    );
    expect(settled.map((event) => event.call.tool)).toEqual([
      "get_staged_sighting",
      "search_taxa",
      "verify_ecological_relevance",
      "stage_sighting_report",
    ]);
    expect(settled.every((event) => event.call.status === "ok")).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: "finished", outcome: "staged" });

    const draft = reportDraftStore.getState().draft;
    expect(draft).toMatchObject({
      stagedBy: "webmcp",
      lastEditedBy: "agent",
      taxon: { inaturalistTaxonId: "70057" },
      verification: { verificationId: verification.verificationId },
      location: { mode: "bounding_box", source: "agent_supplied" },
      observedAt: "2026-11-30T12:00:00.000Z",
    });
    expect(reportDraftStore.getState().reviewOpen).toBe(true);
  });

  it("never overwrites a draft a person already has open", async () => {
    const fetchSpy = stubApi();
    reportDraftStore.getState().stageFromHuman();
    const before = reportDraftStore.getState().draft;

    const events = await run();
    expect(events.at(-1)).toMatchObject({ type: "finished", outcome: "blocked" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(reportDraftStore.getState().draft).toEqual(before);
  });

  it("stages an unverified draft when verification is unavailable", async () => {
    stubApi({ verificationOk: false });
    const events = await run();
    expect(events.at(-1)).toMatchObject({ type: "finished", outcome: "staged" });
    expect(reportDraftStore.getState().draft?.verification).toBeNull();
  });

  it("leaves a vague location unresolved and reports what the person must fix", async () => {
    stubApi();
    const knotweed = demoScenarios.find((scenario) => scenario.id === "japanese-knotweed")!;
    const events = await run(knotweed);
    expect(reportDraftStore.getState().draft?.location.mode).toBe("unresolved");
    const finish = events.at(-1);
    expect(finish).toMatchObject({ type: "finished", outcome: "staged" });
    expect(finish && "message" in finish ? finish.message : "").toContain(
      "Location must be resolved",
    );
  });

  it("ships demo scenarios that satisfy the stage tool contract", async () => {
    for (const scenario of demoScenarios) {
      sessionStorage.clear();
      reportDraftStore.setState({ draft: null });
      stubApi();
      const events = await run(scenario);
      expect(events.at(-1), scenario.id).toMatchObject({ outcome: "staged" });
      vi.restoreAllMocks();
    }
  });
});
