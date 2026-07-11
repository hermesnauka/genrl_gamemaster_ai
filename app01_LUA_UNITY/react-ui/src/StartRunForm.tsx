import { useState } from "react";
import type { FormEvent } from "react";
import type { GameType, StartRunRequest } from "./types";

interface StartRunFormProps {
  onSubmit: (req: StartRunRequest) => void;
  disabled: boolean;
}

export function StartRunForm({ onSubmit, disabled }: StartRunFormProps) {
  const [gameType] = useState<GameType>("pacman");
  const [populationSize, setPopulationSize] = useState<number>(30);
  const [maxGenerations, setMaxGenerations] = useState<number>(50);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit({ gameType, populationSize, maxGenerations });
  }

  return (
    <form className="start-run-form" onSubmit={handleSubmit}>
      <div className="form-field">
        <label htmlFor="gameType">Game Type</label>
        <select id="gameType" value={gameType} disabled>
          <option value="pacman">Pacman</option>
        </select>
      </div>

      <div className="form-field">
        <label htmlFor="populationSize">Population Size</label>
        <input
          id="populationSize"
          type="number"
          min={2}
          max={500}
          value={populationSize}
          onChange={(e) => setPopulationSize(Number(e.target.value))}
          required
        />
      </div>

      <div className="form-field">
        <label htmlFor="maxGenerations">Max Generations</label>
        <input
          id="maxGenerations"
          type="number"
          min={1}
          max={2000}
          value={maxGenerations}
          onChange={(e) => setMaxGenerations(Number(e.target.value))}
          required
        />
      </div>

      <button type="submit" className="btn-primary" disabled={disabled}>
        {disabled ? "Run in progress..." : "Start Evolutionary Run"}
      </button>
    </form>
  );
}
