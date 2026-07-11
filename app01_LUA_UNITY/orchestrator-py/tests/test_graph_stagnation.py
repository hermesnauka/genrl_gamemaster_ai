"""Regression test for _update_stagnant_count.

Two prior bugs, both fixed here:
1. The counter only started incrementing once best_fitness_history had more
   than STAGNATION_WINDOW entries, so a short demo run (<= STAGNATION_WINDOW
   generations) could never trigger the LLM mutation cascade even when
   fitness was flat from generation 1 onward.
2. The generations DB row for generation N was persisted using the
   stagnant_count computed *before* generation N's own fitness was known
   (computed after generation N-1), an off-by-one lag between the displayed/
   persisted value and the value actually used for the mutate_via_llm
   routing decision.
"""

from __future__ import annotations

from app.graph import STAGNATION_WINDOW, _update_stagnant_count


def _state(history: list[float], stagnant_count: int = 0) -> dict:
    return {"best_fitness_history": history, "stagnant_count": stagnant_count}


def test_single_generation_has_no_stagnation():
    state = _state([500.0])
    _update_stagnant_count(state)
    assert state["stagnant_count"] == 0


def test_flat_fitness_increments_every_generation():
    state = _state([500.0], stagnant_count=0)
    for gen in range(2, STAGNATION_WINDOW + 2):
        state["best_fitness_history"].append(500.0)
        _update_stagnant_count(state)
        assert state["stagnant_count"] == gen - 1


def test_short_demo_run_reaches_stagnation_window():
    # Regression case: a 6-generation run with flat fitness must actually
    # reach stagnant_count >= STAGNATION_WINDOW (5) by the last generation,
    # which is what triggers the mutate_via_llm branch.
    state = _state([500.0])
    for _ in range(STAGNATION_WINDOW):
        state["best_fitness_history"].append(500.0)
        _update_stagnant_count(state)
    assert state["stagnant_count"] >= STAGNATION_WINDOW


def test_improvement_resets_counter():
    state = _state([100.0, 100.0, 100.0], stagnant_count=2)
    state["best_fitness_history"].append(150.0)
    _update_stagnant_count(state)
    assert state["stagnant_count"] == 0
