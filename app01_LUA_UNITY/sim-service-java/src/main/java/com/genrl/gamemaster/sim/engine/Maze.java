package com.genrl.gamemaster.sim.engine;

/**
 * Fixed 15x11 Pacman-style maze layout, shared (read-only) by every evaluation.
 *
 * Legend:
 *   '#' = wall
 *   '.' = pellet
 *   ' ' = open floor (no pellet)
 *   'P' = agent start position
 *   'G' = ghost start position (first ghost gets row-major first 'G', second gets the next)
 *
 * The border is a solid wall ring, matching a classic Pacman-clone boundary.
 * There are exactly 15 pellets ('.') laid out around the interior.
 */
public final class Maze {

    public static final int WIDTH = 15;
    public static final int HEIGHT = 11;


    // 11 rows x 15 cols. Exactly 15 pellets ('.'), 1 agent start ('P'), 2 ghost
    // starts ('G'). Verified reachable from P via BFS (see PLAN notes / generation script).
    private static final String[] LAYOUT = {
        "###############",
        "#.   .   .  G.#",
        "#  #   #   #  #",
        "#. # . # . # .#",
        "#  #       #  #",
        "#P.          .#",
        "#  #       #  #",
        "#. # . # . # .#",
        "#  #   #   #  #",
        "#    .      G #",

    // // 11 rows x 15 cols
    // private static final String[] LAYOUT = {
    //     "###############",
    //     "#P............#",
    //     "#.###.###.###.#",
    //     "#.............#",
    //     "#.##.#####.##.#",
    //     "#....#. G#....#",
    //     "#.##.#####.##.#",
    //     "#.............#",
    //     "#.###.###.###.#",
    //     "#.....G......#",
    //     "###############"
    };

    private final char[][] grid;

    public Maze() {
        if (LAYOUT.length != HEIGHT) {
            throw new IllegalStateException("Maze layout must have " + HEIGHT + " rows");
        }
        grid = new char[HEIGHT][WIDTH];
        for (int y = 0; y < HEIGHT; y++) {
            String row = LAYOUT[y];
            for (int x = 0; x < WIDTH; x++) {
                grid[y][x] = x < row.length() ? row.charAt(x) : ' ';
            }
        }
    }

    public boolean isWall(int x, int y) {
        if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) {
            return true;
        }
        return grid[y][x] == '#';
    }

    public char cellAt(int x, int y) {
        return grid[y][x];
    }

    public int width() {
        return WIDTH;
    }

    public int height() {
        return HEIGHT;
    }
}
