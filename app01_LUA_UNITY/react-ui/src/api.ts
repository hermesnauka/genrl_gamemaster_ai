import type { StartRunRequest, StartRunResponse } from "./types";

// react-ui talks ONLY to gateway-node, never directly to orchestrator-py or sim-service-java.
const GATEWAY_URL: string =
  import.meta.env.VITE_GATEWAY_URL ?? "http://localhost:4000";

export function getGatewayUrl(): string {
  return GATEWAY_URL;
}

export function getWsUrl(runId: string): string {
  const httpUrl = new URL(GATEWAY_URL);
  const wsProtocol = httpUrl.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProtocol}//${httpUrl.host}/ws/runs/${runId}`;
}

export async function startRun(
  req: StartRunRequest
): Promise<StartRunResponse> {
  const res = await fetch(`${GATEWAY_URL}/api/v1/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    throw new Error(`POST /api/v1/runs failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as StartRunResponse;
}
