package com.genrl.gamemaster.sim.engine;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

/**
 * Headless Pacman-clone game-loop: holds the mutable state for one evaluation run
 * (one genome) and advances it one step at a time given the genome's chosen
 * action. Termination conditions per contract: pellets_cleared / caught_by_ghost /
 * max_steps.
 */
public final class PacmanSimulation {

    private final Maze maze;
    private final List<Ghost> ghosts;
    private final Set<Position> remainingPellets;
    private final int totalPelletCount;
    private final Random random;

    private Position agentPosition;
    private int stepsTaken = 0;
    private int pelletsEaten = 0;
    private boolean caughtByGhost = false;

    public PacmanSimulation(Maze maze, long randomSeed) {
        this.maze = maze;
        this.random = new Random(randomSeed);
        this.remainingPellets = new HashSet<>();
        this.ghosts = new ArrayList<>();

        Position start = null;
        for (int y = 0; y < maze.height(); y++) {
            for (int x = 0; x < maze.width(); x++) {
                char c = maze.cellAt(x, y);
                switch (c) {
                    case 'P' -> start = new Position(x, y);
                    case 'G' -> ghosts.add(new Ghost(new Position(x, y)));
                    case '.' -> remainingPellets.add(new Position(x, y));
                    default -> {
                        // wall or empty floor, nothing to record
                    }
                }
            }
        }
        if (start == null) {
            throw new IllegalStateException("Maze has no 'P' agent start position");
        }
        this.agentPosition = start;
        this.totalPelletCount = remainingPellets.size();
    }

    /** Convenience constructor with a fixed default seed for reproducible evaluations. */
    public PacmanSimulation(Maze maze) {
        this(maze, 42L);
    }

    public double[] currentFeatures() {
        return FeatureExtractor.extract(maze, agentPosition, List.copyOf(remainingPellets), ghosts);
    }

    /**
     * Advances the simulation by one tick using the policy-selected action derived
     * from {@code weights}: moves the agent (if the target cell isn't a wall, else
     * the agent stays put), eats a pellet if present, moves each ghost, then checks
     * termination conditions in order: caught_by_ghost, pellets_cleared.
     */
    public StepResult step(double[] weights) {
        double[] features = currentFeatures();
        Direction action = LinearPolicy.selectAction(features, weights);

        Position candidate = agentPosition.moved(action);
        if (!maze.isWall(candidate.x(), candidate.y())) {
            agentPosition = candidate;
        }
        if (remainingPellets.remove(agentPosition)) {
            pelletsEaten++;
        }

        for (Ghost ghost : ghosts) {
            ghost.step(maze, agentPosition, random);
        }

        stepsTaken++;

        if (isCaughtByGhost()) {
            caughtByGhost = true;
            return StepResult.terminal(TerminationReason.CAUGHT_BY_GHOST);
        }
        if (remainingPellets.isEmpty()) {
            return StepResult.terminal(TerminationReason.PELLETS_CLEARED);
        }
        return StepResult.ongoing();
    }

    private boolean isCaughtByGhost() {
        for (Ghost ghost : ghosts) {
            if (ghost.position().equals(agentPosition)) {
                return true;
            }
        }
        return false;
    }

    public int stepsTaken() {
        return stepsTaken;
    }

    public int pelletsEaten() {
        return pelletsEaten;
    }

    public int totalPelletCount() {
        return totalPelletCount;
    }

    public boolean caughtByGhost() {
        return caughtByGhost;
    }

    public Position agentPosition() {
        return agentPosition;
    }
}
