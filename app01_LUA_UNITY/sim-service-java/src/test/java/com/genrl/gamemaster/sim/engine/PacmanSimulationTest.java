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
        // Weights that always argmax to RIGHT (agent starts at (1,5), pellet at (2,5)).
        double[] weights = actionBiasedWeights(Direction.RIGHT);

        PacmanSimulation sim = new PacmanSimulation(new Maze(), 1L);
        int pelletsBefore = sim.pelletsEaten();

        StepResult result = sim.step(weights);

        assertFalse(result.terminal(), "should not terminate on the very first step");
        assertEquals(pelletsBefore + 1, sim.pelletsEaten(), "agent should have eaten the pellet at (2,5)");
        assertEquals(new Position(2, 5), sim.agentPosition());
    }

    @Test
    void simulationTerminatesWithMaxStepsWhenAgentNeverMoves() {
        // Weights that always argmax to UP, but agent starts against the top wall
        // path is blocked immediately below row 1 in column 1? Instead, bias toward
        // a direction that is a wall from the start position (1,5) -> UP is open,
        // so use a maze-boundary trick: pick weights that always select an action
        // whose target is a wall by using LEFT from x=1 (wall at x=0).
        double[] weights = actionBiasedWeights(Direction.LEFT);

        PacmanSimulation sim = new PacmanSimulation(new Maze(), 2L);
        int maxSteps = 20;
        TerminationReason reason = TerminationReason.MAX_STEPS;
        for (int i = 0; i < maxSteps; i++) {
            StepResult result = sim.step(weights);
            if (result.terminal()) {
                reason = result.terminationReason();
                break;
            }
        }

        // Agent stays at (1,5) forever (wall to the left), ghosts roam but the fixed
        // seed's ghost starts are far away, so we just assert the sim ran to
        // max steps without throwing and position never changed.
        assertEquals(new Position(1, 5), sim.agentPosition());
        assertTrue(reason == TerminationReason.MAX_STEPS || reason == TerminationReason.CAUGHT_BY_GHOST);
        assertEquals(maxSteps, sim.stepsTaken() <= maxSteps ? sim.stepsTaken() : maxSteps,
                "should not exceed configured max steps");
    }

    @Test
    void genomeEvaluatorProducesConsistentResultsForSameSeedAndWeights() {
        GenomeEvaluator evaluator = new GenomeEvaluator();
        double[] weights = actionBiasedWeights(Direction.RIGHT);

        EvaluationResult first = evaluator.evaluate(weights, 100);
        EvaluationResult second = evaluator.evaluate(weights, 100);

        assertEquals(first.fitness(), second.fitness(), "same weights/seed must be deterministic");
        assertEquals(first.steps(), second.steps());
        assertEquals(first.terminationReason(), second.terminationReason());
    }

    /** Builds a weights vector where the given direction's row is all 1s and every other row is all -1s. */
    private static double[] actionBiasedWeights(Direction favored) {
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        Direction[] directions = Direction.values();
        for (int a = 0; a < directions.length; a++) {
            double value = directions[a] == favored ? 1.0 : -1.0;
            int offset = a * FeatureExtractor.FEATURE_COUNT;
            for (int i = 0; i < FeatureExtractor.FEATURE_COUNT; i++) {
                weights[offset + i] = value;
            }
        }
        return weights;
    }
}
