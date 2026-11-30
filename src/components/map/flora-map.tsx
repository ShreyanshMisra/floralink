"use client";

import L from "leaflet";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  Popup,
  Rectangle,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

import {
  toQueryableViewport,
  type PublicReport,
} from "@/features/reports/public-reports";
import { AgentDemoPanel } from "@/components/demo/agent-demo";
import { StagedLocationLayer } from "@/components/map/staged-location-layer";
import {
  countReportsByUrgency,
  filterReportsByUrgency,
  humanizeStatus,
  URGENCY_ORDER,
  urgencyMarkerSvg,
  urgencyStyles,
  type Urgency,
} from "@/features/reports/report-styles";
import { StagedReportCard } from "@/components/reports/staged-report-card";
import { SubmissionReceiptCard } from "@/components/reports/submission-receipt-card";
import type { SubmissionReceipt } from "@/features/reports/submission-contracts";

const defaultLatitude = Number(
  process.env.NEXT_PUBLIC_MAP_DEFAULT_LAT ?? "42.3601",
);
const defaultLongitude = Number(
  process.env.NEXT_PUBLIC_MAP_DEFAULT_LNG ?? "-71.0589",
);
const defaultZoom = Number(process.env.NEXT_PUBLIC_MAP_DEFAULT_ZOOM ?? "8");
const tileUrl =
  process.env.NEXT_PUBLIC_MAP_TILE_URL ??
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const tileAttribution =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? "&copy; OpenStreetMap contributors";

const markerIcons = Object.fromEntries(
  URGENCY_ORDER.map((urgency) => [
    urgency,
    L.divIcon({
      className: "urgency-marker",
      html: urgencyMarkerSvg(urgency, 26),
      iconSize: [26, 26],
      iconAnchor: [13, 13],
      popupAnchor: [0, -12],
    }),
  ]),
) as Record<Urgency, L.DivIcon>;

function ReportPopup({ report }: { report: PublicReport }) {
  const style = urgencyStyles[report.urgency];
  return (
    <Popup>
      <div className="report-popup">
        <strong>{report.displayTaxonName}</strong>
        {report.isDemo ? <span className="sample-badge">Sample sighting</span> : null}
        <span className="popup-status" style={{ color: style.color }}>
          {style.label} urgency · {humanizeStatus(report.ecologicalStatus)}
        </span>
        <span>Observed {new Date(report.observedAt).toLocaleDateString()}</span>
        <span>{report.locationPrecisionLabel}</span>
      </div>
    </Popup>
  );
}

function MapLegend() {
  return (
    <div className="map-legend" aria-label="Map legend">
      <p className="map-legend-title">Urgency</p>
      <ul>
        {URGENCY_ORDER.map((urgency) => (
          <li key={urgency}>
            <span
              className="legend-swatch"
              dangerouslySetInnerHTML={{ __html: urgencyMarkerSvg(urgency, 16) }}
            />
            <span>
              <strong>{urgencyStyles[urgency].label}</strong>{" "}
              <span className="legend-description">{urgencyStyles[urgency].description}</span>
            </span>
          </li>
        ))}
        <li>
          <span className="legend-swatch legend-area" aria-hidden="true" />
          <span className="legend-description">Shaded box = approximate area</span>
        </li>
      </ul>
    </div>
  );
}

type ReportsEnvelope =
  | { ok: true; data: PublicReport[]; requestId: string }
  | { ok: false; error: { message: string }; requestId: string };

