"""LangGraph StateGraph implementing the evolutionary loop:

  init_population -> evaluate_population -> record_metrics
    --(stagnated)--> mutate_via_llm --> select_and_reproduce --> evaluate_population (loop)
    --(not stagnated)--> select_and_reproduce --> evaluate_population (loop)
  until max_generations reached or a genome clears all pellets
  (terminationReason == "pellets_cleared").

  record_metrics updates best_fitness_history and stagnant_count *before*
  persisting the generation row and before routing, so both the DB record and
  the mutate_via_llm/select_and_reproduce decision reflect this generation's
  own result rather than a value left over from the previous generation.

State is a TypedDict threaded through the graph. Per-run live event
broadcasting (for the SSE endpoint) goes through an in-memory asyncio.Queue
registry keyed by run_id, managed in main.py and pushed to from here via a
callback stored in the state.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from typing import Any, Awaitable, Callable, TypedDict

import numpy as np
from langgraph.graph import END, StateGraph

from app import db, ga, llm_client, sim_client

logger = logging.getLogger("orchestrator.graph")

STAGNATION_WINDOW = 5  # short window for demo purposes, per contract (not PRD's 50)

EventEmitter = Callable[[dict[str, Any]], Awaitable[None]]


class GraphState(TypedDict, total=False):
    run_id: str
    game_type: str
    population_size: int
    max_generations: int
    generation_number: int
    weights: list[np.ndarray]
    individuals: list[ga.Individual]
    mutation_rate: float
    crossover_rate: float
    best_fitness_history: list[float]
    stagnant_count: int
    done: bool
    stop_reason: str
    emit: EventEmitter


async def node_init_population(state: GraphState) -> GraphState:
    weights = ga.init_population(state["population_size"])
    state["weights"] = weights
    state["generation_number"] = 0
    state["mutation_rate"] = ga.DEFAULT_MUTATION_RATE
    state["crossover_rate"] = ga.DEFAULT_CROSSOVER_RATE
    state["best_fitness_history"] = []
    state["stagnant_count"] = 0
    state["done"] = False
    await db.insert_audit_log(
        state["run_id"], "run_started", {"populationSize": state["population_size"]}
    )
    return state


async def node_evaluate_population(state: GraphState) -> GraphState:
    state["generation_number"] += 1
    genome_ids = [str(uuid.uuid4()) for _ in state["weights"]]
    genomes = list(zip(genome_ids, state["weights"]))

    results = await sim_client.evaluate_population(genomes)

    individuals: list[ga.Individual] = []
    for genome_id, weights, result in zip(genome_ids, state["weights"], results):
        individuals.append(
            ga.Individual(
                genome_id=genome_id,
                weights=weights,
                fitness=float(result.get("fitness", 0.0)),
                score=int(result.get("score", 0)),
                steps=int(result.get("steps", 0)),
                survived=bool(result.get("survived", False)),
                termination_reason=result.get("terminationReason", "unknown"),
            )
        )
    state["individuals"] = individuals
    return state


async def node_record_metrics(state: GraphState) -> GraphState:
    individuals = state["individuals"]
    best_fitness, avg_fitness = ga.summarize_fitness(individuals)

    # Update history/stagnation *before* persisting, so the row we write for
    # this generation reflects this generation's own stagnant_count rather
    # than the value left over from the previous generation's check.
    state["best_fitness_history"].append(best_fitness)
    _update_stagnant_count(state)

    generation_id = await db.insert_generation(
        run_id=state["run_id"],
        generation_number=state["generation_number"],
        best_fitness=best_fitness,
        avg_fitness=avg_fitness,
        mutation_rate=state["mutation_rate"],
        crossover_rate=state["crossover_rate"],
        stagnant_count=state["stagnant_count"],
    )
    await db.insert_chromosomes(
        generation_id,
        [
            {
                "genome": {"weights": ind.weights.tolist(), "genomeId": ind.genome_id},
                "fitness": ind.fitness,
                "score": ind.score,
                "steps": ind.steps,
                "survived": ind.survived,
                "termination_reason": ind.termination_reason,
            }
            for ind in individuals
        ],
    )

    emit = state.get("emit")
    if emit is not None:
        await emit(
            {
                "type": "generation_complete",
                "generation": state["generation_number"],
                "bestFitness": best_fitness,
                "avgFitness": avg_fitness,
                "mutationRate": state["mutation_rate"],
                "crossoverRate": state["crossover_rate"],
                "stagnantCount": state["stagnant_count"],
            }
        )

    cleared = any(ind.termination_reason == "pellets_cleared" for ind in individuals)
    if cleared:
        state["done"] = True
        state["stop_reason"] = "pellets_cleared"
    elif state["generation_number"] >= state["max_generations"]:
        state["done"] = True
        state["stop_reason"] = "max_generations"

    return state


def _update_stagnant_count(state: GraphState) -> None:
    history = state["best_fitness_history"]
    if len(history) < 2:
        state["stagnant_count"] = 0
        return
    if history[-1] <= max(history[:-1]):
        state["stagnant_count"] += 1
    else:
        state["stagnant_count"] = 0


async def node_mutate_via_llm(state: GraphState) -> GraphState:
    run_id = state["run_id"]
    generation_number = state["generation_number"]
    recent_history = [
        {
            "generation": generation_number - len(state["best_fitness_history"]) + i + 1,
            "bestFitness": bf,
            "avgFitness": bf,  # avg not retained in this lightweight history list
        }
        for i, bf in enumerate(state["best_fitness_history"][-STAGNATION_WINDOW:])
    ]

    attempts = await llm_client.get_mutation(
        recent_history, state["mutation_rate"], state["crossover_rate"]
    )

    for attempt in attempts:
        await db.insert_llm_session(
            run_id=run_id,
            generation_number=generation_number,
            provider=attempt.provider,
            model=attempt.model,
            prompt=attempt.prompt,
            reasoning=attempt.reasoning,
            patch=attempt.patch,
            success=attempt.success,
            latency_ms=attempt.latency_ms,
        )

    final = attempts[-1]
    emit = state.get("emit")
    if emit is not None:
        await emit(
            {
                "type": "llm_mutation",
                "generation": generation_number,
                "provider": final.provider,
                "model": final.model,
                "reasoning": final.reasoning,
                "patch": final.patch,
                "success": final.success,
                "latencyMs": final.latency_ms,
            }
        )

    if final.success and final.patch:
        new_mutation_rate = final.patch.get("mutation_rate")
        new_crossover_rate = final.patch.get("crossover_rate")
        if isinstance(new_mutation_rate, (int, float)):
            state["mutation_rate"] = max(0.01, min(float(new_mutation_rate), 0.9))
        if isinstance(new_crossover_rate, (int, float)):
            state["crossover_rate"] = max(0.1, min(float(new_crossover_rate), 1.0))
        state["stagnant_count"] = 0

    await db.insert_audit_log(
        run_id,
        "llm_failover_cascade",
        {
            "generation": generation_number,
            "attempts": [a.provider for a in attempts],
            "finalProvider": final.provider,
        },
    )

    return state


async def node_select_and_reproduce(state: GraphState) -> GraphState:
    next_weights = ga.select_and_reproduce(
        population=state["individuals"],
        population_size=state["population_size"],
        mutation_rate=state["mutation_rate"],
        crossover_rate=state["crossover_rate"],
    )
    state["weights"] = next_weights
    return state


def _route_after_record_metrics(state: GraphState) -> str:
    if state.get("done"):
        return "done"
    if state["stagnant_count"] >= STAGNATION_WINDOW:
        return "mutate_via_llm"
    return "select_and_reproduce"


def build_graph():
    graph = StateGraph(GraphState)

    graph.add_node("init_population", node_init_population)
    graph.add_node("evaluate_population", node_evaluate_population)
    graph.add_node("record_metrics", node_record_metrics)
    graph.add_node("mutate_via_llm", node_mutate_via_llm)
    graph.add_node("select_and_reproduce", node_select_and_reproduce)

    graph.set_entry_point("init_population")
    graph.add_edge("init_population", "evaluate_population")
    graph.add_edge("evaluate_population", "record_metrics")

    graph.add_conditional_edges(
        "record_metrics",
        _route_after_record_metrics,
        {
            "done": END,
            "mutate_via_llm": "mutate_via_llm",
            "select_and_reproduce": "select_and_reproduce",
        },
    )

    graph.add_edge("mutate_via_llm", "select_and_reproduce")
    graph.add_edge("select_and_reproduce", "evaluate_population")

    return graph.compile()


async def run_evolutionary_loop(
    run_id: str,
    game_type: str,
    population_size: int,
    max_generations: int,
    emit: EventEmitter,
) -> None:
    """Entry point called as an asyncio background task from main.py."""
    compiled_graph = build_graph()
    initial_state: GraphState = {
        "run_id": run_id,
        "game_type": game_type,
        "population_size": population_size,
        "max_generations": max_generations,
        "emit": emit,
    }
    try:
        final_state = await compiled_graph.ainvoke(
            initial_state, config={"recursion_limit": max(100, max_generations * 10)}
        )
        await db.update_run_status(run_id, "completed")
        await emit(
            {
                "type": "run_complete",
                "status": "completed",
                "stopReason": final_state.get("stop_reason", "max_generations"),
                "finalGeneration": final_state.get("generation_number", 0),
                "bestFitness": (
                    max(final_state["best_fitness_history"])
                    if final_state.get("best_fitness_history")
                    else 0.0
                ),
            }
        )
    except Exception as exc:  # noqa: BLE001 - top-level run guard, must not crash the app
        logger.exception("Evolutionary loop for run %s failed", run_id)
        await db.update_run_status(run_id, "failed")
        await db.insert_audit_log(run_id, "run_failed", {"error": str(exc)})
        await emit({"type": "run_complete", "status": "failed", "error": str(exc)})
