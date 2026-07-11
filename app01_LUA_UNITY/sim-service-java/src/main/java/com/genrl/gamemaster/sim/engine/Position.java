package com.genrl.gamemaster.sim.engine;

/** Simple immutable grid coordinate. */
public record Position(int x, int y) {

    public Position moved(Direction direction) {
        return new Position(x + direction.dx, y + direction.dy);
    }
}
