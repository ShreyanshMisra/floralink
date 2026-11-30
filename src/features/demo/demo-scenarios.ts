import type { StageSightingInput } from "@/features/reports/report-contracts";

export interface DemoScenario {
  id: string;
  title: string;
  /** The messy field note a person might say to their browsing agent. */
  fieldNote: string;
  /** What the scripted agent infers before calling any tool. */
  hypothesis: string;
  searchQuery: string;
  /** Rough centre used as a taxonomy/occurrence hint, when the note gives one. */
  locationHint: { latitude: number; longitude: number } | null;
  location: StageSightingInput["location"];
  hostStatus: StageSightingInput["host_status"];
  identificationConfidence: number;
  notes: string;
  evidenceSummary: string;
  observedHoursAgo: number;
}

export const demoScenarios: DemoScenario[] = [
  {
    id: "emerald-ash-borer",
    title: "Beetles on ash trees",
    fieldNote:
      "Saw metallic green beetles and D-shaped holes in the bark of the ash trees near Fresh Pond this morning.",
    hypothesis:
      "Metallic green beetles plus D-shaped exit holes on ash point to emerald ash borer. \"Near Fresh Pond\" is an area, not a point, so I will stage a bounding box.",
    searchQuery: "emerald ash borer",
    locationHint: { latitude: 42.3865, longitude: -71.1485 },
    location: {
      mode: "bounding_box",
      south: 42.381,
      west: -71.156,
      north: 42.392,
      east: -71.141,
      source: "agent_supplied",
      roughDescription: "Ash trees near Fresh Pond Reservation, Cambridge",
    },
    hostStatus: "damaged",
    identificationConfidence: 0.75,
    notes: "Observer reported metallic green beetles and D-shaped holes in ash bark.",
    evidenceSummary:
      "Metallic green beetles; D-shaped exit holes on ash (Fraxinus) bark. No photo yet.",
    observedHoursAgo: 3,
  },
  {
    id: "spotted-lanternfly",
    title: "Spotted bugs on tree-of-heaven",
    fieldNote:
      "Red-and-black spotted bugs climbing a tree-of-heaven near Worcester. A few adults had grey wings with black spots.",
    hypothesis:
      "Red-and-black spotted nymphs and grey-winged spotted adults on tree-of-heaven match spotted lanternfly. \"Near Worcester\" is vague, so I will use a wide box.",
    searchQuery: "spotted lanternfly",
    locationHint: { latitude: 42.2626, longitude: -71.8023 },
    location: {
      mode: "bounding_box",
      south: 42.21,
      west: -71.88,
      north: 42.34,
      east: -71.73,
      source: "agent_supplied",
      roughDescription: "Tree-of-heaven near Worcester",
    },
    hostStatus: "unknown",
    identificationConfidence: 0.8,
    notes: "Nymphs and adults seen climbing a tree-of-heaven (Ailanthus altissima).",
    evidenceSummary:
      "Red nymphs with white spots; adults with grey forewings and black spots.",
    observedHoursAgo: 5,
  },
  {
    id: "japanese-knotweed",
    title: "Bamboo-like stems by a river",
    fieldNote:
      "Huge patch of hollow, bamboo-looking stems with heart-shaped leaves somewhere along the Charles River path. Not sure exactly where.",
    hypothesis:
      "Hollow, jointed, bamboo-like stems with broad heart-shaped leaves suggest Japanese knotweed. The note gives no usable location, so I will leave it unresolved for the person to place.",
    searchQuery: "japanese knotweed",
    locationHint: null,
    location: {
      mode: "unresolved",
      roughDescription: "Somewhere along the Charles River path (exact spot not given)",
      reason: "insufficient_detail",
    },
    hostStatus: "unknown",
    identificationConfidence: 0.6,
    notes: "Large stand beside a riverside path.",
    evidenceSummary: "Hollow jointed stems resembling bamboo; broad heart-shaped leaves.",
    observedHoursAgo: 24,
  },
];
