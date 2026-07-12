import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type Difficulty = 'beginner' | 'intermediate' | 'expert';
type GameStatus = 'idle' | 'playing' | 'won' | 'lost';

interface Cell {
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  adjacentMines: number;
}

interface Config {
  rows: number;
  cols: number;
  mines: number;
  label: string;
}

const DIFFICULTIES: Record<Difficulty, Config> = {
  beginner: { rows: 9, cols: 9, mines: 10, label: 'Beginner' },
  intermediate: { rows: 16, cols: 16, mines: 40, label: 'Intermediate' },
  expert: { rows: 16, cols: 30, mines: 99, label: 'Expert' },
};

const NUMBER_COLORS = [
  '',
  'text-blue-600',
  'text-green-600',
  'text-red-600',
  'text-indigo-800',
  'text-rose-800',
  'text-teal-600',
  'text-slate-900',
  'text-gray-600',
];

function createEmptyBoard(rows: number, cols: number): Cell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      isMine: false,
      isRevealed: false,
      isFlagged: false,
      adjacentMines: 0,
    }))
  );
}

function getNeighbors(row: number, col: number, rows: number, cols: number): [number, number][] {
  const neighbors: [number, number][] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        neighbors.push([nr, nc]);
      }
    }
  }
  return neighbors;
}

function placeMines(
  board: Cell[][],
  rows: number,
  cols: number,
  mineCount: number,
  safeRow: number,
  safeCol: number
): Cell[][] {
  // Create a new board copy so we don't mutate
  const newBoard = board.map((r) => r.map((c) => ({ ...c })));

  // Safe zone: the first clicked cell AND its neighbors (for a nice cascade opening)
  const safeZone = new Set<string>();
  safeZone.add(`${safeRow},${safeCol}`);
  for (const [nr, nc] of getNeighbors(safeRow, safeCol, rows, cols)) {
    safeZone.add(`${nr},${nc}`);
  }

  // Collect all positions that are allowed to be mines
  const candidates: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!safeZone.has(`${r},${c}`)) {
        candidates.push([r, c]);
      }
    }
  }

  // If there aren't enough candidates (extreme small board edge case), shrink safe zone to just the clicked cell
  let actualCandidates = candidates;
  if (candidates.length < mineCount) {
    actualCandidates = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!(r === safeRow && c === safeCol)) {
          actualCandidates.push([r, c]);
        }
      }
    }
  }

  // Shuffle candidates (Fisher-Yates) and pick first `mineCount`
  for (let i = actualCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [actualCandidates[i], actualCandidates[j]] = [actualCandidates[j], actualCandidates[i]];
  }

  for (let i = 0; i < mineCount; i++) {
    const [r, c] = actualCandidates[i];
    newBoard[r][c].isMine = true;
  }

  // Calculate adjacent mines
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (newBoard[r][c].isMine) continue;
      let count = 0;
      for (const [nr, nc] of getNeighbors(r, c, rows, cols)) {
        if (newBoard[nr][nc].isMine) count++;
      }
      newBoard[r][c].adjacentMines = count;
    }
  }

  return newBoard;
}

function revealCell(board: Cell[][], row: number, col: number, rows: number, cols: number): Cell[][] {
  const newBoard = board.map((r) => r.map((c) => ({ ...c })));
  const stack: [number, number][] = [[row, col]];
  const visited = new Set<string>();

  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    const key = `${r},${c}`;
    if (visited.has(key)) continue;
    visited.add(key);

    const cell = newBoard[r][c];
    if (cell.isRevealed || cell.isFlagged) continue;
    cell.isRevealed = true;

    // Flood fill for 0-adjacent cells
    if (cell.adjacentMines === 0 && !cell.isMine) {
      for (const [nr, nc] of getNeighbors(r, c, rows, cols)) {
        if (!newBoard[nr][nc].isRevealed && !newBoard[nr][nc].isFlagged) {
          stack.push([nr, nc]);
        }
      }
    }
  }

  return newBoard;
}

