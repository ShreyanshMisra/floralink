import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ownerId = "11111111-1111-4111-8111-111111111111";
const reportId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const state = vi.hoisted(() => ({
  sessionUserId: null as string | null,
  report: null as Record<string, unknown> | null,
  media: null as Record<string, unknown> | null,
  rpcCalls: [] as string[],
  createSignedUrl: vi.fn(async () => ({
    data: { signedUrl: "https://example.supabase.co/storage/v1/object/sign/secret" },
    error: null,
  })),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/supabase-server", () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      getUser: async () => ({
        data: { user: state.sessionUserId ? { id: state.sessionUserId } : null },
        error: null,
      }),
    },
  }),
}));

vi.mock("@/lib/supabase-service", () => ({
  createServiceSupabaseClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "reports" ? state.report : state.media,
            error: null,
          }),
        }),
      }),
    }),
    storage: { from: () => ({ createSignedUrl: state.createSignedUrl }) },
    rpc: async (name: string) => {
      state.rpcCalls.push(name);
      return name === "report_location_geojson"
        ? { data: { type: "Point", coordinates: [-71.123456, 42.654321] }, error: null }
        : { data: { type: "Point", coordinates: [-71.12, 42.65] }, error: null };
    },
  }),
}));

import { GET } from "@/app/api/reports/[id]/route";
import { resetRateLimits } from "@/lib/rate-limit";

function baseReport(overrides: Record<string, unknown> = {}) {
  return {
    id: reportId,
    reporter_id: ownerId,
    status: "submitted",
    raw_taxon_guess: "Emerald ash borer",
    scientific_name: "Agrilus planipennis",
    common_name: "Emerald ash borer",
    location_mode: "point",
    ecological_status: "invasive",
    sensitivity_level: "rounded_public",
    urgency: "priority",
    observed_at: "2026-11-29T12:00:00.000Z",
    created_at: "2026-11-29T12:05:00.000Z",
    notes: "exact owner notes",
    ...overrides,
  };
}

async function get(id = reportId) {
  return GET(new NextRequest(`http://localhost/api/reports/${id}`), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  resetRateLimits();
  state.sessionUserId = null;
  state.report = baseReport();
  state.media = { storage_path: `${ownerId}/stage/photo.jpg`, mime_type: "image/jpeg", width: 800, height: 600 };
  state.rpcCalls = [];
  state.createSignedUrl.mockClear();
});

describe("GET /api/reports/[id]", () => {
  it("never mints a signed media URL for a non-owner", async () => {
    const response = await get();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.data.ownerView).toBe(false);
    expect(body.data.media).toBeNull();
    expect(body.data.hasEvidencePhoto).toBe(true);
    expect(state.createSignedUrl).not.toHaveBeenCalled();
    expect(JSON.stringify(body)).not.toContain("sign/secret");
  });

  it("gives non-owners only database-coarsened coordinates and no private fields", async () => {
    const body = await (await get()).json();
    expect(state.rpcCalls).toEqual(["report_public_location_geojson"]);
    expect(body.data.location).toEqual({ mode: "point", latitude: 42.65, longitude: -71.12 });
    expect(body.data.notes).toBeUndefined();
  });

  it("returns the exact location and a signed photo URL to the owner", async () => {
    state.sessionUserId = ownerId;
    const body = await (await get()).json();
    expect(body.data.ownerView).toBe(true);
    expect(body.data.location).toEqual({ mode: "point", latitude: 42.654321, longitude: -71.123456 });
    expect(body.data.media.url).toContain("sign/secret");
    expect(state.createSignedUrl).toHaveBeenCalledOnce();
  });

  it("marks every response private and uncacheable", async () => {
    expect((await get()).headers.get("Cache-Control")).toBe("private, no-store");
    state.sessionUserId = ownerId;
    expect((await get()).headers.get("Cache-Control")).toBe("private, no-store");
    expect((await get("not-a-uuid")).headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("hides private-sensitivity reports from non-owners", async () => {
    state.report = baseReport({ sensitivity_level: "private" });
    expect((await get()).status).toBe(404);
    state.sessionUserId = ownerId;
    expect((await get()).status).toBe(200);
  });

  it("hides rejected reports from non-owners", async () => {
    state.report = baseReport({ status: "rejected" });
    expect((await get()).status).toBe(404);
  });

  it("rate limits repeated lookups", async () => {
    let response: Response | undefined;
    for (let attempt = 0; attempt < 61; attempt += 1) response = await get();
    expect(response?.status).toBe(429);
  });
});
