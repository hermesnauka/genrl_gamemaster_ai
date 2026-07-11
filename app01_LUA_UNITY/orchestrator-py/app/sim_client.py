"""httpx.AsyncClient wrapper for sim-service-java's /api/v1/evaluate.

Evaluates a whole population concurrently (asyncio.gather over one HTTP call
per genome), per the contract's "calls sim-service-java concurrently via
httpx.AsyncClient for every genome in the population".
"""

from __future__ import annotations

import asyncio
import logging
import os
from typing import Any

import httpx
import numpy as np

logger = logging.getLogger("orchestrator.sim_client")

SIM_SERVICE_URL = os.environ.get("SIM_SERVICE_URL", "http://localhost:8081")
EVALUATE_PATH = "/api/v1/evaluate"
HEALTH_PATH = "/api/v1/health"

DEFAULT_MAX_STEPS = 500
REQUEST_TIMEOUT_SECONDS = 30.0


class SimServiceError(Exception):
    """Raised when sim-service-java is unreachable or returns an error for a
    genome evaluation. Callers should treat the genome as failed/zero-fitness
    rather than crash the whole generation."""


async def evaluate_genome(
    client: httpx.AsyncClient,
    genome_id: str,
    weights: np.ndarray,
    max_steps: int = DEFAULT_MAX_STEPS,
) -> dict[str, Any]:
    """Calls POST /api/v1/evaluate for a single genome. Returns the parsed
    response dict: {genomeId, fitness, score, steps, survived, terminationReason}.
    On network/HTTP failure, returns a synthetic zero-fitness result rather
    than raising, so one bad genome doesn't abort the whole generation.
    """
    payload = {
        "genomeId": genome_id,
        "genome": {"weights": weights.tolist()},
        "maxSteps": max_steps,
    }
    try:
        resp = await client.post(f"{SIM_SERVICE_URL}{EVALUATE_PATH}", json=payload)
        resp.raise_for_status()
        return resp.json()
    except (httpx.TimeoutException, httpx.HTTPError) as exc:
        logger.error("sim-service-java evaluate failed for genome %s: %s", genome_id, exc)
        return {
            "genomeId": genome_id,
            "fitness": 0.0,
            "score": 0,
            "steps": 0,
            "survived": False,
            "terminationReason": "sim_service_unreachable",
        }


async def evaluate_population(
    genomes: list[tuple[str, np.ndarray]],
    max_steps: int = DEFAULT_MAX_STEPS,
) -> list[dict[str, Any]]:
    """Evaluates a whole population concurrently. `genomes` is a list of
    (genome_id, weights) tuples. Returns results in the same order."""
    async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
        tasks = [
            evaluate_genome(client, genome_id, weights, max_steps)
            for genome_id, weights in genomes
        ]
        return await asyncio.gather(*tasks)


async def health_check() -> bool:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{SIM_SERVICE_URL}{HEALTH_PATH}")
            resp.raise_for_status()
            return resp.json().get("status") == "ok"
    except (httpx.TimeoutException, httpx.HTTPError):
        return False
