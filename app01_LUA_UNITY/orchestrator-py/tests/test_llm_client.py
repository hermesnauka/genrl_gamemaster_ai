"""Tests for llm_client.py's local_fallback path and cascade routing, in
isolation from any network/DB. The OpenRouter/OpenCode tiers are exercised
only for their "not configured -> skip" behavior here (no real network calls
are made in this test suite, matching the demo environment's constraints).
"""

from __future__ import annotations

import asyncio
import os

import pytest

from app import llm_client


def test_local_fallback_increases_mutation_on_flat_trend():
    history = [
        {"generation": 1, "bestFitness": 10.0, "avgFitness": 5.0},
        {"generation": 2, "bestFitness": 10.0, "avgFitness": 5.0},
        {"generation": 3, "bestFitness": 10.0, "avgFitness": 5.0},
    ]
    result = llm_client.local_fallback(
        prompt="irrelevant prompt text",
        history=history,
        mutation_rate=0.15,
        crossover_rate=0.7,
    )
    assert result.provider == "local_fallback"
    assert result.success is True
    assert result.patch is not None
    assert result.patch["mutation_rate"] > 0.15
    assert result.patch["crossover_rate"] <= 0.7
    assert "reasoning" in result.patch
    assert result.reasoning is not None
    assert result.latency_ms >= 0


def test_local_fallback_declining_trend_boosts_mutation_more():
    declining_history = [
        {"generation": 1, "bestFitness": 30.0, "avgFitness": 15.0},
        {"generation": 2, "bestFitness": 20.0, "avgFitness": 12.0},
        {"generation": 3, "bestFitness": 10.0, "avgFitness": 8.0},
    ]
    result = llm_client.local_fallback(
        prompt="p", history=declining_history, mutation_rate=0.2, crossover_rate=0.7
    )
    assert result.patch["mutation_rate"] == pytest.approx(0.3, rel=1e-6)  # 0.2 * 1.5


def test_local_fallback_mild_improvement_nudges_conservatively():
    improving_history = [
        {"generation": 1, "bestFitness": 10.0, "avgFitness": 5.0},
        {"generation": 2, "bestFitness": 10.5, "avgFitness": 5.2},
    ]
    result = llm_client.local_fallback(
        prompt="p", history=improving_history, mutation_rate=0.2, crossover_rate=0.7
    )
    assert result.patch["mutation_rate"] == pytest.approx(0.23, rel=1e-6)  # 0.2 * 1.15
    assert result.patch["crossover_rate"] == 0.7  # unchanged on positive trend


def test_local_fallback_mutation_rate_clamped():
    history = [{"generation": i, "bestFitness": 1.0, "avgFitness": 1.0} for i in range(3)]
    result = llm_client.local_fallback(
        prompt="p", history=history, mutation_rate=0.7, crossover_rate=0.7
    )
    assert result.patch["mutation_rate"] <= 0.8


def test_cascade_falls_back_to_local_when_no_keys_configured(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    monkeypatch.delenv("OPENCODE_API_KEY", raising=False)

    history = [
        {"generation": 1, "bestFitness": 5.0, "avgFitness": 2.0},
        {"generation": 2, "bestFitness": 5.0, "avgFitness": 2.0},
    ]

    attempts = asyncio.run(llm_client.get_mutation(history, mutation_rate=0.1, crossover_rate=0.7))

    # With no keys configured, both network tiers must be skipped (not attempted
    # and logged as failures) and only local_fallback should appear.
    assert len(attempts) == 1
    assert attempts[0].provider == "local_fallback"
    assert attempts[0].success is True


def test_parse_patch_from_text_extracts_embedded_json():
    text = 'Here is my answer: {"mutation_rate": 0.3, "crossover_rate": 0.6, "reasoning": "because"} done.'
    patch = llm_client._parse_patch_from_text(text)
    assert patch == {"mutation_rate": 0.3, "crossover_rate": 0.6, "reasoning": "because"}


def test_parse_patch_from_text_returns_none_on_garbage():
    assert llm_client._parse_patch_from_text("no json here") is None