function ViewportLoader({
  onReports,
  onLoading,
  onError,
  reloadToken,
}: {
  onReports: (reports: PublicReport[]) => void;
  onLoading: (loading: boolean) => void;
  onError: (message: string | null) => void;
  reloadToken: number;
}) {
  const map = useMap();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const scheduleLoad = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    requestRef.current?.abort();

    timerRef.current = setTimeout(async () => {
      const bounds = map.getBounds();
      const viewport = toQueryableViewport({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
      if (!viewport) {
        // The map has no size yet. invalidateSize() fires moveend once the
        // container is laid out, which schedules another load.
        map.invalidateSize();
        return;
      }

      const controller = new AbortController();
      requestRef.current = controller;
      onLoading(true);
      onError(null);

      const params = new URLSearchParams({
        south: String(viewport.south),
        west: String(viewport.west),
        north: String(viewport.north),
        east: String(viewport.east),
      });

      try {
        const response = await fetch(`/api/reports?${params}`, {
          signal: controller.signal,
        });
        const body = (await response.json()) as ReportsEnvelope;
        if (!response.ok || !body.ok) {
          throw new Error(
            body.ok ? "Public reports are unavailable." : body.error.message,
          );
        }
        onReports(body.data);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        onError("The public sighting feed could not be refreshed.");
      } finally {
        if (!controller.signal.aborted) onLoading(false);
      }
    }, 400);
  }, [map, onError, onLoading, onReports]);

  useMapEvents({ moveend: scheduleLoad, resize: scheduleLoad });

  useEffect(() => {
    scheduleLoad();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      requestRef.current?.abort();
    };
  }, [reloadToken, scheduleLoad]);

  return null;
}

function SelectedReportController({
  report,
}: {
  report: PublicReport | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!report) return;
    if (report.location.mode === "point") {
      map.setView(
        [report.location.latitude, report.location.longitude],
        Math.max(map.getZoom(), 13),
        { animate: false },
      );
      return;
    }
    map.fitBounds(
      [
        [report.location.south, report.location.west],
        [report.location.north, report.location.east],
      ],
      { padding: [32, 32], animate: false },
    );
  }, [map, report]);

  return null;
}

