"use client";

import { useEffect, useRef, useState } from "react";

import { demoScenarios, type DemoScenario } from "@/features/demo/demo-scenarios";
import { demoStore, useDemoStore } from "@/features/demo/demo-store";
import {
  runAgentDemo,
  type DemoEvent,
  type DemoToolCall,
} from "@/features/demo/run-agent-demo";

type TimelineItem =
  | { kind: "thought"; key: string; text: string }
  | { kind: "call"; key: string; call: DemoToolCall };

type Finish = Extract<DemoEvent, { type: "finished" }>;

function prefersReducedMotion() {
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function isSmallScreen() {
  return typeof window !== "undefined" && window.matchMedia?.("(max-width: 55.999rem)").matches;
}

export function AgentDemoButton() {
  const open = useDemoStore((state) => state.open);
  return (
    <button
      type="button"
      className="demo-button"
      aria-expanded={open}
      aria-controls="agent-demo-panel"
      onClick={() => demoStore.getState().setOpen(!open)}
    >
      <span className="label-long">{open ? "Hide agent demo" : "Try agent demo"}</span>
      <span className="label-short" aria-hidden="true">{open ? "Hide demo" : "Agent demo"}</span>
    </button>
  );
}

function Json({ value }: { value: unknown }) {
  return <pre className="json-block">{JSON.stringify(value, null, 2)}</pre>;
}

function ToolCallRow({ call }: { call: DemoToolCall }) {
  return (
    <li className="tool-call" data-status={call.status}>
      <div className="tool-call-header">
        <code className="tool-name">{call.tool}</code>
        <span className="tool-status">
          {call.status === "running"
            ? "running…"
            : `${call.status === "ok" ? "ok" : "error"} · ${call.durationMs} ms`}
        </span>
      </div>
      <p className="tool-rationale">{call.rationale}</p>
      <details>
        <summary>Arguments</summary>
        <Json value={call.args} />
      </details>
      {call.result !== undefined ? (
        <details>
          <summary>Response</summary>
          <Json value={call.result} />
        </details>
      ) : null}
    </li>
  );
}

export function AgentDemoPanel() {
  const open = useDemoStore((state) => state.open);
  const [scenario, setScenario] = useState<DemoScenario | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [running, setRunning] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (open) headingRef.current?.focus();
    else controllerRef.current?.abort();
  }, [open]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  if (!open) return null;

  async function run(next: DemoScenario) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setScenario(next);
    setTimeline([]);
    setFinish(null);
    setRunning(true);
    setCollapsed(false);
    let thoughtCount = 0;
    try {
      await runAgentDemo({
        scenario: next,
        signal: controller.signal,
        stepDelayMs: prefersReducedMotion() ? 0 : 650,
        onEvent: (event) => {
          if (event.type === "thought") {
            thoughtCount += 1;
            setTimeline((items) => [...items, { kind: "thought", key: `t${thoughtCount}`, text: event.text }]);
          } else if (event.type === "call") {
            setTimeline((items) => {
              const key = `c${event.call.id}`;
              const exists = items.some((item) => item.key === key);
              return exists
                ? items.map((item) => (item.key === key ? { kind: "call", key, call: event.call } : item))
                : [...items, { kind: "call", key, call: event.call }];
            });
          } else {
            setFinish(event);
            // On phones the staged review sheet needs the screen; shrink the inspector.
            if (event.outcome === "staged" && isSmallScreen()) setCollapsed(true);
          }
        },
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setFinish({
          type: "finished",
          outcome: "failed",
          message: error instanceof Error ? error.message : "The demo stopped unexpectedly.",
        });
      }
    } finally {
      if (controllerRef.current === controller) setRunning(false);
    }
  }

  return (
    <section
      id="agent-demo-panel"
      className="demo-panel"
      data-collapsed={collapsed}
      aria-labelledby="agent-demo-heading"
    >
      <div className="demo-panel-header">
        <div>
          <p className="eyebrow">Simulated agent · real tools</p>
          <h2 id="agent-demo-heading" ref={headingRef} tabIndex={-1}>
            WebMCP agent demo
          </h2>
        </div>
        <div className="demo-panel-actions">
          <button
            type="button"
            className="text-button"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? "Expand" : "Collapse"}
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => demoStore.getState().setOpen(false)}
          >
            Close
          </button>
        </div>
      </div>

      {collapsed ? (
        <p className="demo-collapsed-summary" role="status">
          {finish?.message ?? (running ? "Agent is working…" : "Choose a field note to run.")}
        </p>
      ) : (
        <div className="demo-panel-body">
          <p className="field-note">
            Pick a messy field note. A scripted agent then calls FloraLink&apos;s
            real WebMCP tool handlers against the live iNaturalist and
            Massachusetts authority APIs. It stops when the draft is staged:
            no tool can submit a report.
          </p>
          <ul className="scenario-list">
            {demoScenarios.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="scenario-button"
                  aria-pressed={scenario?.id === item.id}
                  disabled={running}
                  onClick={() => void run(item)}
                >
                  <strong>{item.title}</strong>
                  <span>&ldquo;{item.fieldNote}&rdquo;</span>
                </button>
              </li>
            ))}
          </ul>

          {timeline.length > 0 ? (
            <div className="inspector" aria-live="polite">
              <h3>Live tool-call inspector</h3>
              <ol className="timeline">
                {timeline.map((item) =>
                  item.kind === "thought" ? (
                    <li key={item.key} className="agent-thought">
                      <span className="thought-label">Agent</span> {item.text}
                    </li>
                  ) : (
                    <ToolCallRow key={item.key} call={item.call} />
                  ),
                )}
              </ol>
            </div>
          ) : null}

          {finish ? (
            <p
              className="demo-finish"
              data-outcome={finish.outcome}
              role={finish.outcome === "staged" ? "status" : "alert"}
            >
              {finish.message}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
