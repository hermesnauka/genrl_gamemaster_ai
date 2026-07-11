package com.genrl.gamemaster.sim.engine;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class LinearPolicyTest {

    @Test
    void selectActionPicksTheHighestScoringDirection() {
        double[] features = new double[FeatureExtractor.FEATURE_COUNT];
        features[0] = 1.0; // only the first feature is non-zero

        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH];
        // RIGHT is Direction ordinal 3; give its row a strongly positive weight on
        // feature 0 and every other row a negative weight on feature 0.
        for (int a = 0; a < LinearPolicy.ACTION_COUNT; a++) {
            int offset = a * FeatureExtractor.FEATURE_COUNT;
            weights[offset] = (Direction.values()[a] == Direction.RIGHT) ? 5.0 : -5.0;
        }

        assertEquals(Direction.RIGHT, LinearPolicy.selectAction(features, weights));
    }

    @Test
    void selectActionRejectsWrongLengthWeights() {
        double[] features = new double[FeatureExtractor.FEATURE_COUNT];
        double[] badWeights = new double[LinearPolicy.WEIGHTS_LENGTH - 1];

        assertThrows(IllegalArgumentException.class, () -> LinearPolicy.selectAction(features, badWeights));
    }

    @Test
    void selectActionBreaksTiesByLowerOrdinal() {
        double[] features = new double[FeatureExtractor.FEATURE_COUNT]; // all zero -> every row scores 0
        double[] weights = new double[LinearPolicy.WEIGHTS_LENGTH]; // all zero too

        // With an all-zero feature vector, every action's dot product is 0 regardless
        // of weights, so the argmax must resolve to the first ordinal: UP.
        assertEquals(Direction.UP, LinearPolicy.selectAction(features, weights));
    }
}
