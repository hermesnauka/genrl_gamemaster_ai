package com.genrl.gamemaster.sim.engine;

/**
 * The 4 actions the linear policy can choose between (contract: "4 actions:
 * up/down/left/right"). Ordinal order here IS the action index order used by the
 * per-action dot product against the genome's weights, so it must stay stable.
 */
public enum Direction {
    UP(0, -1),
    DOWN(0, 1),
    LEFT(-1, 0),
    RIGHT(1, 0);

    public final int dx;
    public final int dy;

    Direction(int dx, int dy) {
        this.dx = dx;
        this.dy = dy;
    }
}
