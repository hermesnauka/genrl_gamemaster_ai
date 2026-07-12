import { useEffect, useRef, useState } from "react";
import { getWsUrl } from "./api";
import type { GenerationRow, LlmMutationEvent, RunEvent } from "./types";

export type WsConnectionState =
  | "idle"
  | "connecting"
  | "open"
  | "closed"
  | "error";

export interface RunSocketState {
  connectionState: WsConnectionState;
  generations: GenerationRow[];
  latestLlmEvent: LlmMutationEvent | null;
  runStatus: string | null;
}

/**
 * Opens ws://<gateway>/ws/runs/{runId} and accumulates the re-broadcast
 * SSE-derived JSON events (generation_complete | llm_mutation | run_complete)
 * into UI-friendly state. Gateway-node is the only service this UI talks to.
 */
export function useRunSocket(runId: string | null): RunSocketState {
  const [connectionState, setConnectionState] =
    useState<WsConnectionState>("idle");
  const [generations, setGenerations] = useState<GenerationRow[]>([]);
  const [latestLlmEvent, setLatestLlmEvent] =
    useState<LlmMutationEvent | null>(null);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!runId) {
      setConnectionState("idle");
      setGenerations([]);
      setLatestLlmEvent(null);
      setRunStatus(null);
      return;
    }

    setGenerations([]);
    setLatestLlmEvent(null);
    setRunStatus("running");
    setConnectionState("connecting");

    const ws = new WebSocket(getWsUrl(runId));
    socketRef.current = ws;

    ws.onopen = () => setConnectionState("open");
    ws.onerror = () => setConnectionState("error");
    ws.onclose = () => setConnectionState((prev) => (prev === "error" ? prev : "closed"));

    ws.onmessage = (ev: MessageEvent<string>) => {
      let parsed: RunEvent;
      try {
        parsed = JSON.parse(ev.data) as RunEvent;
      } catch {
        return;
      }

      if (parsed.type === "generation_complete") {
        const g = parsed as RunEvent & {
          generation: number;
          bestFitness: number;
          avgFitness: number;
          mutationRate?: number;
        };
        setGenerations((prev) => [
          ...prev,
          {
            generation: g.generation,
            bestFitness: g.bestFitness,
            avgFitness: g.avgFitness,
            mutationRate: g.mutationRate ?? null,
          },
        ]);
      } else if (parsed.type === "llm_mutation") {
        setLatestLlmEvent(parsed as LlmMutationEvent);
      } else if (parsed.type === "run_complete") {
        const c = parsed as RunEvent & { status?: string };
        setRunStatus(c.status ?? "completed");
      }
    };

    return () => {
      ws.close();
      socketRef.current = null;
    };
  }, [runId]);

  return { connectionState, generations, latestLlmEvent, runStatus };
}
