"""Three-tier LLM mutation cascade (PRD US-02 / US-04):

  1. OpenRouter (Hermes-3)   - real HTTP call, used if OPENROUTER_API_KEY is set
  2. OpenCode (failover)      - real HTTP call, used if tier 1 unavailable/fails
                                and OPENCODE_API_KEY is set
  3. local_fallback           - pure-Python deterministic heuristic, always
                                available, zero network/config required

Every attempt (successful or not) is persisted by the caller as a row in
`llm_sessions` (provider, model, prompt, reasoning, patch, success, latency_ms).
This module returns a `MutationResult` describing what happened so the caller
(graph.py) can persist it and apply the patch.
"""

from __future__ import annotations

import json
import logging
import os
import time
from dataclasses import dataclass, field
from typing import Any

import httpx

logger = logging.getLogger("orchestrator.llm_client")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = "nousresearch/hermes-3-llama-3.1-405b:free"

# Demo-only stub endpoint shape for the OpenCode failover tier. In this
# environment there is no real OpenCode backend to call, but the code path is
# real: it makes a genuine HTTP POST and handles genuine success/failure.
OPENCODE_URL = os.environ.get("OPENCODE_API_URL", "https://api.opencode.dev/v1/complete")
OPENCODE_MODEL = "opencode-default"

REQUEST_TIMEOUT_SECONDS = 8.0


@dataclass
class MutationResult:
    provider: str  # 'openrouter_hermes3' | 'opencode' | 'local_fallback'
    model: str
    prompt: str
    reasoning: str | None
    patch: dict[str, Any] | None
    success: bool
    latency_ms: int


def _build_prompt(history: list[dict[str, Any]], mutation_rate: float, crossover_rate: float) -> str:
    """Builds the context prompt describing the stagnation trend, per US-02
    ("historical fitness curve as context")."""
    trend = ", ".join(
        f"gen{h['generation']}: best={h['bestFitness']:.2f} avg={h['avgFitness']:.2f}"
        for h in history
    )
    return (
        "The genetic algorithm's fitness has plateaued. Recent history: "
        f"[{trend}]. Current mutation_rate={mutation_rate:.4f}, "
        f"crossover_rate={crossover_rate:.4f}. Propose new mutation_rate and "
        "crossover_rate values (as JSON: {\"mutation_rate\": float, "
        "\"crossover_rate\": float, \"reasoning\": str}) to help the "
        "population escape this local optimum."
    )


def _parse_patch_from_text(text: str) -> dict[str, Any] | None:
    """Best-effort extraction of a JSON object from an LLM text response."""
    try:
        start = text.index("{")
        end = text.rindex("}") + 1
        return json.loads(text[start:end])
    except (ValueError, json.JSONDecodeError):
        return None


async def _try_openrouter(prompt: str) -> MutationResult | None:
    """Tier 1: OpenRouter Hermes-3. Returns None (not a failure result) only
    when the tier is not configured at all (no API key) -- in that case we
    skip straight to the next tier without logging a wasted attempt."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        return None

    start = time.monotonic()
    last_error: Exception | None = None

    for attempt in range(2):  # initial try + 1 retry, per contract
        try:
            async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
                resp = await client.post(
                    OPENROUTER_URL,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": OPENROUTER_MODEL,
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "You are a genetic algorithm tuning assistant. "
                                    "Respond ONLY with a JSON object."
                                ),
                            },
                            {"role": "user", "content": prompt},
                        ],
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                text = data["choices"][0]["message"]["content"]
                patch = _parse_patch_from_text(text)
                latency_ms = int((time.monotonic() - start) * 1000)
                if patch is None:
                    return MutationResult(
                        provider="openrouter_hermes3",
                        model=OPENROUTER_MODEL,
                        prompt=prompt,
                        reasoning=text,
                        patch=None,
                        success=False,
                        latency_ms=latency_ms,
                    )
                return MutationResult(
                    provider="openrouter_hermes3",
                    model=OPENROUTER_MODEL,
                    prompt=prompt,
                    reasoning=patch.get("reasoning"),
                    patch=patch,
                    success=True,
                    latency_ms=latency_ms,
                )
        except (httpx.TimeoutException, httpx.HTTPError) as exc:
            last_error = exc
            logger.warning("OpenRouter attempt %d failed: %s", attempt + 1, exc)
            continue

    latency_ms = int((time.monotonic() - start) * 1000)
    logger.error("OpenRouter tier exhausted retries: %s", last_error)
    return MutationResult(
        provider="openrouter_hermes3",
        model=OPENROUTER_MODEL,
        prompt=prompt,
        reasoning=f"error: {last_error}",
        patch=None,
        success=False,
        latency_ms=latency_ms,
    )


async def _try_opencode(prompt: str) -> MutationResult | None:
    """Tier 2: OpenCode failover. Same contract as tier 1: None means "not
    configured, skip silently"; otherwise a MutationResult (success or not)."""
    api_key = os.environ.get("OPENCODE_API_KEY")
    if not api_key:
        return None

    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=REQUEST_TIMEOUT_SECONDS) as client:
            resp = await client.post(
                OPENCODE_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={"model": OPENCODE_MODEL, "prompt": prompt},
            )
            resp.raise_for_status()
            data = resp.json()
            text = data.get("completion") or data.get("text") or json.dumps(data)
            patch = _parse_patch_from_text(text)
            latency_ms = int((time.monotonic() - start) * 1000)
            return MutationResult(
                provider="opencode",
                model=OPENCODE_MODEL,
                prompt=prompt,
                reasoning=(patch or {}).get("reasoning") if patch else text,
                patch=patch,
                success=patch is not None,
                latency_ms=latency_ms,
            )
    except (httpx.TimeoutException, httpx.HTTPError) as exc:
        latency_ms = int((time.monotonic() - start) * 1000)
        logger.warning("OpenCode failover failed: %s", exc)
        return MutationResult(
            provider="opencode",
            model=OPENCODE_MODEL,
            prompt=prompt,
            reasoning=f"error: {exc}",
            patch=None,
            success=False,
            latency_ms=latency_ms,
        )


