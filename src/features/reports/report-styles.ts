import type { PublicReport } from "@/features/reports/public-reports";

export type Urgency = PublicReport["urgency"];

export const URGENCY_ORDER: Urgency[] = ["priority", "review", "routine", "unknown"];

interface UrgencyStyle {
  label: string;
  description: string;
  color: string;
  fill: string;
  /** Shape is redundant with colour so the legend works without colour vision. */
  shape: "diamond" | "square" | "circle" | "ring";
}

export const urgencyStyles: Record<Urgency, UrgencyStyle> = {
  priority: {
    label: "Priority",
    description: "Invasive or regulated invasive",
    color: "#9f1d1d",
    fill: "#d92d20",
    shape: "diamond",
  },
  review: {
    label: "Review",
    description: "Introduced or protected",
    color: "#8a4a0b",
    fill: "#f79009",
    shape: "square",
  },
  routine: {
    label: "Routine",
    description: "Native or common",
    color: "#14532d",
    fill: "#2f8f5b",
    shape: "circle",
  },
  unknown: {
    label: "Unknown",
    description: "No authority record",
    color: "#334155",
    fill: "#94a3b8",
    shape: "ring",
  },
};

function shapePath(shape: UrgencyStyle["shape"]) {
  switch (shape) {
    case "diamond":
      return '<path d="M12 2 L22 12 L12 22 L2 12 Z" />';
    case "square":
      return '<rect x="4" y="4" width="16" height="16" rx="2" />';
    case "circle":
      return '<circle cx="12" cy="12" r="9" />';
    case "ring":
      return '<circle cx="12" cy="12" r="8" stroke-width="4" fill-opacity="0.35" />';
  }
}

/** Inline SVG markup for a marker or legend swatch. Contains no user data. */
export function urgencyMarkerSvg(urgency: Urgency, size = 24) {
  const style = urgencyStyles[urgency];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="${style.fill}" stroke="${style.color}" stroke-width="2.5">${shapePath(style.shape)}</g></svg>`;
}

export function filterReportsByUrgency(
  reports: PublicReport[],
  visible: ReadonlySet<Urgency>,
) {
  return reports.filter((report) => visible.has(report.urgency));
}

export function countReportsByUrgency(reports: PublicReport[]) {
  const counts: Record<Urgency, number> = { priority: 0, review: 0, routine: 0, unknown: 0 };
  for (const report of reports) counts[report.urgency] += 1;
  return counts;
}

export function humanizeStatus(value: string) {
  return value.replaceAll("_", " ");
}
