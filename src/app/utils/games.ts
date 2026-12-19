/** Pure rules for the NexTalk mini games. No React, no network: easy to test. */

export type GameId = 'tictactoe' | 'connect4' | 'dots' | 'bingo';

export interface GameMeta {
  id: GameId;
  name: string;
  blurb: string;
  tag: string;
  min: number;
  max: number;
}

export const GAMES: GameMeta[] = [
  { id: 'tictactoe', name: 'Tic Tac Toe', blurb: 'Three in a row wins.', tag: 'Duo', min: 2, max: 2 },
  { id: 'connect4', name: 'Connect Four', blurb: 'Drop discs and line up four.', tag: 'Duo', min: 2, max: 2 },
  { id: 'dots', name: 'Dots & Boxes', blurb: 'Close a box to claim it and go again.', tag: '2–4 players', min: 2, max: 4 },
  { id: 'bingo', name: 'Bingo', blurb: 'Numbers are called for you. Mark and shout BINGO.', tag: 'Group · 2–8', min: 2, max: 8 },
];

export const SEAT_COLORS = ['#22d3ee', '#ec4899', '#eab308', '#22c55e', '#f97316', '#a855f7', '#6366f1', '#ef4444'];

export interface Seat {
  id: string;
  name: string;
  avatarUrl: string;
}

export interface RoomState {
  v: number;
  status: 'waiting' | 'playing' | 'over';
  game: GameId;
  seats: Seat[];
  round: number; // 0 until the first game starts, +1 for every rematch
  wins: Record<string, number>; // wins per player id across rematches
  rematch: string[]; // player ids who accepted a rematch
  startIn: number | null; // ms until auto start (set when the room is full)
  forfeit: string | null; // names of players who left mid-game
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  g: any;
}

const shuffle = <T,>(items: T[]): T[] => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ---------------- Tic Tac Toe ---------------- */
const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export interface TttState {
  board: (number | null)[];
  turn: number;
  winner: number | null; // seat index, -1 draw
  line: number[];
  done: boolean;
}

const tttInit = (): TttState => ({ board: Array(9).fill(null), turn: 0, winner: null, line: [], done: false });

const tttMove = (g: TttState, seat: number, move: { i: number }): TttState | null => {
  const i = move?.i;
  if (g.done || g.turn !== seat || !Number.isInteger(i) || i < 0 || i > 8 || g.board[i] !== null) return null;
  const board = [...g.board];
  board[i] = seat;
  const line = TTT_LINES.find((l) => l.every((k) => board[k] === seat));
  if (line) return { board, turn: g.turn, winner: seat, line, done: true };
  if (board.every((c) => c !== null)) return { board, turn: g.turn, winner: -1, line: [], done: true };
  return { board, turn: 1 - g.turn, winner: null, line: [], done: false };
};

/* ---------------- Connect Four ---------------- */
export const C4_ROWS = 6;
export const C4_COLS = 7;

export interface C4State {
  board: (number | null)[]; // row-major, row 0 is the top
  turn: number;
  winner: number | null;
  line: number[];
  done: boolean;
}

const c4Init = (): C4State => ({ board: Array(C4_ROWS * C4_COLS).fill(null), turn: 0, winner: null, line: [], done: false });

const c4Line = (board: (number | null)[], idx: number, seat: number): number[] | null => {
  const r = Math.floor(idx / C4_COLS);
  const c = idx % C4_COLS;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [idx];
    for (const s of [1, -1]) {
      let rr = r + dr * s;
      let cc = c + dc * s;
      while (rr >= 0 && rr < C4_ROWS && cc >= 0 && cc < C4_COLS && board[rr * C4_COLS + cc] === seat) {
        line.push(rr * C4_COLS + cc);
        rr += dr * s;
        cc += dc * s;
      }
    }
    if (line.length >= 4) return line;
  }
  return null;
};