export default function FloraMap() {
  const [reports, setReports] = useState<PublicReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedReport, setSelectedReport] = useState<PublicReport | null>(null);
  const [feedExpanded, setFeedExpanded] = useState(false);
  const [visibleUrgencies, setVisibleUrgencies] = useState<ReadonlySet<Urgency>>(
    () => new Set(URGENCY_ORDER),
  );
  const visibleReports = useMemo(
    () => filterReportsByUrgency(reports, visibleUrgencies),
    [reports, visibleUrgencies],
  );
  const urgencyCounts = useMemo(() => countReportsByUrgency(reports), [reports]);

  function toggleUrgency(urgency: Urgency) {
    setVisibleUrgencies((current) => {
      const next = new Set(current);
      if (next.has(urgency)) next.delete(urgency);
      else next.add(urgency);
      return next;
    });
  }

  const handleSubmitted = useCallback((nextReceipt: SubmissionReceipt) => {
    setReceipt(nextReceipt);
    setReports((current) => [
      nextReceipt.publicReport,
      ...current.filter((report) => report.id !== nextReceipt.reportId),
    ]);
  }, []);

  return (
    <div className="map-and-feed">
      <section className="map-panel" aria-label="Public sighting map">
        <MapContainer
          center={[defaultLatitude, defaultLongitude]}
          zoom={defaultZoom}
          className="leaflet-map"
          scrollWheelZoom
        >
          <TileLayer url={tileUrl} attribution={tileAttribution} />
          <ViewportLoader
            onReports={setReports}
            onLoading={setIsLoading}
            onError={setError}
            reloadToken={reloadToken}
          />
          <SelectedReportController report={selectedReport} />
          <StagedLocationLayer />
          {visibleReports.map((report) =>
            report.location.mode === "point" ? (
              <Marker
                key={report.id}
                position={[report.location.latitude, report.location.longitude]}
                icon={markerIcons[report.urgency]}
                title={`${report.displayTaxonName}, ${urgencyStyles[report.urgency].label} urgency`}
                alt={`${report.displayTaxonName}, ${urgencyStyles[report.urgency].label} urgency`}
              >
                <ReportPopup report={report} />
              </Marker>
            ) : (
              <Rectangle
                key={report.id}
                bounds={[
                  [report.location.south, report.location.west],
                  [report.location.north, report.location.east],
                ]}
                pathOptions={{
                  color: urgencyStyles[report.urgency].color,
                  fillColor: urgencyStyles[report.urgency].fill,
                  weight: 2,
                  fillOpacity: 0.2,
                  dashArray: report.urgency === "unknown" ? "6 4" : undefined,
                }}
              >
                <ReportPopup report={report} />
              </Rectangle>
            ),
          )}
        </MapContainer>
        <MapLegend />
        <AgentDemoPanel />
      </section>

      <aside className="feed-panel" aria-labelledby="feed-heading" aria-busy={isLoading}>
        <div className="sheet-handle" aria-hidden="true" />
        <StagedReportCard onSubmitted={handleSubmitted} />
        {receipt ? <SubmissionReceiptCard key={receipt.reportId} receipt={receipt} /> : null}
        <div className="feed-heading-row">
          <div>
            <p className="eyebrow">Visible area</p>
            <h2 id="feed-heading">Public sightings</h2>
          </div>
          <span className="result-count" aria-live="polite">
            {isLoading
              ? "Loading…"
              : visibleReports.length === reports.length
                ? `${reports.length} shown`
                : `${visibleReports.length} of ${reports.length} shown`}
          </span>
        </div>
        <div className="filter-chips" role="group" aria-label="Filter sightings by urgency">
          {URGENCY_ORDER.map((urgency) => (
            <button
              key={urgency}
              type="button"
              className="filter-chip"
              aria-pressed={visibleUrgencies.has(urgency)}
              onClick={() => toggleUrgency(urgency)}
            >
              <span
                className="legend-swatch"
                dangerouslySetInnerHTML={{ __html: urgencyMarkerSvg(urgency, 14) }}
              />
              {urgencyStyles[urgency].label}
              <span className="chip-count">{urgencyCounts[urgency]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="feed-toggle"
          aria-expanded={feedExpanded}
          aria-controls="public-feed-content"
          onClick={() => setFeedExpanded((current) => !current)}
        >
          {feedExpanded ? "Collapse sighting list" : "Explore sighting list"}
        </button>
        <div id="public-feed-content" className="feed-content" data-expanded={feedExpanded}>
          {isLoading ? (
            <p className="feed-message" role="status">Loading sightings for this map area…</p>
          ) : null}
          {error ? (
            <div className="feed-message error-message" role="alert">
              <p>{error} Check your connection, then try again.</p>
              <button type="button" onClick={() => setReloadToken((value) => value + 1)}>
                Retry feed
              </button>
            </div>
          ) : null}
          {!isLoading && !error && reports.length === 0 ? (
            <p className="feed-message">
              No public sightings are visible here yet. Move the map to explore
              another area.
            </p>
          ) : null}
          {!isLoading && !error && reports.length > 0 && visibleReports.length === 0 ? (
            <p className="feed-message">
              All sightings in this area are hidden by the urgency filters.
            </p>
          ) : null}
          <ol className="report-list">
            {visibleReports.map((report) => {
              const precision = report.locationPrecisionLabel;
              const date = new Date(report.observedAt).toLocaleDateString();
              const selected = selectedReport?.id === report.id;
              return (
                <li key={report.id}>
                  <button
                    type="button"
                    className="report-list-button"
                    aria-pressed={selected}
                    aria-label={`Show ${report.isDemo ? "sample sighting " : ""}${report.displayTaxonName}, ${urgencyStyles[report.urgency].label} urgency, ${humanizeStatus(report.ecologicalStatus)}, observed ${date}, ${precision}, on the map`}
                    onClick={() => setSelectedReport(report)}
                  >
                    <span className="report-name">
                      <span
                        className="legend-swatch"
                        dangerouslySetInnerHTML={{ __html: urgencyMarkerSvg(report.urgency, 14) }}
                      />
                      {report.displayTaxonName}
                      {report.isDemo ? <span className="sample-badge">Sample</span> : null}
                    </span>
                    <span>
                      {urgencyStyles[report.urgency].label} · {humanizeStatus(report.ecologicalStatus)}
                    </span>
                    <span>{date} · {precision}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <span className="sr-only" aria-live="polite">
            {selectedReport ? `${selectedReport.displayTaxonName} selected on the map.` : ""}
          </span>
        </div>
      </aside>
    </div>
  );
}
