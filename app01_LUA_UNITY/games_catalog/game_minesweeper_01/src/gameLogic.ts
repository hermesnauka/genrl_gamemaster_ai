import { Cell, CellState } from './types';

export function createEmptyGrid(rows: number, cols: number): Cell[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      row: r,
      col: c,
      isMine: false,
      adjacentMines: 0,
      state: 'hidden' as CellState,
    }))
  );
}

export function placeMines(
  grid: Cell[][],
  rows: number,
  cols: number,
  mines: number,
  safeRow: number,
  safeCol: number
): Cell[][] {
  const newGrid = grid.map(row => row.map(cell => ({ ...cell })));

  // Build safe zone (3x3 around first click)
  const safeSet = new Set<string>();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = safeRow + dr;
      const c = safeCol + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        safeSet.add(`${r},${c}`);
      }
    }
  }

  const totalCells = rows * cols;
  const available = Array.from({ length: totalCells }, (_, i) => i).filter(
    i => !safeSet.has(`${Math.floor(i / cols)},${i % cols}`)
  );

  // Fisher-Yates shuffle for mine placement
  const mineCount = Math.min(mines, available.length);
  for (let i = available.length - 1; i > available.length - 1 - mineCount; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }

  const minePositions = available.slice(available.length - mineCount);
  minePositions.forEach(pos => {
    const r = Math.floor(pos / cols);
    const c = pos % cols;
    newGrid[r][c].isMine = true;
  });

  // Calculate adjacent mine counts
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!newGrid[r][c].isMine) {
        newGrid[r][c].adjacentMines = countAdjacentMines(newGrid, r, c, rows, cols);
      }
    }
  }

  return newGrid;
}

function countAdjacentMines(
  grid: Cell[][],
  row: number,
  col: number,
  rows: number,
  cols: number
): number {
  let count = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols && grid[r][c].isMine) {
        count++;
      }
    }
  }
  return count;
}

export function revealCell(
  grid: Cell[][],
  row: number,
  col: number,
  rows: number,
  cols: number
): Cell[][] {
  const newGrid = grid.map(r => r.map(cell => ({ ...cell })));
  floodFill(newGrid, row, col, rows, cols);
  return newGrid;
}

function floodFill(
  grid: Cell[][],
  row: number,
  col: number,
  rows: number,
  cols: number
): void {
  const stack: [number, number][] = [[row, col]];
  const visited = new Set<string>();

  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    const key = `${r},${c}`;
    if (visited.has(key)) continue;
    visited.add(key);

    const cell = grid[r][c];
    if (cell.state === 'flagged' || cell.state === 'question') continue;
    if (cell.state === 'revealed') continue;
    if (cell.isMine) continue;

    cell.state = 'revealed';

    if (cell.adjacentMines === 0) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            stack.push([nr, nc]);
          }
        }
      }
    }
  }
}

export function chordReveal(
  grid: Cell[][],
  row: number,
  col: number,
  rows: number,
  cols: number
): { grid: Cell[][]; hitMine: boolean } {
  const cell = grid[row][col];
  if (cell.state !== 'revealed' || cell.adjacentMines === 0) {
    return { grid, hitMine: false };
  }

  // Count flags around cell
  let flagCount = 0;
  const neighbors: [number, number][] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) {
        neighbors.push([r, c]);
        if (grid[r][c].state === 'flagged') flagCount++;
      }
    }
  }

  if (flagCount !== cell.adjacentMines) return { grid, hitMine: false };

  let newGrid = grid.map(r => r.map(c => ({ ...c })));
  let hitMine = false;

  for (const [r, c] of neighbors) {
    if (newGrid[r][c].state === 'hidden') {
      if (newGrid[r][c].isMine) {
        hitMine = true;
        newGrid[r][c].state = 'revealed';
        newGrid[r][c].exploded = true;
      } else {
        newGrid = revealCell(newGrid, r, c, rows, cols);
      }
    }
  }

  return { grid: newGrid, hitMine };
}

export function revealAllMines(grid: Cell[][]): Cell[][] {
  return grid.map(row =>
    row.map(cell => {
      if (cell.isMine) {
        if (cell.state === 'flagged') return { ...cell }; // keep correct flags
        return { ...cell, state: 'revealed' as CellState };
      }
      // Mark incorrect flags
      if (cell.state === 'flagged' && !cell.isMine) {
        return { ...cell, state: 'revealed' as CellState, exploded: true };
      }
      return { ...cell };
    })
  );
}

export function checkWin(grid: Cell[][], rows: number, cols: number, totalMines: number): boolean {
  let revealedCount = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c].state === 'revealed') revealedCount++;
    }
  }
  return revealedCount === rows * cols - totalMines;
}

export function countFlags(grid: Cell[][]): number {
  return grid.flat().filter(c => c.state === 'flagged').length;
}
