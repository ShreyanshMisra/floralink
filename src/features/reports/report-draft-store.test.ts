// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";

import {
  DraftConflictError,
  reportDraftStore,
} from "@/features/reports/report-draft-store";

const baseInput = {
  raw_taxon_guess: "Emerald ash borer",
  location: {
    mode: "point" as const,
    latitude: 42.36,
    longitude: -71.06,
    accuracyMeters: null,
    source: "agent_supplied" as const,
  },
  observed_at: "2026-08-31T12:00:00Z",
  host_status: "damaged" as const,
  notes: "Bark damage",
};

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

const eabTaxon = {
  inaturalistTaxonId: "70057",
  scientificName: "Agrilus planipennis",
  commonName: "Emerald Ash Borer",
  rank: "species",
  matchScore: null,
  matchedName: "emerald ash borer",
  imageUrl: null,
  sourceUrl: "https://www.inaturalist.org/taxa/70057",
};

const eabVerification = {
  verificationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  state: "verified" as const,
  taxon: eabTaxon,
  jurisdiction: "US-MA",
  ecologicalStatus: "invasive" as const,
  sensitivityLevel: "rounded_public" as const,
  urgency: "priority" as const,
  nearbyObservationCount: null,
  nearbyRadiusKm: null,
  warnings: [],
  sources: [],
};

describe("reportDraftStore", () => {
  it("increments revisions and marks human edits", () => {
    const staged = reportDraftStore.getState().stageFromAgent(baseInput);
    expect(staged.revision).toBe(1);
    expect(reportDraftStore.getState().announcement).toBe(
      "Sighting staged for review",
    );

    reportDraftStore.getState().editFromHuman({ notes: "Edited note" });
    expect(reportDraftStore.getState().draft).toMatchObject({
      revision: 2,
      lastEditedBy: "human",
      notes: "Edited note",
    });
  });

  it("rejects a stale agent update after a human edit", () => {
    const staged = reportDraftStore.getState().stageFromAgent(baseInput);
    reportDraftStore.getState().editFromHuman({ hostStatus: "dead" });

    expect(() =>
      reportDraftStore.getState().stageFromAgent({
        ...baseInput,
        expected_stage_id: staged.stageId,
        expected_revision: 1,
      }),
    ).toThrow(DraftConflictError);
    expect(reportDraftStore.getState().draft?.hostStatus).toBe("dead");
  });

  it("accepts an agent update at the current human-edited revision", () => {
    const staged = reportDraftStore.getState().stageFromAgent(baseInput);
    reportDraftStore.getState().editFromHuman({ notes: "Human evidence" });
    const updated = reportDraftStore.getState().stageFromAgent({
      ...baseInput,
      notes: "Agent incorporated edit",
      expected_stage_id: staged.stageId,
      expected_revision: 2,
    });

    expect(updated).toMatchObject({
      stageId: staged.stageId,
      revision: 3,
      lastEditedBy: "agent",
    });
  });

  it("drops a verification when the human clears the selected taxon", () => {
    reportDraftStore.getState().stageFromAgent({
      ...baseInput,
      taxon: eabTaxon,
      verification_id: eabVerification.verificationId,
      verification: eabVerification,
    });
    reportDraftStore.getState().editFromHuman({ taxon: null });
    expect(reportDraftStore.getState().draft?.verification).toBeNull();
  });

  it("keeps a verification when an unrelated field changes", () => {
    reportDraftStore.getState().stageFromAgent({
      ...baseInput,
      taxon: eabTaxon,
      verification_id: eabVerification.verificationId,
      verification: eabVerification,
    });
    reportDraftStore.getState().editFromHuman({ notes: "More detail" });
    expect(reportDraftStore.getState().draft?.verification?.verificationId).toBe(
      eabVerification.verificationId,
    );
  });

  it("fills the taxon from an agent verification when the agent omitted it", () => {
    const staged = reportDraftStore.getState().stageFromAgent({
      ...baseInput,
      verification_id: eabVerification.verificationId,
      verification: eabVerification,
    });
    expect(staged.taxon?.inaturalistTaxonId).toBe("70057");
  });

  it("requires a fresh approximate-area acknowledgement for each new area", () => {
    reportDraftStore.getState().stageFromAgent(baseInput);
    const store = reportDraftStore.getState();
    store.setLocationEditMode("bounding_box");
    reportDraftStore.getState().handleMapLocationClick(42.3, -71.2);
    reportDraftStore.getState().handleMapLocationClick(42.4, -71.1);
    reportDraftStore.getState().editFromHuman({ acknowledgedApproximateLocation: true });
    expect(reportDraftStore.getState().draft?.acknowledgedApproximateLocation).toBe(true);

    reportDraftStore.getState().setLocationEditMode("bounding_box");
    reportDraftStore.getState().handleMapLocationClick(42.31, -71.21);
    reportDraftStore.getState().handleMapLocationClick(42.41, -71.11);
    expect(reportDraftStore.getState().draft?.location.mode).toBe("bounding_box");
    expect(reportDraftStore.getState().draft?.acknowledgedApproximateLocation).toBe(false);
  });
});
