import { beforeEach, describe, expect, it } from "vitest";

import {
  checkRateLimit,
  clientKeyFromRequest,
  MAX_TRACKED_KEYS,
  resetRateLimits,
} from "./rate-limit";

const policy = { name: "test", limit: 2, windowMs: 1_000 };

describe("checkRateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("allows requests up to the limit, then blocks with a retry hint", () => {
    expect(checkRateLimit(policy, "a", 0).allowed).toBe(true);
    expect(checkRateLimit(policy, "a", 100).allowed).toBe(true);
    const blocked = checkRateLimit(policy, "a", 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(1);
  });

  it("tracks clients and policies independently", () => {
    checkRateLimit(policy, "a", 0);
    checkRateLimit(policy, "a", 0);
    expect(checkRateLimit(policy, "b", 0).allowed).toBe(true);
    expect(checkRateLimit({ ...policy, name: "other" }, "a", 0).allowed).toBe(true);
  });

  it("starts a fresh window after the previous one expires", () => {
    checkRateLimit(policy, "a", 0);
    checkRateLimit(policy, "a", 0);
    expect(checkRateLimit(policy, "a", 1_000).allowed).toBe(true);
  });

  it("evicts the oldest live bucket when every tracked key is unexpired", () => {
    const longPolicy = { name: "flood", limit: 1, windowMs: 60_000 };
    checkRateLimit(longPolicy, "first", 0);
    for (let index = 1; index < MAX_TRACKED_KEYS; index += 1) {
      checkRateLimit(longPolicy, `spoofed-${index}`, 0);
    }
    // The map is full of live buckets; the next new key forces eviction of
    // the oldest one, so "first" gets a fresh window instead of staying blocked.
    checkRateLimit(longPolicy, "newcomer", 1);
    expect(checkRateLimit(longPolicy, "first", 2).allowed).toBe(true);
  });
});

describe("clientKeyFromRequest", () => {
  it("prefers the platform-set Vercel and real-IP headers over x-forwarded-for", () => {
    const vercel = new Request("http://localhost", {
      headers: {
        "x-forwarded-for": "198.51.100.7, 203.0.113.5",
        "x-real-ip": "203.0.113.9",
        "x-vercel-forwarded-for": "203.0.113.5",
      },
    });
    expect(clientKeyFromRequest(vercel)).toBe("203.0.113.5");
    const realIp = new Request("http://localhost", {
      headers: { "x-forwarded-for": "198.51.100.7", "x-real-ip": "203.0.113.9" },
    });
    expect(clientKeyFromRequest(realIp)).toBe("203.0.113.9");
  });

  it("falls back to the first forwarded address", () => {
    const request = new Request("http://localhost", {
      headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
    });
    expect(clientKeyFromRequest(request)).toBe("203.0.113.5");
  });

  it("falls back to a shared key when no address is present", () => {
    expect(clientKeyFromRequest(new Request("http://localhost"))).toBe("unknown");
  });
});
