"""Real GA operators over numpy weight vectors.

The genome for this demo is a flat weight vector that drives a linear policy
in sim-service-java (4 actions x N features -> dot product -> argmax). We
don't need to know the exact feature count here: it's fixed per-run and
derived from GENOME_LENGTH.

Implements:
- tournament_selection: pick the best of k random contestants
- crossover: single-point or uniform crossover on two parent vectors
- gaussian_mutation: add N(0, mutation_rate) noise per-gene, with probability
  mutation_rate of touching each gene (classic GA mutation, scaled by rate)
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field

import numpy as np

# Feature vector, must match sim-service-java's FeatureExtractor.FEATURE_COUNT
# exactly (see FeatureExtractor.java): [agent_x, agent_y, pellet_dx, pellet_dy,
# ghost_dx, ghost_dy, ghost_dist, wall_mask] = 8 features, times 4 actions
# (up/down/left/right) = 32 weights. Kept small and fixed so every genome in a
# run is comparable and sim-service-java's structural validator can check a
# fixed vector length.
NUM_FEATURES = 8
NUM_ACTIONS = 4
GENOME_LENGTH = NUM_FEATURES * NUM_ACTIONS

DEFAULT_MUTATION_RATE = 0.15
DEFAULT_CROSSOVER_RATE = 0.7
TOURNAMENT_SIZE = 3


@dataclass
class Individual:
    genome_id: str
    weights: np.ndarray
    fitness: float = 0.0
    score: int = 0
    steps: int = 0
    survived: bool = False
    termination_reason: str = "unevaluated"


def random_genome(rng: np.random.Generator, length: int = GENOME_LENGTH) -> np.ndarray:
    """A fresh, randomly initialized weight vector (small values, roughly
    centered on zero, so the initial policy isn't wildly biased)."""
    return rng.normal(loc=0.0, scale=0.5, size=length)


def init_population(population_size: int, seed: int | None = None) -> list[np.ndarray]:
    rng = np.random.default_rng(seed)
    return [random_genome(rng) for _ in range(population_size)]


def tournament_selection(
    population: list[Individual],
    k: int = TOURNAMENT_SIZE,
    rng: random.Random | None = None,
) -> Individual:
    """Pick k random individuals, return the fittest of them."""
    rng = rng or random
    contestants = rng.sample(population, k=min(k, len(population)))
    return max(contestants, key=lambda ind: ind.fitness)


def crossover(
    parent_a: np.ndarray,
    parent_b: np.ndarray,
    crossover_rate: float = DEFAULT_CROSSOVER_RATE,
    rng: np.random.Generator | None = None,
    method: str = "uniform",
) -> tuple[np.ndarray, np.ndarray]:
    """Uniform or single-point crossover. With probability (1 - crossover_rate)
    the parents pass through unchanged (a standard GA convention: crossover_rate
    is the probability that crossover happens at all for a given pair)."""
    rng = rng or np.random.default_rng()
    if rng.random() > crossover_rate:
        return parent_a.copy(), parent_b.copy()

    if method == "single_point":
        point = int(rng.integers(1, len(parent_a)))
        child_a = np.concatenate([parent_a[:point], parent_b[point:]])
        child_b = np.concatenate([parent_b[:point], parent_a[point:]])
    else:  # uniform crossover
        mask = rng.random(len(parent_a)) < 0.5
        child_a = np.where(mask, parent_a, parent_b)
        child_b = np.where(mask, parent_b, parent_a)

    return child_a, child_b


def gaussian_mutation(
    genome: np.ndarray,
    mutation_rate: float = DEFAULT_MUTATION_RATE,
    sigma: float = 0.3,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Per-gene mutation: with probability `mutation_rate`, add Gaussian noise
    N(0, sigma) to that gene. Returns a new array (does not mutate in place)."""
    rng = rng or np.random.default_rng()
    mutated = genome.copy()
    mutate_mask = rng.random(len(genome)) < mutation_rate
    noise = rng.normal(loc=0.0, scale=sigma, size=len(genome))
    mutated[mutate_mask] += noise[mutate_mask]
    return mutated


def select_and_reproduce(
    population: list[Individual],
    population_size: int,
    mutation_rate: float,
    crossover_rate: float,
    elitism: int = 1,
    seed: int | None = None,
) -> list[np.ndarray]:
    """Full generational replacement: keep `elitism` best genomes unmutated,
    fill the rest via tournament selection -> crossover -> mutation."""
    rng_np = np.random.default_rng(seed)
    rng_py = random.Random(seed)

    ranked = sorted(population, key=lambda ind: ind.fitness, reverse=True)
    next_gen: list[np.ndarray] = [ind.weights.copy() for ind in ranked[:elitism]]

    while len(next_gen) < population_size:
        parent_a = tournament_selection(population, rng=rng_py)
        parent_b = tournament_selection(population, rng=rng_py)
        child_a, child_b = crossover(
            parent_a.weights, parent_b.weights, crossover_rate=crossover_rate, rng=rng_np
        )
        child_a = gaussian_mutation(child_a, mutation_rate=mutation_rate, rng=rng_np)
        child_b = gaussian_mutation(child_b, mutation_rate=mutation_rate, rng=rng_np)
        next_gen.append(child_a)
        if len(next_gen) < population_size:
            next_gen.append(child_b)

    return next_gen[:population_size]


def summarize_fitness(population: list[Individual]) -> tuple[float, float]:
    """Returns (best_fitness, avg_fitness) for a population."""
    if not population:
        return 0.0, 0.0
    fitnesses = [ind.fitness for ind in population]
    return max(fitnesses), sum(fitnesses) / len(fitnesses)
