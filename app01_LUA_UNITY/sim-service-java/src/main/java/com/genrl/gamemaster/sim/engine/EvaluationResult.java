package com.genrl.gamemaster.sim.engine;

/** Full outcome of evaluating one genome for up to maxSteps ticks. */
public record EvaluationResult(
        double fitness,
        int score,
        int steps,
        boolean survived,
        TerminationReason terminationReason) {
}
