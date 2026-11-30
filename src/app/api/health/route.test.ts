import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ error: null as { message: string } | null }));

vi.mock("@/lib/supabase-server", () => ({
  createServerSupabaseClient: async () => ({
    from: () => ({
      select: () => ({ limit: async () => ({ data: [], error: state.error }) }),
    }),
  }),
}));

import { GET } from "@/app/api/health/route";

beforeEach(() => {
  state.error = null;
});

describe("GET /api/health", () => {
  it("reports readiness when the database answers", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect((await response.json()).data.readiness).toEqual({ application: true, database: true });
  });

  it("returns a retryable 503 without leaking the database error", async () => {
    state.error = { message: "connection refused to 10.0.0.5" };
    const response = await GET();
    const body = await response.json();
    expect(response.status).toBe(503);
    expect(body.error).toMatchObject({ code: "DATABASE_UNAVAILABLE", retryable: true });
    expect(JSON.stringify(body)).not.toContain("10.0.0.5");
  });
});