def local_fallback(
    prompt: str,
    history: list[dict[str, Any]],
    mutation_rate: float,
    crossover_rate: float,
) -> MutationResult:
    """Tier 3: deterministic, real, working Python heuristic. No network.

    Logic: look at the trend of best_fitness over the recent history window.
    If it is flat or declining, this is a strong stagnation signal -> increase
    mutation_rate (more exploration) and slightly decrease crossover_rate
    (less exploitation of the same converged parents). Clamp to sane bounds.
    """
    start = time.monotonic()

    if len(history) >= 2:
        deltas = [
            history[i]["bestFitness"] - history[i - 1]["bestFitness"]
            for i in range(1, len(history))
        ]
        avg_delta = sum(deltas) / len(deltas)
    else:
        avg_delta = 0.0

    if avg_delta <= 0.0:
        # True stagnation or regression: boost exploration significantly.
        new_mutation_rate = min(mutation_rate * 1.5, 0.8)
        new_crossover_rate = max(crossover_rate * 0.9, 0.3)
        reasoning = (
            f"Local heuristic: best_fitness trend is flat/declining "
            f"(avg_delta={avg_delta:.3f}) over the last {len(history)} "
            f"generations. Increasing mutation_rate {mutation_rate:.4f} -> "
            f"{new_mutation_rate:.4f} and decreasing crossover_rate "
            f"{crossover_rate:.4f} -> {new_crossover_rate:.4f} to escape the "
            "local optimum."
        )
    else:
        # Mild improvement but still flagged stagnant by the window check:
        # nudge more conservatively.
        new_mutation_rate = min(mutation_rate * 1.15, 0.6)
        new_crossover_rate = crossover_rate
        reasoning = (
            f"Local heuristic: mild positive trend (avg_delta={avg_delta:.3f}) "
            f"but still under the stagnation window. Nudging mutation_rate "
            f"{mutation_rate:.4f} -> {new_mutation_rate:.4f}."
        )

    patch = {
        "mutation_rate": round(new_mutation_rate, 4),
        "crossover_rate": round(new_crossover_rate, 4),
        "reasoning": reasoning,
    }
    latency_ms = int((time.monotonic() - start) * 1000)
    return MutationResult(
        provider="local_fallback",
        model="deterministic-heuristic-v1",
        prompt=prompt,
        reasoning=reasoning,
        patch=patch,
        success=True,
        latency_ms=latency_ms,
    )


async def get_mutation(
    history: list[dict[str, Any]],
    mutation_rate: float,
    crossover_rate: float,
) -> list[MutationResult]:
    """Runs the full 3-tier cascade and returns the list of every attempt made
    (in order), so the caller can persist all of them to llm_sessions. The
    last element in the returned list is the one whose patch should actually
    be applied (the first successful attempt, or the local_fallback if all
    else failed/was unconfigured).
    """
    prompt = _build_prompt(history, mutation_rate, crossover_rate)
    attempts: list[MutationResult] = []

    result = await _try_openrouter(prompt)
    if result is not None:
        attempts.append(result)
        if result.success:
            logger.info("LLM mutation applied via openrouter_hermes3")
            return attempts

    result = await _try_opencode(prompt)
    if result is not None:
        attempts.append(result)
        if result.success:
            logger.info("LLM mutation applied via opencode (failover)")
            return attempts

    fallback = local_fallback(prompt, history, mutation_rate, crossover_rate)
    attempts.append(fallback)
    logger.info("LLM mutation applied via local_fallback (no network tiers succeeded/configured)")
    return attempts
