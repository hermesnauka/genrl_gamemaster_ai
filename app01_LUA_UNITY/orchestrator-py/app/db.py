"""asyncpg-based persistence layer matching ../db/init/001_schema.sql exactly.

Tables used: runs, generations, chromosomes, llm_sessions, audit_log.
We use a lazily-created connection pool so the app can still boot (and serve
/docs, /openapi.json, health checks) even if Postgres is not reachable yet --
the pool is only opened on first actual DB use.
"""

from __future__ import annotations

import json
import logging
import os
import uuid
from typing import Any, Optional

import asyncpg

logger = logging.getLogger("orchestrator.db")

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/genrl_gamemaster"
)

_pool: Optional[asyncpg.Pool] = None


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(dsn=DATABASE_URL, min_size=1, max_size=10)
        logger.info("asyncpg pool created for %s", DATABASE_URL.split("@")[-1])
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


async def create_run(game_type: str, population_size: int, max_generations: int) -> str:
    pool = await get_pool()
    run_id = await pool.fetchval(
        """
        INSERT INTO runs (game_type, population_size, max_generations, status)
        VALUES ($1, $2, $3, 'running')
        RETURNING id
        """,
        game_type,
        population_size,
        max_generations,
    )
    return str(run_id)


async def update_run_status(run_id: str, status: str) -> None:
    pool = await get_pool()
    await pool.execute(
        "UPDATE runs SET status = $2, updated_at = now() WHERE id = $1",
        uuid.UUID(run_id),
        status,
    )


async def get_run(run_id: str) -> Optional[asyncpg.Record]:
    pool = await get_pool()
    return await pool.fetchrow("SELECT * FROM runs WHERE id = $1", uuid.UUID(run_id))


async def insert_generation(
    run_id: str,
    generation_number: int,
    best_fitness: float,
    avg_fitness: float,
    mutation_rate: float,
    crossover_rate: float,
    stagnant_count: int,
) -> str:
    pool = await get_pool()
    generation_id = await pool.fetchval(
        """
        INSERT INTO generations
            (run_id, generation_number, best_fitness, avg_fitness,
             mutation_rate, crossover_rate, stagnant_count)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id
        """,
        uuid.UUID(run_id),
        generation_number,
        best_fitness,
        avg_fitness,
        mutation_rate,
        crossover_rate,
        stagnant_count,
    )
    return str(generation_id)


async def insert_chromosomes(generation_id: str, chromosomes: list[dict[str, Any]]) -> None:
    """Bulk insert via executemany (asyncpg pipelines these efficiently),
    matching the PRD's "transaction bundling / bulk inserts" NFR."""
    pool = await get_pool()
    rows = [
        (
            uuid.UUID(generation_id),
            json.dumps(c["genome"]),
            c["fitness"],
            c["score"],
            c["steps"],
            c["survived"],
            c["termination_reason"],
        )
        for c in chromosomes
    ]
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.executemany(
                """
                INSERT INTO chromosomes
                    (generation_id, genome, fitness, score, steps, survived, termination_reason)
                VALUES ($1, $2::jsonb, $3, $4, $5, $6, $7)
                """,
                rows,
            )


async def insert_llm_session(
    run_id: str,
    generation_number: int,
    provider: str,
    model: str,
    prompt: str,
    reasoning: Optional[str],
    patch: Optional[dict[str, Any]],
    success: bool,
    latency_ms: int,
) -> str:
    pool = await get_pool()
    session_id = await pool.fetchval(
        """
        INSERT INTO llm_sessions
            (run_id, generation_number, provider, model, prompt, reasoning, patch, success, latency_ms)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
        RETURNING id
        """,
        uuid.UUID(run_id),
        generation_number,
        provider,
        model,
        prompt,
        reasoning,
        json.dumps(patch) if patch is not None else None,
        success,
        latency_ms,
    )
    return str(session_id)


async def insert_audit_log(run_id: Optional[str], event_type: str, payload: dict[str, Any]) -> None:
    pool = await get_pool()
    await pool.execute(
        """
        INSERT INTO audit_log (run_id, event_type, payload)
        VALUES ($1, $2, $3::jsonb)
        """,
        uuid.UUID(run_id) if run_id else None,
        event_type,
        json.dumps(payload),
    )


async def get_history(run_id: str) -> list[dict[str, Any]]:
    pool = await get_pool()
    rows = await pool.fetch(
        """
        SELECT generation_number, best_fitness, avg_fitness
        FROM generations
        WHERE run_id = $1
        ORDER BY generation_number ASC
        """,
        uuid.UUID(run_id),
    )
    return [
        {
            "generation": r["generation_number"],
            "bestFitness": r["best_fitness"],
            "avgFitness": r["avg_fitness"],
        }
        for r in rows
    ]
