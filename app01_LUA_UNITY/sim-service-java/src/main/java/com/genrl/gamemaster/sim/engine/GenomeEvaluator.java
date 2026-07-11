package com.genrl.gamemaster.sim.engine;

import org.springframework.stereotype.Component;

/**
 * Runs a full evaluation episode for a genome's weight vector: steps the
 * {@link PacmanSimulation} until a terminal condition or maxSteps is reached, then
 * computes fitness per contract:
 * {@code fitness = pellets_eaten*10 + steps_survived - (caught_by_ghost ? 50 : 0)}.
 *
 * <p>"score" mirrors pellets_eaten * 10 (a simple arcade-style score); "survived"
 * is true iff the agent was not caught by a ghost (covers both pellets_cleared and
 * max_steps outcomes).
 */
@Component
public class GenomeEvaluator {

    private static final long DEFAULT_SEED = 42L;
    private static final int PELLET_SCORE = 10;
    private static final int GHOST_CATCH_PENALTY = 50;

    public EvaluationResult evaluate(double[] weights, int maxSteps) {
        Maze maze = new Maze();
        PacmanSimulation simulation = new PacmanSimulation(maze, DEFAULT_SEED);

        TerminationReason reason = TerminationReason.MAX_STEPS;
        for (int i = 0; i < maxSteps; i++) {
            StepResult result = simulation.step(weights);
            if (result.terminal()) {
                reason = result.terminationReason();
                break;
            }
        }

        int pelletsEaten = simulation.pelletsEaten();
        int stepsSurvived = simulation.stepsTaken();
        boolean caughtByGhost = reason == TerminationReason.CAUGHT_BY_GHOST;

        double fitness = pelletsEaten * PELLET_SCORE
                + stepsSurvived
                - (caughtByGhost ? GHOST_CATCH_PENALTY : 0);

        int score = pelletsEaten * PELLET_SCORE;
        boolean survived = !caughtByGhost;

        return new EvaluationResult(fitness, score, stepsSurvived, survived, reason);
    }
}
