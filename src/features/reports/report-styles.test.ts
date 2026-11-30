import { describe, expect, it } from "vitest";

import type { PublicReport } from "@/features/reports/public-reports";
import {
  countReportsByUrgency,
  filterReportsByUrgency,
  URGENCY_ORDER,
  urgencyMarkerSvg,
  urgencyStyles,
} from "@/features/reports/report-styles";

function report(id: string, urgency: PublicReport["urgency"]): PublicReport {
  return {
    id,
    displayTaxonName: id,
    ecologicalStatus: "unknown",
    urgency,
    location: { mode: "point", latitude: 42.36, longitude: -71.06 },
    locationPrecisionLabel: "rounded point",
    observedAt: "2026-11-01T12:00:00Z",
    hasThumbnail: false,
    createdAt: "2026-11-01T12:00:00Z",
  };
}

const reports = [report("a", "priority"), report("b", "routine"), report("c", "priority")];

describe("report styles", () => {
  it("gives every urgency a distinct colour and shape", () => {
    const shapes = new Set(URGENCY_ORDER.map((urgency) => urgencyStyles[urgency].shape));
    const fills = new Set(URGENCY_ORDER.map((urgency) => urgencyStyles[urgency].fill));
    expect(shapes.size).toBe(URGENCY_ORDER.length);
    expect(fills.size).toBe(URGENCY_ORDER.length);
  });

  it("renders marker SVG containing only static styling", () => {
    const svg = urgencyMarkerSvg("priority", 20);
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('width="20"');
    expect(svg).toContain(urgencyStyles.priority.fill);
  });

  it("filters and counts reports by urgency", () => {
    expect(filterReportsByUrgency(reports, new Set(["priority"])).map((r) => r.id)).toEqual(["a", "c"]);
    expect(filterReportsByUrgency(reports, new Set())).toEqual([]);
    expect(countReportsByUrgency(reports)).toEqual({ priority: 2, review: 0, routine: 1, unknown: 0 });
  });
});
