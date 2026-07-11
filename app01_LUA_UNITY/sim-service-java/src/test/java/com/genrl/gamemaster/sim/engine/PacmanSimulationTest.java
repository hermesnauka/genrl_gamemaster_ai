package com.genrl.gamemaster.sim.engine;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PacmanSimulationTest {

    @Test
    void mazeHasExactlyFifteenPelletsAndOneAgentStart() {
        Maze maze = new Maze();
        int pellets = 0;
        int agentStarts = 0;
        int ghostStarts = 0;
        for (int y = 0; y < maze.height(); y++) {
            for (int x = 0; x < maze.width(); x++) {
                char c = maze.cellAt(x, y);
                if (c == '.') pellets++;
                if (c == 'P') agentStarts++;
                if (c == 'G') ghostStarts++;
            }
        }
        assertEquals(15, pellets);
        assertEquals(1, agentStarts);
        assertEquals(2, ghostStarts);
    }

    @Test
    void stepEatsPelletWhenAgentMovesOntoIt() {
        // Agent starts at (1,5); there is a pellet at (2,5), directly to the RIGHT,
        // and a wall immediately to the LEFT/UP/DOWN-adjacent cells are open floor.
        // Force RIGHT deterministically regardless of the real feature values by
        // giving RIGHT's weight row a huge constant bias (feature index 7, the wall
        // mask, is always in [0,1] and never negative, so a large positive weight
        // there guarantees RIGHT's score dominates every other row's same-signed
        // contribution).
        double[] weights = biasedTowards(Direction.RIGHT);

        PacmanSimulation sim = new PacmanSimulation(new Maze(), 1L);
        int pelletsBefore = sim.pelletsEaten();

        StepResult result = sim.step(weights);

        assertFalse(result.terminal(), "should not terminate on the very first step");
        assertEquals(pelletsBefore + 1, sim.pelletsEaten(), "agent should have eaten the pellet at (2,5)");
        assertEquals(new Position(2, 5), sim.agentPosition());
    }

    @Test
    void stepDoesNotMoveAgentIntoAWall() {
        // Agent starts at (1,5); (0,5) is the border wall. Force LEFT and confirm
        // the agent's position is unchanged (bumping into a wall is a no-op move).
        double[] weights = biasedTowards(Direction.LEFT);

        PacmanSimulation sim = new PacmanSimulation(new Maze(), 2L);
        StepResult result = sim.step(weights);

        assertFalse(result.terminal());
        assertEquals(new Position(1, 5), sim.agentPosition(), "agent must not move through a wall");
        assertEquals(1, sim.stepsTaken());
    }

    @Test
    void genomeEvaluatorProducesConsistentResultsForSameSeedAndWeights() {
        GenomeEvaluator evaluator = new GenomeEvaluator();
        double[] weights = biasedTowards(Direction.RIGHT);

        EvaluationResult first = evaluator.evaluate(weights, 100);
        EvaluationResult second = evaluator.evaluate(weights, 100);

        assertEquals(first.fitness(), second.fitness(), "same weights/seed must be deterministic");
        assertEquals(first.steps(), second.steps());
        assertEquals(first.terminationReason(), second.terminationReason());
    }

    @Test
    void genomeEvaluatorRunsToMaxStepsWhenSurvivable() {
        // All-zero weights -> LinearPolicy ties -> always picks UP (lowest ordinal).
        // Agent starts at (1,5); UP leads towards open floor/pellets, not immediately
        // fatal, but regardless of outcome the evaluator must never exceed maxSteps.
        GenomeEvaluator evaluator = new GenomeEvaluator();
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];

        EvaluationResult result = evaluator.evaluate(weights, 30);

        assertTrue(result.steps() <= 30, "evaluator must never exceed the requested maxSteps");
    }

    /**
     * Builds a weights vector where {@code favored}'s row has a large positive
     * weight on feature index 7 (the wall mask, always in [0,1]) and every other
     * row has a large negative weight there, with all other feature weights zero.
     * Since feature 7 is always non-negative, this guarantees favored's score
     * (large positive * non-negative feature) strictly dominates every other
     * row's score (large negative * the same non-negative feature) whenever
     * feature 7 > 0, and ties resolve to favored only if favored has the lowest
     * ordinal among equally-scored actions when feature 7 == 0. Tests using this
     * helper choose start positions where feature 7 > 0 is guaranteed (agent
     * adjacent to at least one wall), so the bias is unambiguous.
     */
    private static double[] biasedTowards(Direction favored) {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        int wallMaskFeatureIndex = 7;
        Direction[] directions = Direction.values();
        for (int a = 0; a < directions.length; a++) {
            int offset = a * FeatureExtractor.FEATURE_COUNT;
            weights[offset + wallMaskFeatureIndex] = (directions[a] == favored) ? 1000.0 : -1000.0;
        }
        return weights;
    }
}