const c4Move = (g: C4State, seat: number, move: { c: number }): C4State | null => {
  const c = move?.c;
  if (g.done || g.turn !== seat || !Number.isInteger(c) || c < 0 || c >= C4_COLS) return null;
  let row = -1;
  for (let r = C4_ROWS - 1; r >= 0; r -= 1) {
    if (g.board[r * C4_COLS + c] === null) { row = r; break; }
  }
  if (row < 0) return null;
  const board = [...g.board];
  const idx = row * C4_COLS + c;
  board[idx] = seat;
  const line = c4Line(board, idx, seat);
  if (line) return { board, turn: g.turn, winner: seat, line, done: true };
  if (board.every((x) => x !== null)) return { board, turn: g.turn, winner: -1, line: [], done: true };
  return { board, turn: 1 - g.turn, winner: null, line: [], done: false };
};

/* ---------------- Dots & Boxes ---------------- */
export const DOTS_W = 4; // boxes across
export const DOTS_H = 4; // boxes down

export interface DotsState {
  h: boolean[]; // (H+1) rows x W
  v: boolean[]; // H rows x (W+1)
  boxes: (number | null)[]; // H x W owners
  turn: number;
  scores: number[];
  winner: number | null;
  done: boolean;
}

const dotsInit = (n: number): DotsState => ({
  h: Array((DOTS_H + 1) * DOTS_W).fill(false),
  v: Array(DOTS_H * (DOTS_W + 1)).fill(false),
  boxes: Array(DOTS_H * DOTS_W).fill(null),
  turn: 0,
  scores: Array(n).fill(0),
  winner: null,
  done: false,
});

const dotsMove = (g: DotsState, seat: number, move: { t: 'h' | 'v'; i: number }): DotsState | null => {
  if (g.done || g.turn !== seat || !move) return null;
  const { t, i } = move;
  const arr = t === 'h' ? g.h : t === 'v' ? g.v : null;
  if (!arr || !Number.isInteger(i) || i < 0 || i >= arr.length || arr[i]) return null;

  const h = [...g.h];
  const v = [...g.v];
  (t === 'h' ? h : v)[i] = true;

  const cand: [number, number][] = [];
  if (t === 'h') {
    const r = Math.floor(i / DOTS_W);
    const c = i % DOTS_W;
    if (r < DOTS_H) cand.push([r, c]);
    if (r > 0) cand.push([r - 1, c]);
  } else {
    const r = Math.floor(i / (DOTS_W + 1));
    const c = i % (DOTS_W + 1);
    if (c < DOTS_W) cand.push([r, c]);
    if (c > 0) cand.push([r, c - 1]);
  }

  const boxes = [...g.boxes];
  const scores = [...g.scores];
  let gained = 0;
  cand.forEach(([r, c]) => {
    const closed = h[r * DOTS_W + c] && h[(r + 1) * DOTS_W + c] && v[r * (DOTS_W + 1) + c] && v[r * (DOTS_W + 1) + c + 1];
    if (closed && boxes[r * DOTS_W + c] === null) {
      boxes[r * DOTS_W + c] = seat;
      scores[seat] += 1;
      gained += 1;
    }
  });

  const done = boxes.every((b) => b !== null);
  let winner: number | null = null;
  if (done) {
    const best = Math.max(...scores);
    winner = scores.filter((s) => s === best).length > 1 ? -1 : scores.indexOf(best);
  }
  return { h, v, boxes, scores, winner, done, turn: gained || done ? g.turn : (g.turn + 1) % g.scores.length };
};

/* ---------------- Bingo ---------------- */
export const BINGO_MAX = 50;
const BINGO_LINES: number[][] = (() => {
  const lines: number[][] = [];
  for (let r = 0; r < 5; r += 1) lines.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c += 1) lines.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  lines.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return lines;
})();

