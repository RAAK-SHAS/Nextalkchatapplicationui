import React from 'react';
import {
  BingoState, C4State, C4_COLS, C4_ROWS, DOTS_H, DOTS_W, DotsState, GameId, SEAT_COLORS, Seat, TttState, hasBingoLine,
} from '../../utils/games';

interface BoardProps {
  game: GameId;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  g: any;
  seats: Seat[];
  mySeat: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  act: (move: any) => void;
}

const color = (seat: number | null) => (seat === null || seat < 0 ? '#555' : SEAT_COLORS[seat % SEAT_COLORS.length]);

const TicTacToe: React.FC<BoardProps> = ({ g, mySeat, act }) => {
  const s = g as TttState;
  return (
    <div className="grid grid-cols-3 gap-2">
      {s.board.map((cell, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Square ${i + 1}${cell === null ? '' : cell === 0 ? ', X' : ', O'}`}
          disabled={s.done || cell !== null || s.turn !== mySeat}
          onClick={() => act({ i })}
          style={{ color: color(cell) }}
          className={`flex h-20 w-20 items-center justify-center rounded-2xl border text-4xl font-extrabold transition sm:h-24 sm:w-24 ${
            s.line.includes(i) ? 'border-[#67e8f9] bg-[#67e8f9]/10' : 'border-[#2C2C35] bg-[#1F1F26] enabled:hover:bg-[#262630]'
          }`}
        >
          {cell === null ? '' : cell === 0 ? 'X' : 'O'}
        </button>
      ))}
    </div>
  );
};

const ConnectFour: React.FC<BoardProps> = ({ g, mySeat, act }) => {
  const s = g as C4State;
  return (
    <div className="flex w-full max-w-md gap-1.5 rounded-2xl bg-[#1B1B33] p-2 sm:gap-2 sm:p-3">
      {Array.from({ length: C4_COLS }, (_, c) => {
        const full = s.board[c] !== null;
        return (
          <button
            key={c}
            type="button"
            aria-label={`Drop in column ${c + 1}`}
            disabled={s.done || full || s.turn !== mySeat}
            onClick={() => act({ c })}
            className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl p-0.5 transition enabled:hover:bg-white/10 sm:gap-2"
          >
            {Array.from({ length: C4_ROWS }, (_, r) => {
              const idx = r * C4_COLS + c;
              const cell = s.board[idx];
              return (
                <span
                  key={r}
                  style={{ background: cell === null ? '#111114' : color(cell) }}
                  className={`block aspect-square w-full rounded-full ${s.line.includes(idx) ? 'ring-4 ring-white' : ''}`}
                />
              );
            })}
          </button>
        );
      })}
    </div>
  );
};

const DotsBoxes: React.FC<BoardProps> = ({ g, mySeat, act }) => {
  const s = g as DotsState;
  const gap = 56;
  const pad = 20;
  const width = pad * 2 + gap * DOTS_W;
  const height = pad * 2 + gap * DOTS_H;
  const myTurn = !s.done && s.turn === mySeat;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[22rem]" role="group" aria-label="Dots and boxes board">
      {s.boxes.map((owner, i) => owner === null ? null : (
        <rect key={`b${i}`} x={pad + (i % DOTS_W) * gap + 4} y={pad + Math.floor(i / DOTS_W) * gap + 4} width={gap - 8} height={gap - 8} rx={8} fill={color(owner)} opacity={0.45} />
      ))}
      {s.h.map((on, i) => {
        const x = pad + (i % DOTS_W) * gap;
        const y = pad + Math.floor(i / DOTS_W) * gap;
        return (
          <g key={`h${i}`}>
            <line x1={x} y1={y} x2={x + gap} y2={y} stroke={on ? '#fff' : '#2C2C35'} strokeWidth={on ? 5 : 3} strokeLinecap="round" />
            {!on && myTurn && (
              <rect x={x + 10} y={y - 10} width={gap - 20} height={20} fill="transparent" className="cursor-pointer" role="button" tabIndex={0}
                aria-label={`Horizontal line ${i + 1}`} onClick={() => act({ t: 'h', i })}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act({ t: 'h', i }); } }} />
            )}
          </g>
        );
      })}
      {s.v.map((on, i) => {
        const x = pad + (i % (DOTS_W + 1)) * gap;
        const y = pad + Math.floor(i / (DOTS_W + 1)) * gap;
        return (
          <g key={`v${i}`}>
            <line x1={x} y1={y} x2={x} y2={y + gap} stroke={on ? '#fff' : '#2C2C35'} strokeWidth={on ? 5 : 3} strokeLinecap="round" />
            {!on && myTurn && (
              <rect x={x - 10} y={y + 10} width={20} height={gap - 20} fill="transparent" className="cursor-pointer" role="button" tabIndex={0}
                aria-label={`Vertical line ${i + 1}`} onClick={() => act({ t: 'v', i })}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act({ t: 'v', i }); } }} />
            )}
          </g>
        );
      })}
      {Array.from({ length: (DOTS_H + 1) * (DOTS_W + 1) }, (_, i) => (
        <circle key={i} cx={pad + (i % (DOTS_W + 1)) * gap} cy={pad + Math.floor(i / (DOTS_W + 1)) * gap} r={5} fill="#C9C9D3" />
      ))}
    </svg>
  );
};

const Bingo: React.FC<BoardProps> = ({ g, mySeat, act }) => {
  const s = g as BingoState;
  const card = s.cards[mySeat];
  const marks = s.marks[mySeat];
  if (!card) return <p className="text-sm text-[#A0A0AD]">You are watching this round.</p>;
  const latest = s.called[s.called.length - 1];
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <div className="flex items-center gap-3">
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#A0A0AD]">Latest</span>
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-2xl font-extrabold">{latest ?? '–'}</span>
      </div>
      <div className="flex max-w-full flex-wrap justify-center gap-1" aria-label="Numbers called so far">
        {s.called.slice(0, -1).slice(-14).map((n) => (
          <span key={n} className="rounded-md bg-[#1F1F26] px-1.5 py-0.5 text-[11px] text-[#A0A0AD]">{n}</span>
        ))}
      </div>
      <div className="grid w-full grid-cols-5 gap-1.5">
        {card.map((n, i) => {
          const free = n === 0;
          const marked = marks[i];
          const canMark = !s.done && !free && !marked && s.called.includes(n);
          return (
            <button
              key={i}
              type="button"
              disabled={!canMark}
              onClick={() => act({ t: 'mark', n })}
              aria-label={free ? 'Free space' : `${n}${marked ? ', marked' : s.called.includes(n) ? ', called, tap to mark' : ''}`}
              className={`flex aspect-square items-center justify-center rounded-xl border text-base font-bold transition ${
                marked || free
                  ? 'border-transparent bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-white'
                  : canMark
                    ? 'animate-pulse border-[#67e8f9] bg-[#67e8f9]/10 text-white'
                    : 'border-[#2C2C35] bg-[#1F1F26] text-[#ECECF2]'
              }`}
            >
              {free ? 'FREE' : n}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={s.done || !hasBingoLine(marks)}
        onClick={() => act({ t: 'bingo' })}
        className="h-12 w-full rounded-xl bg-gradient-to-r from-[#ec4899] to-[#f97316] text-base font-extrabold tracking-wide text-white transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
      >
        BINGO!
      </button>
    </div>
  );
};

export const GameBoard: React.FC<BoardProps> = (props) => {
  switch (props.game) {
    case 'tictactoe': return <TicTacToe {...props} />;
    case 'connect4': return <ConnectFour {...props} />;
    case 'dots': return <DotsBoxes {...props} />;
    case 'bingo': return <Bingo {...props} />;
  }
};
