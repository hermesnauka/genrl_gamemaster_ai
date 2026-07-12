import { useCallback, useState } from "react";
import "./App.css";
import { startRun } from "./api";
import { FitnessChart } from "./FitnessChart";
import { GenerationTable } from "./GenerationTable";
import { LlmReasoningPanel } from "./LlmReasoningPanel";
import { StartRunForm } from "./StartRunForm";
import type { StartRunRequest } from "./types";
import { useRunSocket } from "./useRunSocket";

function App() {
  const [runId, setRunId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const { connectionState, generations, latestLlmEvent, runStatus } =
    useRunSocket(runId);

  const handleStart = useCallback(async (req: StartRunRequest) => {
    setIsStarting(true);
    setStartError(null);
    try {
      const res = await startRun(req);
      setRunId(res.runId);
    } catch (err) {
      setStartError(
        err instanceof Error ? err.message : "Failed to start run."
      );
    } finally {
      setIsStarting(false);
    }
  }, []);

  const isRunActive =
    runId !== null && runStatus !== "completed" && runStatus !== "failed";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="badge">GGM</div>
        <div>
          <h1>GenRL GameMaster AI</h1>
          <p className="app-subtitle">
            Institutional Control Dashboard &mdash; Evolutionary Training
            Telemetry
          </p>
        </div>
      </header>

      <main className="app-main">
        <section className="panel panel-form">
          <h2 className="panel-title">Start Run</h2>
          <StartRunForm onSubmit={handleStart} disabled={isStarting || isRunActive} />
          {startError && <p className="form-error">{startError}</p>}
          {runId && (
            <div className="run-meta">
              <span>
                Run ID: <code>{runId}</code>
              </span>
              <span>
                Status: <strong>{runStatus ?? "running"}</strong>
              </span>
              <span>
                Socket: <strong>{connectionState}</strong>
              </span>
            </div>
          )}
        </section>

        <section className="panel panel-chart">
          <h2 className="panel-title">Fitness Convergence</h2>
          <FitnessChart data={generations} />
          <div className="chart-legend">
            <span className="legend-item">
              <span className="legend-swatch legend-swatch-best" /> Best
              Fitness
            </span>
            <span className="legend-item">
              <span className="legend-swatch legend-swatch-avg" /> Avg Fitness
            </span>
          </div>
        </section>

        <section className="panel panel-table">
          <h2 className="panel-title">Generation Summary</h2>
          <GenerationTable rows={generations} />
        </section>

        <LlmReasoningPanel event={latestLlmEvent} />
      </main>

      <footer className="app-footer">
        <span>GenRL GameMaster AI &mdash; react-ui</span>
      </footer>
    </div>
  );
}

export default App;
