-- GenRL GameMaster AI - core schema
-- One row per evolutionary experiment (a full GA/RL training session).
CREATE TABLE runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    game_type       TEXT NOT NULL CHECK (game_type IN ('pacman')),
    population_size INT NOT NULL,
    max_generations INT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per generation within a run.
CREATE TABLE generations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id          UUID NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    generation_number INT NOT NULL,
    best_fitness    DOUBLE PRECISION NOT NULL,
    avg_fitness     DOUBLE PRECISION NOT NULL,
    mutation_rate   DOUBLE PRECISION NOT NULL,
    crossover_rate  DOUBLE PRECISION NOT NULL,
    stagnant_count  INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (run_id, generation_number)
);

-- One row per evaluated genome (chromosome) within a generation.
CREATE TABLE chromosomes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generation_id   UUID NOT NULL REFERENCES generations(id) ON DELETE CASCADE,
    genome          JSONB NOT NULL,
    fitness         DOUBLE PRECISION NOT NULL,
    score           INT NOT NULL,
    steps           INT NOT NULL,
    survived        BOOLEAN NOT NULL,
    termination_reason TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per LLM call made during the reasoning/mutation step (US-02, US-04).
CREATE TABLE llm_sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id          UUID NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    generation_number INT NOT NULL,
    provider        TEXT NOT NULL CHECK (provider IN ('openrouter_hermes3', 'opencode', 'local_fallback')),
    model           TEXT NOT NULL,
    prompt          TEXT NOT NULL,
    reasoning       TEXT,
    patch           JSONB,
    success         BOOLEAN NOT NULL,
    latency_ms      INT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only audit trail (US-03 sandbox events, US-04 failover events, etc).
CREATE TABLE audit_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id          UUID REFERENCES runs(id) ON DELETE CASCADE,
    event_type      TEXT NOT NULL,
    payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_generations_run_id ON generations(run_id);
CREATE INDEX idx_chromosomes_generation_id ON chromosomes(generation_id);
CREATE INDEX idx_llm_sessions_run_id ON llm_sessions(run_id);
CREATE INDEX idx_audit_log_run_id ON audit_log(run_id);
