import React from 'react';
import { Cell } from '../types';

interface MineCellProps {
  cell: Cell;
  gameOver: boolean;
  won: boolean;
  onClick: (row: number, col: number) => void;
  onRightClick: (e: React.MouseEvent, row: number, col: number) => void;
  onDoubleClick: (row: number, col: number) => void;
}

const NUMBER_COLORS: Record<number, string> = {
  1: 'text-blue-600',
  2: 'text-green-600',
  3: 'text-red-500',
  4: 'text-blue-900',
  5: 'text-red-900',
  6: 'text-cyan-600',
  7: 'text-purple-700',
  8: 'text-gray-700',
};

export const MineCell: React.FC<MineCellProps> = ({
  cell,
  gameOver,
  won,
  onClick,
  onRightClick,
  onDoubleClick,
}) => {
  const { row, col, isMine, adjacentMines, state, exploded } = cell;

  const handleClick = () => {
    if (gameOver) return;
    if (state === 'flagged' || state === 'question') return;
    onClick(row, col);
  };

  const handleRight = (e: React.MouseEvent) => {
    e.preventDefault();
    if (gameOver) return;
    onRightClick(e, row, col);
  };

  const handleDouble = (e: React.MouseEvent) => {
    e.preventDefault();
    if (gameOver) return;
    onDoubleClick(row, col);
  };

  // Determine cell appearance
  let cellContent: React.ReactNode = null;
  let cellClass = '';

  if (state === 'hidden') {
    cellClass =
      'bg-slate-400 hover:bg-slate-300 active:bg-slate-500 border-t-2 border-l-2 border-slate-200 border-b-2 border-r-2 border-b-slate-600 border-r-slate-600 cursor-pointer transition-colors duration-75';
  } else if (state === 'flagged') {
    cellClass =
      'bg-slate-400 border-t-2 border-l-2 border-slate-200 border-b-2 border-r-2 border-b-slate-600 border-r-slate-600 cursor-pointer';
    cellContent = <span className="text-base select-none">🚩</span>;
  } else if (state === 'question') {
    cellClass =
      'bg-slate-400 hover:bg-slate-300 border-t-2 border-l-2 border-slate-200 border-b-2 border-r-2 border-b-slate-600 border-r-slate-600 cursor-pointer';
    cellContent = <span className="text-sm font-bold text-purple-700 select-none">?</span>;
  } else if (state === 'revealed') {
    if (isMine) {
      // Real mine — highlight the one that was clicked
      cellClass = exploded
        ? 'bg-red-500 border border-slate-500'
        : 'bg-slate-300 border border-slate-400';
      cellContent = <span className="text-base select-none">💣</span>;
    } else if (exploded) {
      // Wrong flag: player flagged a non-mine cell
      cellClass = 'bg-slate-200 border border-slate-400';
      cellContent = <span className="text-base select-none">❌</span>;
    } else {
      cellClass = 'bg-slate-200 border border-slate-400';
      if (adjacentMines > 0) {
        cellContent = (
          <span
            className={`text-sm font-extrabold select-none ${NUMBER_COLORS[adjacentMines] ?? 'text-gray-800'}`}
          >
            {adjacentMines}
          </span>
        );
      }
    }
  }

  // Won state: auto-flag remaining hidden mines
  const isWonMine = won && isMine && state !== 'revealed';

  return (
    <button
      className={`relative flex items-center justify-center w-8 h-8 text-base focus:outline-none select-none ${cellClass}`}
      onClick={handleClick}
      onContextMenu={handleRight}
      onDoubleClick={handleDouble}
      aria-label={`Cell ${row},${col}`}
    >
      {isWonMine ? <span className="text-base select-none">🚩</span> : cellContent}
    </button>
  );
};