export interface BingoState {
  cards: number[][]; // 25 numbers per seat, 0 is the free centre
  marks: boolean[][];
  called: number[];
  winner: number | null;
  done: boolean;
}

export const hasBingoLine = (marks: boolean[]) => BINGO_LINES.some((l) => l.every((i) => marks[i]));

const bingoInit = (n: number): BingoState => {
  const cards: number[][] = [];
  const marks: boolean[][] = [];
  for (let s = 0; s < n; s += 1) {
    const nums = shuffle(Array.from({ length: BINGO_MAX }, (_, k) => k + 1)).slice(0, 24);
    cards.push([...nums.slice(0, 12), 0, ...nums.slice(12)]);
    const m = Array(25).fill(false);
    m[12] = true;
    marks.push(m);
  }
  return { cards, marks, called: [], winner: null, done: false };
};

export const bingoDraw = (g: BingoState): BingoState => {
  if (g.done) return g;
  const left = Array.from({ length: BINGO_MAX }, (_, k) => k + 1).filter((n) => !g.called.includes(n));
  if (!left.length) return { ...g, winner: -1, done: true };
  return { ...g, called: [...g.called, left[Math.floor(Math.random() * left.length)]] };
};

const bingoMove = (g: BingoState, seat: number, move: { t: 'mark'; n: number } | { t: 'bingo' }): BingoState | null => {
  if (g.done || !move || !g.cards[seat]) return null;
  if (move.t === 'mark') {
    const idx = g.cards[seat].indexOf(move.n);
    if (move.n === 0 || idx < 0 || !g.called.includes(move.n) || g.marks[seat][idx]) return null;
    const marks = g.marks.map((m) => [...m]);
    marks[seat][idx] = true;
    return { ...g, marks };
  }
  if (move.t === 'bingo' && hasBingoLine(g.marks[seat])) return { ...g, winner: seat, done: true };
  return null;
};

/* ---------------- Rematch & forfeit ---------------- */
/** Two-player games swap who moves first on every rematch. */
export const nextSeats = (game: GameId, present: Seat[]): Seat[] =>
  game !== 'bingo' && present.length === 2 ? [present[1], present[0]] : present;

/** Ends a running game when players walk away; `present` are the seat indexes still here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const forfeitResult = (game: GameId, g: any, seatCount: number, present: number[]): any => {
  const done = { ...g, done: true };
  if (seatCount === 2 && present.length === 1) return { ...done, winner: present[0] };
  if (game === 'dots') {
    const scores = g.scores as number[];
    const best = Math.max(...scores);
    return { ...done, winner: scores.filter((s) => s === best).length > 1 ? -1 : scores.indexOf(best) };
  }
  return { ...done, winner: -1 };
};

/* ---------------- Chat invites ---------------- */
// An invite travels as a normal chat message so it uses the same delivery paths.
export interface GameInvite { code: string; game: GameId; host: string }

export const inviteToken = (code: string, game: GameId, host: string) => `::game|${code}|${game}|${host}::`;

export const parseInvite = (content: string): GameInvite | null => {
  const m = /^::game\|([A-Z0-9]{5})\|(tictactoe|connect4|dots|bingo)\|([\s\S]{1,48})::$/.exec(content);
  return m ? { code: m[1], game: m[2] as GameId, host: m[3] } : null;
};

/* ---------------- Dispatch ---------------- */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const initGame = (game: GameId, players: number): any => {
  switch (game) {
    case 'tictactoe': return tttInit();
    case 'connect4': return c4Init();
    case 'dots': return dotsInit(players);
    case 'bingo': return bingoDraw(bingoInit(players));
  }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const applyMove = (game: GameId, g: any, seat: number, move: any): any | null => {
  switch (game) {
    case 'tictactoe': return tttMove(g, seat, move);
    case 'connect4': return c4Move(g, seat, move);
    case 'dots': return dotsMove(g, seat, move);
    case 'bingo': return bingoMove(g, seat, move);
  }
};
