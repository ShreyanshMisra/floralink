// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

vi.mock("@/features/auth/ensure-anonymous-auth", () => ({
  ensureAnonymousAuth: vi.fn().mockResolvedValue({ id: "11111111-1111-4111-8111-111111111111" }),
}));
vi.mock("@/features/media/storage", () => ({
  deleteStagedMedia: vi.fn().mockResolvedValue(undefined),
  uploadStagedMedia: vi.fn(),
}));

import { StagedReportCard } from "@/components/reports/staged-report-card";
import { ensureAnonymousAuth } from "@/features/auth/ensure-anonymous-auth";
import { deleteStagedMedia } from "@/features/media/storage";
import { reportDraftStore } from "@/features/reports/report-draft-store";

const taxon = {
  inaturalistTaxonId: "70057",
  scientificName: "Agrilus planipennis",
  commonName: "Emerald Ash Borer",
  rank: "species",
  matchScore: null,
  matchedName: "emerald ash borer",
  imageUrl: "https://inaturalist-open-data.s3.amazonaws.com/photos/1/medium.jpg",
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
  nearbyObservationCount: 4,
  nearbyRadiusKm: 50,
  warnings: ["A regional authority classifies this taxon as invasive."],
  sources: [],
};

const receipt = {
  receiptId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  reportId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  submittedAt: "2026-11-30T12:00:00.000Z",
  publicReport: {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    displayTaxonName: "Emerald Ash Borer",
    ecologicalStatus: "invasive",
    urgency: "priority",
    location: { mode: "point", latitude: 42.36, longitude: -71.06 },
    locationPrecisionLabel: "rounded point",
    observedAt: "2026-11-30T11:00:00.000Z",
    hasThumbnail: false,
    createdAt: "2026-11-30T12:00:00.000Z",
  },
};

let fetchSpy: MockInstance<typeof fetch>;

function stubFetch() {
  fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.startsWith("/api/taxa/search")) return Response.json({ ok: true, data: [taxon] });
    if (url === "/api/verification") return Response.json({ ok: true, data: verification });
    if (url === "/api/reports") return Response.json({ ok: true, data: receipt }, { status: 201 });
    throw new Error(`Unexpected request ${url}`);
  });
}

function openManualDraft() {
  act(() => {
    reportDraftStore.getState().stageFromHuman();
    reportDraftStore.getState().editFromHuman({
      location: {
        mode: "point",
        latitude: 42.3601,
        longitude: -71.0589,
        accuracyMeters: 12,
        source: "manual_pin",
      },
      observedAt: new Date(Date.now() - 3_600_000).toISOString(),
    });
  });
}

