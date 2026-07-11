"""Standalone-runnable tests for ga.py's GA operators. No network, no DB."""

from __future__ import annotations

import numpy as np

from app import ga


def test_random_genome_shape():
    rng = np.random.default_rng(42)
    genome = ga.random_genome(rng)
    assert genome.shape == (ga.GENOME_LENGTH,)
    assert np.all(np.isfinite(genome))


def test_init_population_size():
    pop = ga.init_population(population_size=12, seed=1)
    assert len(pop) == 12
    assert all(w.shape == (ga.GENOME_LENGTH,) for w in pop)


def test_tournament_selection_returns_fittest_of_sample():
    individuals = [
        ga.Individual(genome_id=str(i), weights=np.zeros(4), fitness=float(i))
        for i in range(10)
    ]
    import random

    rng = random.Random(0)
    winner = ga.tournament_selection(individuals, k=len(individuals), rng=rng)
    # With k == population size, tournament selection must return the global best.
    assert winner.fitness == 9.0


def test_crossover_produces_recombination():
    rng = np.random.default_rng(7)
    a = np.ones(20)
    b = np.zeros(20)
    child_a, child_b = ga.crossover(a, b, crossover_rate=1.0, rng=rng, method="uniform")
    # crossover_rate=1.0 guarantees recombination happens (not a passthrough copy).
    assert not np.array_equal(child_a, a) or not np.array_equal(child_b, b)
    # Every gene in each child must have come from one of the two parents.
    assert all(v in (0.0, 1.0) for v in child_a)
    assert all(v in (0.0, 1.0) for v in child_b)


def test_crossover_single_point():
    rng = np.random.default_rng(3)
    a = np.arange(10, dtype=float)
    b = -np.arange(10, dtype=float)
    child_a, child_b = ga.crossover(a, b, crossover_rate=1.0, rng=rng, method="single_point")
    assert child_a.shape == a.shape
    assert child_b.shape == b.shape


def test_crossover_rate_zero_means_passthrough():
    rng = np.random.default_rng(5)
    a = np.ones(6)
    b = np.zeros(6)
    child_a, child_b = ga.crossover(a, b, crossover_rate=0.0, rng=rng)
    assert np.array_equal(child_a, a)
    assert np.array_equal(child_b, b)


def test_gaussian_mutation_changes_some_genes():
    rng = np.random.default_rng(2)
    genome = np.zeros(100)
    mutated = ga.gaussian_mutation(genome, mutation_rate=1.0, sigma=1.0, rng=rng)
    # With mutation_rate=1.0 every gene should be touched (near-certainly nonzero).
    assert not np.array_equal(mutated, genome)
    assert mutated.shape == genome.shape


def test_gaussian_mutation_zero_rate_is_noop():
    rng = np.random.default_rng(9)
    genome = np.arange(15, dtype=float)
    mutated = ga.gaussian_mutation(genome, mutation_rate=0.0, rng=rng)
    assert np.array_equal(mutated, genome)


def test_select_and_reproduce_preserves_population_size_and_elitism():
    individuals = [
        ga.Individual(genome_id=str(i), weights=np.full(ga.GENOME_LENGTH, float(i)), fitness=float(i))
        for i in range(8)
    ]
    next_gen = ga.select_and_reproduce(
        population=individuals,
        population_size=8,
        mutation_rate=0.1,
        crossover_rate=0.7,
        elitism=1,
        seed=123,
    )
    assert len(next_gen) == 8
    # The elite (best fitness = 7) genome should survive unmutated as the first entry.
    assert np.array_equal(next_gen[0], np.full(ga.GENOME_LENGTH, 7.0))


def test_summarize_fitness():
    individuals = [
        ga.Individual(genome_id="a", weights=np.zeros(1), fitness=10.0),
        ga.Individual(genome_id="b", weights=np.zeros(1), fitness=20.0),
        ga.Individual(genome_id="c", weights=np.zeros(1), fitness=30.0),
    ]
    best, avg = ga.summarize_fitness(individuals)
    assert best == 30.0
    assert avg == 20.0


def test_summarize_fitness_empty():
    assert ga.summarize_fitness([]) == (0.0, 0.0)
