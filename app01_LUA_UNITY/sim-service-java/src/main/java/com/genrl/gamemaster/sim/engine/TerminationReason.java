package com.genrl.gamemaster.sim.engine;

/** Mirrors the contract's terminationReason string values exactly. */
public enum TerminationReason {
    PELLETS_CLEARED("pellets_cleared"),
    CAUGHT_BY_GHOST("caught_by_ghost"),
    MAX_STEPS("max_steps");

    private final String wireValue;

    TerminationReason(String wireValue) {
        this.wireValue = wireValue;
    }

    public String wireValue() {
        return wireValue;
    }
}
