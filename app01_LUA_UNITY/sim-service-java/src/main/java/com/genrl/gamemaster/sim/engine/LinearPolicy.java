package com.genrl.gamemaster.sim.engine;

/**
 * The genome's {@code weights} array drives a simple linear policy (contract):
 * "dot with weights per action (4 actions), pick argmax". Weights are laid out
 * row-major per action in {@link Direction} ordinal order: the first
 * {@link FeatureExtractor#FEATURE_COUNT} entries are UP's weight row, the next
 * FEATURE_COUNT are DOWN's, then LEFT's, then RIGHT's. Total required length is
 * {@link #WEIGHTS_LENGTH}.
 */
public final class LinearPolicy {

    public static final int ACTION_COUNT = Direction.values().length;
    public static final int WEIGHTS_LENGTH = FeatureExtractor.FEATURE_COUNT * ACTION_COUNT;

    private LinearPolicy() {
    }

    /**
     * Computes the dot product of the feature vector against each action's weight
     * row and returns the argmax action. Ties are broken by preferring the lower
     * {@link Direction} ordinal (stable, deterministic).
     */
    public static Direction selectAction(double[] features, double[] weights) {
        if (weights.length != WEIGHTS_LENGTH) {
            throw new IllegalArgumentException(
                    "weights must have length " + WEIGHTS_LENGTH + " but was " + weights.length);
        }
        Direction[] directions = Direction.values();
        Direction best = directions[0];
        double bestScore = Double.NEGATIVE_INFINITY;

        for (int a = 0; a < directions.length; a++) {
            double score = 0.0;
            int offset = a * FeatureExtractor.FEATURE_COUNT;
            for (int i = 0; i < features.length; i++) {
                score += features[i] * weights[offset + i];
            }
            if (score > bestScore) {
                bestScore = score;
                best = directions[a];
            }
        }
        return best;
    }
}
