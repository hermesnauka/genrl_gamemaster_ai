import type { LlmMutationEvent } from "./types";

interface LlmReasoningPanelProps {
  event: LlmMutationEvent | null;
}

const PROVIDER_LABELS: Record<string, string> = {
  openrouter_hermes3: "OpenRouter - Hermes 3",
  opencode: "OpenCode (failover)",
  local_fallback: "Local deterministic fallback",
};

export function LlmReasoningPanel({ event }: LlmReasoningPanelProps) {
  return (
    <section className="llm-panel" aria-label="LLM reasoning panel">
      <h2 className="llm-panel-title">LLM Reasoning</h2>
      {!event ? (
        <p className="llm-panel-empty">
          No mutation event yet. When fitness plateaus, the orchestrator's
          reasoning cascade (OpenRouter Hermes 3 &rarr; OpenCode &rarr; local
          fallback) will appear here.
        </p>
      ) : (
        <dl className="llm-panel-fields">
          <div className="llm-panel-row">
            <dt>Provider</dt>
            <dd>{PROVIDER_LABELS[event.provider] ?? event.provider}</dd>
          </div>
          {event.model && (
            <div className="llm-panel-row">
              <dt>Model</dt>
              <dd>{event.model}</dd>
            </div>
          )}
          <div className="llm-panel-row">
            <dt>Success</dt>
            <dd className={event.success ? "status-ok" : "status-fail"}>
              {event.success ? "yes" : "no"}
            </dd>
          </div>
          {typeof event.latencyMs === "number" && (
            <div className="llm-panel-row">
              <dt>Latency</dt>
              <dd>{event.latencyMs} ms</dd>
            </div>
          )}
          {event.prompt && (
            <div className="llm-panel-block">
              <dt>Prompt</dt>
              <dd>
                <pre>{event.prompt}</pre>
              </dd>
            </div>
          )}
          {event.reasoning && (
            <div className="llm-panel-block">
              <dt>Reasoning</dt>
              <dd>
                <pre>{event.reasoning}</pre>
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}