beforeEach(() => {
  vi.mocked(ensureAnonymousAuth).mockResolvedValue({
    id: "11111111-1111-4111-8111-111111111111",
  } as Awaited<ReturnType<typeof ensureAnonymousAuth>>);
  vi.mocked(deleteStagedMedia).mockResolvedValue(undefined);
  sessionStorage.clear();
  reportDraftStore.setState({
    hydrated: true,
    draft: null,
    reviewOpen: false,
    announcement: "",
    locationEditMode: "idle",
    locationEditAnchor: null,
  });
  stubFetch();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function selectEmeraldAshBorer(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole("combobox", { name: "Species guess" }), "emerald");
  await user.click(await screen.findByRole("option", { name: /Emerald Ash Borer/ }, { timeout: 2_000 }));
}

describe("StagedReportCard", () => {
  it("runs regional verification automatically when a person selects a species", async () => {
    const user = userEvent.setup();
    openManualDraft();
    render(<StagedReportCard />);

    await selectEmeraldAshBorer(user);

    const region = screen.getByRole("region", { name: "Regional status" });
    expect(await within(region).findByText("invasive")).toBeVisible();
    expect(within(region).getByText("priority urgency")).toBeVisible();
    const verificationCall = fetchSpy.mock.calls.find(([url]) => url === "/api/verification");
    expect(JSON.parse(String(verificationCall?.[1]?.body))).toMatchObject({
      inaturalistTaxonId: "70057",
      scientificName: "Agrilus planipennis",
      location: { mode: "point", latitude: 42.3601, longitude: -71.0589 },
    });
    expect(reportDraftStore.getState().draft?.verification?.verificationId).toBe(
      verification.verificationId,
    );
  });

  it("drops the old species' status when the selected match is cleared", async () => {
    const user = userEvent.setup();
    openManualDraft();
    render(<StagedReportCard />);
    await selectEmeraldAshBorer(user);
    await screen.findByText("priority urgency");

    await user.click(screen.getByRole("button", { name: "Clear selected match" }));
    expect(reportDraftStore.getState().draft?.verification).toBeNull();
    expect(screen.queryByText("priority urgency")).toBeNull();
  });

  it("submits the reviewed draft with an idempotency key and clears it", async () => {
    const user = userEvent.setup();
    const onSubmitted = vi.fn();
    openManualDraft();
    render(<StagedReportCard onSubmitted={onSubmitted} />);
    await selectEmeraldAshBorer(user);
    await screen.findByText("priority urgency");
    const { stageId, revision } = reportDraftStore.getState().draft!;

    await user.click(screen.getByLabelText(/I reviewed this information/));
    const confirm = screen.getByRole("button", { name: "Confirm sighting" });
    await waitFor(() => expect(confirm).toBeEnabled());
    await user.click(confirm);

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledOnce());
    const submitCall = fetchSpy.mock.calls.find(([url]) => url === "/api/reports");
    const headers = submitCall?.[1]?.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe(`${stageId}:${revision}`);
    expect(JSON.parse(String(submitCall?.[1]?.body))).toMatchObject({
      humanAcknowledged: true,
      verificationId: verification.verificationId,
      taxon: { inaturalistTaxonId: "70057" },
    });
    expect(reportDraftStore.getState().draft).toBeNull();
  });

  it("keeps confirmation disabled until the person acknowledges the review", async () => {
    openManualDraft();
    render(<StagedReportCard />);
    await screen.findByRole("heading", { name: "Validation summary" });
    expect(screen.getByRole("button", { name: "Confirm sighting" })).toBeDisabled();
  });

  it("removes staged media when the draft is discarded", async () => {
    const user = userEvent.setup();
    openManualDraft();
    const media = {
      storagePath: "11111111-1111-4111-8111-111111111111/stage/photo.jpg",
      mimeType: "image/jpeg" as const,
      sizeBytes: 1024,
      width: 100,
      height: 100,
    };
    act(() => reportDraftStore.getState().editFromHuman({ media }));
    render(<StagedReportCard />);

    await user.click(screen.getByRole("button", { name: "Discard draft" }));
    await waitFor(() => expect(reportDraftStore.getState().draft).toBeNull());
    expect(deleteStagedMedia).toHaveBeenCalledWith(media);
  });

  it("frees the map while picking a location and cancels with Escape", async () => {
    const user = userEvent.setup();
    openManualDraft();
    render(<StagedReportCard />);
    const dialog = screen.getByRole("dialog", { name: "Review sighting" });

    await user.click(screen.getByRole("button", { name: "Drop a pin" }));
    expect(dialog).toHaveAttribute("data-location-editing", "true");
    expect(dialog).toHaveAttribute("aria-modal", "false");
    expect(screen.getByText("Tap the map to drop a pin.")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(reportDraftStore.getState().locationEditMode).toBe("idle");
    expect(reportDraftStore.getState().reviewOpen).toBe(true);
  });

  it("only references rendered error descriptions on the confirm button", async () => {
    openManualDraft();
    render(<StagedReportCard />);
    await screen.findByRole("heading", { name: "Validation summary" });
    expect(screen.getByRole("button", { name: "Confirm sighting" })).toHaveAttribute(
      "aria-describedby",
      "confirmation-help",
    );
  });
});
