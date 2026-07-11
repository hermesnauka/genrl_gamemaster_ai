// Shapes shared with orchestrator-py / gateway-node, per ../CONTRACT.md.
// react-ui talks only to gateway-node; these mirror what the gateway relays verbatim.

export type GameType = "pacman";

export interface StartRunRequest {
  gameType: GameType;
  populationSize: number;
  maxGenerations: number;
}

export interface StartRunResponse {
  runId: string;
}

export interface RunHistoryEntry {
  generation: number;
  bestFitness: number;
  avgFitness: number;
}

export interface RunStatus {
  runId: string;
  status: string;
  currentGeneration: number;
  bestFitness: number;
  history: RunHistoryEntry[];
}

export interface GenerationCompleteEvent {
  type: "generation_complete";
  generation: number;
  bestFitness: number;
  avgFitness: number;
  mutationRate: number;
  crossoverRate?: number;
  stagnantCount?: number;
}

export interface LlmMutationEvent {
  type: "llm_mutation";
  provider: "openrouter_hermes3" | "opencode" | "local_fallback" | string;
  model?: string;
  prompt?: string;
  reasoning?: string;
  success: boolean;
  latencyMs?: number;
  generation?: number;
}

export interface RunCompleteEvent {
  type: "run_complete";
  status?: string;
  bestFitness?: number;
  generation?: number;
}

export type RunEvent =
  | GenerationCompleteEvent
  | LlmMutationEvent
  | RunCompleteEvent
  | { type: string; [key: string]: unknown };

export interface GenerationRow {
  generation: number;
  bestFitness: number;
  avgFitness: number;
  mutationRate: number | null;
}
