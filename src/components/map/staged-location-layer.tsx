"use client";

import { useEffect } from "react";
import { CircleMarker, Pane, Popup, Rectangle, useMap, useMapEvents } from "react-leaflet";

import { useDemoStore } from "@/features/demo/demo-store";
import { reportDraftStore, useReportDraftStore } from "@/features/reports/report-draft-store";

/** Width reserved on the right for the agent demo panel on wide screens. */
function overlayInsetRight(demoOpen: boolean) {
  if (!demoOpen || typeof window === "undefined") return 0;
  return window.matchMedia("(min-width: 56rem)").matches ? 440 : 0;
}

export function StagedLocationLayer() {
  const draft = useReportDraftStore((state) => state.draft);
  const editMode = useReportDraftStore((state) => state.locationEditMode);
  const map = useMap();
  const stagedLocation = draft?.location;
  const demoOpen = useDemoStore((state) => state.open);

  useMapEvents({
    click(event) {
      reportDraftStore
        .getState()
        .handleMapLocationClick(event.latlng.lat, event.latlng.lng);
    },
  });

  useEffect(() => {
    if (!stagedLocation || stagedLocation.mode === "unresolved") return;
    // Keep the staged sighting clear of the demo panel when it covers the map.
    const insetRight = overlayInsetRight(demoOpen);
    if (stagedLocation.mode === "point") {
      map.setView(
        [stagedLocation.latitude, stagedLocation.longitude],
        Math.max(map.getZoom(), 14),
        { animate: false },
      );
      if (insetRight) map.panBy([insetRight / 2, 0], { animate: false });
      return;
    }
    map.fitBounds(
      [
        [stagedLocation.south, stagedLocation.west],
        [stagedLocation.north, stagedLocation.east],
      ],
      {
        paddingTopLeft: [28, 28],
        paddingBottomRight: [28 + insetRight, 28],
        maxZoom: 15,
        animate: false,
      },
    );
    // Re-fitting when the panel opens or closes would fight the person's own
    // panning, so only a new staged location moves the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stagedLocation, map]);

  useEffect(() => {
    const container = map.getContainer();
    container.style.cursor = editMode === "idle" ? "" : "crosshair";
    return () => {
      container.style.cursor = "";
    };
  }, [editMode, map]);

  if (!draft || draft.location.mode === "unresolved") return null;

  return (
    <Pane name="staged-sighting" style={{ zIndex: 650 }}>
      {draft.location.mode === "point" ? (
        <CircleMarker
          center={[draft.location.latitude, draft.location.longitude]}
          radius={10}
          pathOptions={{ color: "#7c2d12", fillColor: "#fb923c", fillOpacity: 0.9, weight: 3 }}
        >
          <Popup>Staged draft · not submitted</Popup>
        </CircleMarker>
      ) : (
        <Rectangle
          bounds={[
            [draft.location.south, draft.location.west],
            [draft.location.north, draft.location.east],
          ]}
          pathOptions={{ color: "#7c2d12", dashArray: "8 5", fillColor: "#fb923c", fillOpacity: 0.2, weight: 4 }}
        >
          <Popup>Staged approximate area · not submitted</Popup>
        </Rectangle>
      )}
    </Pane>
  );
}
