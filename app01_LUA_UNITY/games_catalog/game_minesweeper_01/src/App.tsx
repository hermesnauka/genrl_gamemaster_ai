import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Cell, GameStatus, Difficulty, DIFFICULTIES } from './types';
import {
  createEmptyGrid,
  placeMines,
  revealCell,
  revealAllMines,
  chordReveal,
  checkWin,
  countFlags,
} from './gameLogic';
import { MineCell } from './components/MineCell';

const FACE_IDLE = '😊';
const FACE_PLAYING = '😮';
const FACE_WON = '😎';
const FACE_LOST = '😵';

export default function App() {
  const [difficulty, setDifficulty] = useState<Difficulty>('beginner');
  const [customRows, setCustomRows] = useState(9);
  const [customCols, setCustomCols] = useState(9);
  const [customMines, setCustomMines] = useState(10);
  const [showCustom, setShowCustom] = useState(false);

  const getConfig = useCallback(() => {
    if (difficulty === 'custom') {
      return { rows: customRows, cols: customCols, mines: customMines };
    }
    const cfg = DIFFICULTIES[difficulty];
    return { rows: cfg.rows, cols: cfg.cols, mines: cfg.mines };
  }, [difficulty, customRows, customCols, customMines]);

  const [grid, setGrid] = useState<Cell[][]>(() => {
    const { rows, cols } = getConfig();
    return createEmptyGrid(rows, cols);
  });
  const [status, setStatus] = useState<GameStatus>('idle');
  const [minesLeft, setMinesLeft] = useState(DIFFICULTIES.beginner.mines);
  const [time, setTime] = useState(0);
  const [isFirstClick, setIsFirstClick] = useState(true);
  const [isMouseDown, setIsMouseDown] = useState(false);
  const [bestTimes, setBestTimes] = useState<Partial<Record<Difficulty, number>>>({});

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Timer logic
  useEffect(() => {
    if (status === 'playing') {
      timerRef.current = setInterval(() => {
        setTime(t => Math.min(t + 1, 999));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  // Save best times
  useEffect(() => {
    if (status === 'won' && difficulty !== 'custom') {
      setBestTimes(prev => {
        const current = prev[difficulty];
        if (current === undefined || time < current) {
          return { ...prev, [difficulty]: time };
        }
        return prev;
      });
    }
  }, [status]);

  const initGame = useCallback(() => {
    const { rows, cols, mines } = getConfig();
    const newGrid = createEmptyGrid(rows, cols);
    setGrid(newGrid);
    setStatus('idle');
    setTime(0);
    setIsFirstClick(true);
    setMinesLeft(mines);
  }, [getConfig]);

  // Re-init when difficulty changes
  useEffect(() => {
    initGame();
  }, [difficulty, customRows, customCols, customMines]);

  const handleCellClick = useCallback(
    (row: number, col: number) => {
      if (status === 'won' || status === 'lost') return;

      setGrid(prev => {
        const cell = prev[row][col];
        if (cell.state === 'revealed' || cell.state === 'flagged') return prev;

        let newGrid = prev;

        if (isFirstClick) {
          // Place mines after first click, guaranteeing safe zone
          const { rows, cols, mines } = getConfig();
          newGrid = placeMines(prev, rows, cols, mines, row, col);
          setIsFirstClick(false);
          setStatus('playing');
        }

        if (newGrid[row][col].isMine) {
          // Hit a mine
          const explodedGrid = newGrid.map(r =>
            r.map(c => ({ ...c }))
          );
          explodedGrid[row][col].exploded = true;
          const revealed = revealAllMines(explodedGrid);
          setStatus('lost');
          return revealed;
        }

        const { rows, cols } = getConfig();
        const revealed = revealCell(newGrid, row, col, rows, cols);

        if (checkWin(revealed, rows, cols, getConfig().mines)) {
          setStatus('won');
        }

        return revealed;
      });
    },
    [status, isFirstClick, getConfig]
  );

  const handleRightClick = useCallback(
    (_e: React.MouseEvent, row: number, col: number) => {
      if (status === 'won' || status === 'lost' || status === 'idle') return;

      setGrid(prev => {
        const cell = prev[row][col];
        if (cell.state === 'revealed') return prev;

        const newGrid = prev.map(r => r.map(c => ({ ...c })));
        const target = newGrid[row][col];

        if (target.state === 'hidden') {
          target.state = 'flagged';
        } else if (target.state === 'flagged') {
          target.state = 'question';
        } else if (target.state === 'question') {
          target.state = 'hidden';
        }

        setMinesLeft(countFlags(newGrid) === 0
          ? getConfig().mines
          : getConfig().mines - countFlags(newGrid));

        return newGrid;
      });
    },
    [status, getConfig]
  );

  const handleDoubleClick = useCallback(
    (row: number, col: number) => {
      if (status !== 'playing') return;
      const { rows, cols } = getConfig();

      setGrid(prev => {
        const { grid: newGrid, hitMine } = chordReveal(prev, row, col, rows, cols);

        if (hitMine) {
          setStatus('lost');
          return revealAllMines(newGrid);
        }

        if (checkWin(newGrid, rows, cols, getConfig().mines)) {
          setStatus('won');
        }

        return newGrid;
      });
    },
    [status, getConfig]
  );

  // Sync minesLeft when grid changes
  useEffect(() => {
    const flags = countFlags(grid);
    setMinesLeft(getConfig().mines - flags);
  }, [grid, getConfig]);

  const { cols } = getConfig();
  const face =
    status === 'won'
      ? FACE_WON
      : status === 'lost'
      ? FACE_LOST
      : isMouseDown
      ? FACE_PLAYING
      : FACE_IDLE;

  const handleApplyCustom = () => {
    const clampedRows = Math.max(5, Math.min(30, customRows));
    const clampedCols = Math.max(5, Math.min(60, customCols));
    const maxMines = clampedRows * clampedCols - 9;
    const clampedMines = Math.max(1, Math.min(maxMines, customMines));
    setCustomRows(clampedRows);
    setCustomCols(clampedCols);
    setCustomMines(clampedMines);
    setDifficulty('custom');
    setShowCustom(false);
  };

  return (
    <div
      className="min-h-screen bg-slate-600 flex flex-col items-center justify-start py-6 px-4"
      onMouseDown={() => setIsMouseDown(true)}
      onMouseUp={() => setIsMouseDown(false)}
    >
      {/* Title */}
      <div className="mb-4 text-center">
        <h1 className="text-4xl font-black text-white tracking-widest drop-shadow-lg select-none">
          💣 MINESWEEPER
        </h1>
      </div>

      {/* Difficulty selector */}
      <div className="mb-4 flex flex-wrap gap-2 justify-center">
        {(['beginner', 'intermediate', 'expert'] as Difficulty[]).map(d => (
          <button
            key={d}
            onClick={() => {
              setDifficulty(d);
              setShowCustom(false);
            }}
            className={`px-4 py-1.5 rounded font-bold text-sm uppercase tracking-wide transition-all duration-150 border-2 ${
              difficulty === d && !showCustom
                ? 'bg-yellow-400 text-slate-900 border-yellow-300 shadow-md'
                : 'bg-slate-500 text-white border-slate-400 hover:bg-slate-400'
            }`}
          >
            {DIFFICULTIES[d].label}
          </button>
        ))}
        <button
          onClick={() => setShowCustom(v => !v)}
          className={`px-4 py-1.5 rounded font-bold text-sm uppercase tracking-wide transition-all duration-150 border-2 ${
            difficulty === 'custom'
              ? 'bg-yellow-400 text-slate-900 border-yellow-300 shadow-md'
              : 'bg-slate-500 text-white border-slate-400 hover:bg-slate-400'
          }`}
        >
          Custom
        </button>
      </div>

      {/* Custom config panel */}
      {showCustom && (
        <div className="mb-4 bg-slate-700 border-2 border-slate-500 rounded-lg p-4 flex flex-wrap gap-3 items-end justify-center shadow-lg">
          <div className="flex flex-col items-center gap-1">
            <label className="text-slate-300 text-xs font-bold uppercase tracking-wide">Rows</label>
            <input
              type="number"
              min={5}
              max={30}
              value={customRows}
              onChange={e => setCustomRows(Number(e.target.value))}
              className="w-16 text-center bg-slate-800 text-white border border-slate-500 rounded px-2 py-1 text-sm"
            />
          </div>
          <div className="flex flex-col items-center gap-1">
            <label className="text-slate-300 text-xs font-bold uppercase tracking-wide">Cols</label>
            <input
              type="number"
              min={5}
              max={60}
              value={customCols}
              onChange={e => setCustomCols(Number(e.target.value))}
              className="w-16 text-center bg-slate-800 text-white border border-slate-500 rounded px-2 py-1 text-sm"
            />
          </div>
          <div className="flex flex-col items-center gap-1">
            <label className="text-slate-300 text-xs font-bold uppercase tracking-wide">Mines</label>
            <input
              type="number"
              min={1}
              max={customRows * customCols - 9}
              value={customMines}
              onChange={e => setCustomMines(Number(e.target.value))}
              className="w-16 text-center bg-slate-800 text-white border border-slate-500 rounded px-2 py-1 text-sm"
            />
          </div>
          <button
            onClick={handleApplyCustom}
            className="px-4 py-1.5 bg-green-500 hover:bg-green-400 text-white font-bold rounded border-2 border-green-300 transition-colors text-sm"
          >
            Apply
          </button>
        </div>
      )}

      {/* Game board container */}
      <div className="bg-slate-500 border-4 border-t-slate-300 border-l-slate-300 border-b-slate-700 border-r-slate-700 p-3 rounded shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between mb-3 bg-slate-600 border-2 border-t-slate-700 border-l-slate-700 border-b-slate-300 border-r-slate-300 px-3 py-2 rounded">
          {/* Mine counter */}
          <div className="bg-black rounded px-2 py-0.5 min-w-[52px] text-center">
            <span className="font-mono text-red-500 text-2xl font-bold tracking-widest">
              {String(Math.max(-99, minesLeft)).padStart(3, '0')}
            </span>
          </div>

          {/* Reset button */}
          <button
            onClick={initGame}
            className="w-10 h-10 bg-slate-400 hover:bg-slate-300 active:bg-slate-500 border-t-2 border-l-2 border-slate-200 border-b-2 border-r-2 border-b-slate-700 border-r-slate-700 rounded flex items-center justify-center text-xl transition-colors duration-75 select-none"
            title="New game"
          >
            {face}
          </button>

          {/* Timer */}
          <div className="bg-black rounded px-2 py-0.5 min-w-[52px] text-center">
            <span className="font-mono text-red-500 text-2xl font-bold tracking-widest">
              {String(Math.min(999, time)).padStart(3, '0')}
            </span>
          </div>
        </div>

        {/* Grid */}
        <div
          className="border-2 border-t-slate-700 border-l-slate-700 border-b-slate-300 border-r-slate-300"
          style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 2rem)` }}
          onContextMenu={e => e.preventDefault()}
        >
          {grid.flat().map(cell => (
            <MineCell
              key={`${cell.row}-${cell.col}`}
              cell={cell}
              gameOver={status === 'lost' || status === 'won'}
              won={status === 'won'}
              onClick={handleCellClick}
              onRightClick={handleRightClick}
              onDoubleClick={handleDoubleClick}
            />
          ))}
        </div>
      </div>

      {/* Status message */}
      <div className="mt-4 h-8 flex items-center justify-center">
        {status === 'won' && (
          <div className="bg-green-500 text-white font-bold px-6 py-1.5 rounded-full shadow-lg text-sm animate-bounce">
            🎉 You won! Congratulations!
          </div>
        )}
        {status === 'lost' && (
          <div className="bg-red-500 text-white font-bold px-6 py-1.5 rounded-full shadow-lg text-sm">
            💥 BOOM! Game over.
          </div>
        )}
        {(status === 'idle' || status === 'playing') && (
          <p className="text-slate-400 text-xs">
            {status === 'idle'
              ? 'Click a cell to start · Right-click to flag · Double-click to chord'
              : 'Right-click to flag · Double-click revealed numbers to chord'}
          </p>
        )}
      </div>

      {/* Best times */}
      {Object.keys(bestTimes).length > 0 && (
        <div className="mt-3 bg-slate-700 border border-slate-500 rounded-lg px-4 py-2 text-center">
          <p className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-1">Best Times</p>
          <div className="flex gap-4 flex-wrap justify-center">
            {(Object.entries(bestTimes) as [Difficulty, number][]).map(([d, t]) => (
              <span key={d} className="text-yellow-400 text-sm font-mono">
                {DIFFICULTIES[d].label}: <strong>{t}s</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Instructions */}
      <div className="mt-4 text-slate-400 text-xs text-center max-w-sm space-y-0.5">
        <p>🖱️ <strong className="text-slate-300">Left click</strong> — Reveal cell</p>
        <p>🚩 <strong className="text-slate-300">Right click</strong> — Flag / Question / Clear</p>
        <p>⚡ <strong className="text-slate-300">Double click</strong> — Chord (auto-reveal when flags match)</p>
      </div>
    </div>
  );
}
