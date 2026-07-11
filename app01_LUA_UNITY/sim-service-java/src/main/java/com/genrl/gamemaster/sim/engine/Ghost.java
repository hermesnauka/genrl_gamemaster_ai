package com.genrl.gamemaster.sim.engine;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.random.RandomGenerator;

/**
 * A ghost with simple semi-random chase movement: with probability
 * {@link #CHASE_PROBABILITY} it takes the legal move that most reduces Manhattan
 * distance to the agent; otherwise it moves to a uniformly random legal neighbor.
 * Deterministic given a seeded {@link RandomGenerator}, so evaluations of the same
 * genome are reproducible.
 */
public final class Ghost {

    private static final double CHASE_PROBABILITY = 0.7;

    private Position position;

    public Ghost(Position start) {
        this.position = start;
    }

    public Position position() {
        return position;
    }

    public void step(Maze maze, Position agentPosition, RandomGenerator random) {
        List<Position> legalMoves = new ArrayList<>();
        for (Direction d : Direction.values()) {
            Position candidate = position.moved(d);
            if (!maze.isWall(candidate.x(), candidate.y())) {
                legalMoves.add(candidate);
            }
        }
        if (legalMoves.isEmpty()) {
            return; // boxed in, stay put
        }

        if (random.nextDouble() < CHASE_PROBABILITY) {
            position = Collections.min(legalMoves,
                    (a, b) -> Integer.compare(manhattan(a, agentPosition), manhattan(b, agentPosition)));
        } else {
            position = legalMoves.get(random.nextInt(legalMoves.size()));
        }
    }

    private static int manhattan(Position a, Position b) {
        return Math.abs(a.x() - b.x()) + Math.abs(a.y() - b.y());
    }
}