function revealAllMines(board: Cell[][]): Cell[][] {
  return board.map((row) =>
    row.map((cell) =>
      cell.isMine ? { ...cell, isRevealed: true } : { ...cell }
    )
  );
}

function countFlags(board: Cell[][]): number {
  let count = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.isFlagged) count++;
    }
  }
  return count;
}

function checkWin(board: Cell[][]): boolean {
  for (const row of board) {
    for (const cell of row) {
      if (!cell.isMine && !cell.isRevealed) return false;
    }
  }
  return true;
}

function toggleFlag(board: Cell[][], row: number, col: number): Cell[][] {
  const newBoard = board.map((r) => r.map((c) => ({ ...c })));
  const cell = newBoard[row][col];
  if (cell.isRevealed) return newBoard;
  cell.isFlagged = !cell.isFlagged;
  return newBoard;
}

export default function App() {
  const [difficulty, setDifficulty] = useState<Difficulty>('beginner');
  const config = DIFFICULTIES[difficulty];

  const [board, setBoard] = useState<Cell[][]>(() => createEmptyBoard(config.rows, config.cols));
  const [gameStatus, setGameStatus] = useState<GameStatus>('idle');
  const [minesPlaced, setMinesPlaced] = useState(false);
  const [time, setTime] = useState(0);
  const [faceState, setFaceState] = useState<'smile' | 'surprised' | 'dead' | 'cool'>('smile');
  const [explodedCell, setExplodedCell] = useState<[number, number] | null>(null);

  const timerRef = useRef<number | null>(null);

  const flagsCount = useMemo(() => countFlags(board), [board]);
  const minesRemaining = config.mines - flagsCount;

  const resetGame = useCallback(
    (diff: Difficulty = difficulty) => {
      const cfg = DIFFICULTIES[diff];
      setBoard(createEmptyBoard(cfg.rows, cfg.cols));
      setGameStatus('idle');
      setMinesPlaced(false);
      setTime(0);
      setFaceState('smile');
      setExplodedCell(null);
      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    },
    [difficulty]
  );

  // Handle difficulty change
  useEffect(() => {
    resetGame(difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty]);

  // Timer effect
  useEffect(() => {
    if (gameStatus === 'playing') {
      timerRef.current = window.setInterval(() => {
        setTime((t) => (t < 999 ? t + 1 : t));
      }, 1000);
    }
    return () => {
      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [gameStatus]);

  const handleReveal = useCallback(
    (row: number, col: number) => {
      if (gameStatus === 'won' || gameStatus === 'lost') return;
      const cell = board[row][col];
      if (cell.isFlagged || cell.isRevealed) return;

      let currentBoard = board;

      // First click: place mines, ensuring this cell is safe
      if (!minesPlaced) {
        currentBoard = placeMines(board, config.rows, config.cols, config.mines, row, col);
        setMinesPlaced(true);
        setGameStatus('playing');
      }

      // If clicked a mine, lose
      if (currentBoard[row][col].isMine) {
        const revealed = revealAllMines(currentBoard);
        setBoard(revealed);
        setExplodedCell([row, col]);
        setGameStatus('lost');
        setFaceState('dead');
        return;
      }

      // Otherwise reveal the cell (with flood fill)
      const newBoard = revealCell(currentBoard, row, col, config.rows, config.cols);
      setBoard(newBoard);

      if (checkWin(newBoard)) {
        // Auto-flag remaining mines on win
        const finalBoard = newBoard.map((r) =>
          r.map((c) => (c.isMine && !c.isFlagged ? { ...c, isFlagged: true } : c))
        );
        setBoard(finalBoard);
        setGameStatus('won');
        setFaceState('cool');
      }
    },
    [board, gameStatus, minesPlaced, config]
  );

  const handleFlag = useCallback(
    (row: number, col: number, e: React.MouseEvent) => {
      e.preventDefault();
      if (gameStatus === 'won' || gameStatus === 'lost') return;
      if (!minesPlaced) return; // no flagging before first click? Allow it? Let's allow but start no. We'll allow after game starts.
      const cell = board[row][col];
      if (cell.isRevealed) return;
      setBoard(toggleFlag(board, row, col));
    },
    [board, gameStatus, minesPlaced]
  );

  const faceForStatus = (() => {
    if (faceState === 'dead') return '😵';
    if (faceState === 'cool') return '😎';
    if (faceState === 'surprised') return '😮';
    return '🙂';
  })();

  const formatNumber = (n: number) => {
    const clamped = Math.max(-99, Math.min(999, n));
    if (clamped < 0) {
      return '-' + String(Math.abs(clamped)).padStart(2, '0');
    }
    return String(clamped).padStart(3, '0');
  };

  // Cell size based on difficulty for nicer layout
  const cellSizePx = difficulty === 'expert' ? 28 : 32;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-900 p-4 sm:p-8 flex flex-col items-center">
      <div className="w-full max-w-fit">
        <header className="mb-6 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-rose-300 to-pink-400 tracking-tight">
            Minesweeper
          </h1>
          <p className="text-slate-400 mt-2 text-sm">
            Left-click to reveal · Right-click to flag · First click is always safe
          </p>
        </header>

        {/* Difficulty Selector */}
        <div className="flex gap-2 mb-4 justify-center flex-wrap">
          {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
            <button
              key={d}
              onClick={() => setDifficulty(d)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                difficulty === d
                  ? 'bg-amber-400 text-slate-900 shadow-lg shadow-amber-400/30'
                  : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
              }`}
            >
              {DIFFICULTIES[d].label}
              <span className="ml-2 text-xs opacity-70">
                {DIFFICULTIES[d].cols}×{DIFFICULTIES[d].rows} · {DIFFICULTIES[d].mines}
              </span>
            </button>
          ))}
        </div>

        {/* Game Frame */}
        <div className="bg-slate-300 border-t-4 border-l-4 border-slate-100 border-b-4 border-r-4 border-r-slate-500 border-b-slate-500 p-2 rounded-sm shadow-2xl shadow-black/50">
          {/* Top Bar: counter, face, timer */}
          <div className="flex items-center justify-between bg-slate-400 border-t-2 border-l-2 border-b-2 border-r-2 border-t-slate-600 border-l-slate-600 border-r-slate-200 border-b-slate-200 p-2 mb-2">
            {/* Mine Counter */}
            <div className="bg-black px-2 py-1 rounded font-mono text-2xl tabular-nums text-red-500 tracking-widest min-w-[72px] text-center shadow-inner">
              {formatNumber(minesRemaining)}
            </div>

            {/* Reset Button */}
            <button
              onClick={() => resetGame()}
              onMouseDown={() => {
                if (gameStatus === 'playing') setFaceState('surprised');
              }}
              onMouseUp={() => {
                if (gameStatus === 'playing') setFaceState('smile');
              }}
              onMouseLeave={() => {
                if (faceState === 'surprised') setFaceState('smile');
              }}
              className="bg-slate-300 border-t-2 border-l-2 border-b-2 border-r-2 border-t-slate-100 border-l-slate-100 border-r-slate-600 border-b-slate-600 active:border-t-slate-600 active:border-l-slate-600 active:border-r-slate-100 active:border-b-slate-100 w-11 h-11 flex items-center justify-center text-3xl leading-none hover:brightness-105 select-none"
              aria-label="Reset game"
            >
              {faceForStatus}
            </button>

            {/* Timer */}
            <div className="bg-black px-2 py-1 rounded font-mono text-2xl tabular-nums text-red-500 tracking-widest min-w-[72px] text-center shadow-inner">
              {formatNumber(time)}
            </div>
          </div>

          {/* Board */}
          <div
            className="border-t-2 border-l-2 border-b-2 border-r-2 border-t-slate-600 border-l-slate-600 border-r-slate-200 border-b-slate-200 bg-slate-400 overflow-auto"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${config.cols}, ${cellSizePx}px)`,
                gridTemplateRows: `repeat(${config.rows}, ${cellSizePx}px)`,
              }}
            >
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const isExploded =
                    gameStatus === 'lost' &&
                    explodedCell !== null &&
                    explodedCell[0] === r &&
                    explodedCell[1] === c;
                  const isWrongFlag =
                    gameStatus === 'lost' && cell.isFlagged && !cell.isMine;

                  let content: React.ReactNode = '';
                  let cellClasses = '';

                  if (cell.isRevealed) {
                    if (cell.isMine) {
                      content = '💣';
                      cellClasses = isExploded
                        ? 'bg-red-500 border border-slate-600'
                        : 'bg-slate-300 border border-slate-500';
                    } else if (cell.adjacentMines > 0) {
                      content = cell.adjacentMines;
                      cellClasses = `bg-slate-300 border border-slate-400 ${NUMBER_COLORS[cell.adjacentMines]}`;
                    } else {
                      cellClasses = 'bg-slate-300 border border-slate-400';
                    }
                  } else if (cell.isFlagged) {
                    if (isWrongFlag) {
                      content = (
                        <span className="relative">
                          <span className="opacity-60">🚩</span>
                          <span className="absolute inset-0 flex items-center justify-center text-red-600 font-black text-sm">
                            ✕
                          </span>
                        </span>
                      );
                    } else {
                      content = '🚩';
                    }
                    cellClasses =
                      'bg-slate-300 border-t-2 border-l-2 border-b-2 border-r-2 border-t-slate-100 border-l-slate-100 border-r-slate-600 border-b-slate-600 active:border-t-slate-600 active:border-l-slate-600 active:border-r-slate-100 active:border-b-slate-100';
                  } else {
                    cellClasses =
                      'bg-slate-300 border-t-2 border-l-2 border-b-2 border-r-2 border-t-slate-100 border-l-slate-100 border-r-slate-600 border-b-slate-600 hover:brightness-105 active:border-t-slate-600 active:border-l-slate-600 active:border-r-slate-100 active:border-b-slate-100 active:bg-slate-200';
                  }

                  return (
                    <button
                      key={`${r}-${c}`}
                      onClick={() => handleReveal(r, c)}
                      onContextMenu={(e) => handleFlag(r, c, e)}
                      onMouseDown={(e) => {
                        if (
                          e.button === 0 &&
                          !cell.isRevealed &&
                          !cell.isFlagged &&
                          gameStatus === 'playing'
                        ) {
                          setFaceState('surprised');
                        }
                      }}
                      onMouseUp={() => {
                        if (faceState === 'surprised') setFaceState('smile');
                      }}
                      disabled={
                        gameStatus === 'won' || gameStatus === 'lost'
                      }
                      className={`flex items-center justify-center font-bold select-none leading-none ${cellClasses}`}
                      style={{
                        width: cellSizePx,
                        height: cellSizePx,
                        fontSize: cellSizePx * 0.55,
                      }}
                    >
                      {content}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Status Message */}
        {gameStatus === 'won' && (
          <div className="mt-4 text-center bg-emerald-500/20 border border-emerald-400/40 rounded-lg py-3 px-6">
            <p className="text-emerald-300 font-bold text-lg">🎉 You Win! 🎉</p>
            <p className="text-emerald-200/80 text-sm">
              Cleared in {time} seconds
            </p>
          </div>
        )}
        {gameStatus === 'lost' && (
          <div className="mt-4 text-center bg-rose-500/20 border border-rose-400/40 rounded-lg py-3 px-6">
            <p className="text-rose-300 font-bold text-lg">💥 Boom! Game Over</p>
            <p className="text-rose-200/80 text-sm">
              Click the face to try again
            </p>
          </div>
        )}

        <footer className="mt-6 text-center text-slate-500 text-xs">
          <p>Tip: Press the smiley face to start a new game.</p>
        </footer>
      </div>
    </div>
  );
}
