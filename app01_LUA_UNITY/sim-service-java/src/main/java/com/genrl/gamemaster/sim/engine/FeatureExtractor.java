package com.genrl.gamemaster.sim.engine;

import java.util.List;

/**
 * Builds the feature vector the linear policy dot-products against the genome's
 * per-action weight row (contract: "compute a feature vector from the grid (agent
 * pos, nearest-pellet direction, nearest-ghost direction, wall mask)").
 *
 * <p>Concrete, fixed feature vector layout (length {@link #FEATURE_COUNT} = 8),
 * every value normalized to roughly [-1, 1] so no single feature dominates purely
 * from scale:
 * <pre>
 *   [0] agentX normalized to [0,1]                (x / (width-1))
 *   [1] agentY normalized to [0,1]                (y / (height-1))
 *   [2] nearest-pellet dx sign, in {-1, 0, 1}
 *   [3] nearest-pellet dy sign, in {-1, 0, 1}
 *   [4] nearest-ghost dx sign, in {-1, 0, 1}
 *   [5] nearest-ghost dy sign, in {-1, 0, 1}
 *   [6] nearest-ghost Manhattan distance, normalized by (width+height)
 *   [7] wall mask packed as a single scalar: sum over the 4 directions of
 *       (1 if wall else 0) * 2^ordinal, then scaled to [0,1] by /15.0
 * </pre>
 * This exact layout is a policy-network contract in itself: every genome's weights
 * array must be {@code FEATURE_COUNT * ACTION_COUNT} long (see
 * {@link LinearPolicy#WEIGHTS_LENGTH}), row-major per action in {@link Direction}
 * ordinal order.
 */
public final class FeatureExtractor {

    public static final int FEATURE_COUNT = 8;

    private FeatureExtractor() {
    }

    public static double[] extract(Maze maze, Position agent, List<Position> pellets, List<Ghost> ghosts) {
        double[] f = new double[FEATURE_COUNT];

        f[0] = maze.width() > 1 ? (double) agent.x() / (maze.width() - 1) : 0.0;
        f[1] = maze.height() > 1 ? (double) agent.y() / (maze.height() - 1) : 0.0;

        Position nearestPellet = nearest(agent, pellets);
        if (nearestPellet != null) {
            f[2] = Integer.signum(nearestPellet.x() - agent.x());
            f[3] = Integer.signum(nearestPellet.y() - agent.y());
        }

        Position nearestGhostPos = null;
        int nearestGhostDist = Integer.MAX_VALUE;
        for (Ghost g : ghosts) {
            int d = manhattan(agent, g.position());
            if (d < nearestGhostDist) {
                nearestGhostDist = d;
                nearestGhostPos = g.position();
            }
        }
        if (nearestGhostPos != null) {
            f[4] = Integer.signum(nearestGhostPos.x() - agent.x());
            f[5] = Integer.signum(nearestGhostPos.y() - agent.y());
            f[6] = (double) nearestGhostDist / (maze.width() + maze.height());
        }

        int wallMask = 0;
        Direction[] directions = Direction.values();
        for (int i = 0; i < directions.length; i++) {
            Position candidate = agent.moved(directions[i]);
            if (maze.isWall(candidate.x(), candidate.y())) {
                wallMask |= (1 << i);
            }
        }
        f[7] = wallMask / 15.0; // 4 bits -> max 15

        return f;
    }

    private static Position nearest(Position from, List<Position> candidates) {
        Position best = null;
        int bestDist = Integer.MAX_VALUE;
        for (Position p : candidates) {
            int d = manhattan(from, p);
            if (d < bestDist) {
                bestDist = d;
                best = p;
            }
        }
        return best;
    }

    private static int manhattan(Position a, Position b) {
        return Math.abs(a.x() - b.x()) + Math.abs(a.y() - b.y());
    }
}
