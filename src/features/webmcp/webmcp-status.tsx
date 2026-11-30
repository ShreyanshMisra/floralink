"use client";

import { useWebMcpStatus } from "@/features/webmcp/webmcp-provider";

const labels = {
  unsupported: "Agent tools unavailable",
  registering: "Agent tools connecting",
  ready: "Agent tools ready",
  error: "Agent tools unavailable",
};

export function WebMcpStatusBadge() {
  const status = useWebMcpStatus();
  return (
    <div className="webmcp-capability">
      <span
        className={`webmcp-badge webmcp-${status}`}
        tabIndex={status === "unsupported" || status === "error" ? 0 : undefined}
        aria-describedby={status === "unsupported" || status === "error" ? "webmcp-fallback" : undefined}
      >
        {labels[status]}
      </span>
      {status === "unsupported" || status === "error" ? (
        <span id="webmcp-fallback" role="tooltip" className="webmcp-fallback">
          This browser does not expose WebMCP yet. Try the agent demo to see the
          same tools run, or report manually.
        </span>
      ) : null}
    </div>
  );
}
