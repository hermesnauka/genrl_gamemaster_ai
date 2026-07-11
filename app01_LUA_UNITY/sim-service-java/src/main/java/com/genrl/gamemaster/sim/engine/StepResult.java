package com.genrl.gamemaster.sim.engine;

/** Outcome of a single {@link PacmanSimulation#step(double[])} call. */
public record StepResult(boolean terminal, TerminationReason terminationReason) {

    public static StepResult ongoing() {
        return new StepResult(false, null);
    }

    public static StepResult terminal(TerminationReason reason) {
        return new StepResult(true, reason);
    }
}
