import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft, CircleDot, Copy, Gamepad2, Grip, Hash, MessageCircle, Send, Ticket, Trophy, Users, X, Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase, type NexTalkUser } from '../../utils/supabase';
import { uuid } from '../../utils/uuid';
import {
  GAMES, SEAT_COLORS, applyMove, bingoDraw, forfeitResult, initGame, nextSeats, type GameId, type RoomState, type Seat,
} from '../../utils/games';
import { Avatar } from './ui/Avatar';
import { GameBoard } from './GameBoards';

type Channel = ReturnType<typeof supabase.channel>;

interface Member { sessionId: string; id: string; name: string; avatarUrl: string; joinedAt: number; host: boolean }
interface RoomInfo { roomId: string; game: GameId; hostName: string; count: number; max: number; status: RoomState['status'] }
interface ChatLine { id: string; from: string; name: string; text: string; ts: number }

const ICONS: Record<GameId, React.ReactNode> = {
  tictactoe: <Hash size={20} />,
  connect4: <CircleDot size={20} />,
  dots: <Grip size={20} />,
  bingo: <Ticket size={20} />,
};

const makeCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(5);
  if (crypto?.getRandomValues) crypto.getRandomValues(bytes);
  else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

const vibrate = (pattern: number | number[]) => {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
};

/* ------------------------------------------------------------------ room sync */
const useGameRoom = (roomId: string, me: NexTalkUser, hostGame: GameId | null) => {
  const isHost = hostGame !== null;
  const [sessionId] = useState(() => uuid());
  const [members, setMembers] = useState<Member[]>([]);
  const [state, setState] = useState<RoomState | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [hostGone, setHostGone] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const stateRef = useRef<RoomState | null>(null);
  const membersRef = useRef<Member[]>([]);
  const chRef = useRef<Channel | null>(null);
  const startRef = useRef<() => void>(() => undefined);
  const lastChatRef = useRef(0);
  const meRef = useRef(me);
  meRef.current = me;

  const commit = useCallback((next: RoomState) => { stateRef.current = next; setState(next); }, []);

  const publish = useCallback((patch: Partial<RoomState>) => {
    const cur = stateRef.current;
    if (!cur) return;
    const next = { ...cur, ...patch, v: cur.v + 1 };
    commit(next);
    void chRef.current?.send({ type: 'broadcast', event: 'state', payload: next });
  }, [commit]);

  const addChat = useCallback((line: ChatLine) => {
    setChat((current) => (current.some((l) => l.id === line.id) ? current : [...current, line].slice(-60)));
  }, []);

  // Ends the round and records the win for the series scoreboard.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finish = useCallback((g: any, extra: Partial<RoomState> = {}) => {
    const cur = stateRef.current;
    if (!cur) return;
    let { wins } = cur;
    const w = g?.winner;
    const winner = typeof w === 'number' && w >= 0 ? cur.seats[w] : undefined;
    if (winner) wins = { ...wins, [winner.id]: (wins[winner.id] || 0) + 1 };
    publish({ g, status: 'over', wins, rematch: [], startIn: null, ...extra });
  }, [publish]);

  // Host is the single source of truth: it validates every move.
  const applyFrom = useCallback((from: string, move: unknown) => {
    const cur = stateRef.current;
    if (!cur || cur.status !== 'playing' || !cur.g) return;
    const seat = cur.seats.findIndex((s) => s.id === from);
    if (seat < 0) return;
    const g = applyMove(cur.game, cur.g, seat, move);
    if (!g) return;
    if (g.done) finish(g); else publish({ g });
  }, [publish, finish]);

  const begin = useCallback((seats: Seat[]) => {
    const cur = stateRef.current;
    if (!cur) return;
    publish({
      status: 'playing', seats, g: initGame(cur.game, seats.length),
      startIn: null, rematch: [], forfeit: null, round: cur.round + 1,
    });
  }, [publish]);

  const start = useCallback(() => {
    const cur = stateRef.current;
    if (!cur || !hostGame || cur.status !== 'waiting') return;
    const meta = GAMES.find((g) => g.id === cur.game);
    if (!meta) return;
    const seats = membersRef.current.slice(0, meta.max).map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl }));
    if (seats.length >= meta.min) begin(seats);
  }, [hostGame, begin]);
  startRef.current = start;

  // A rematch starts as soon as everyone still in the room has accepted.
  const voteRematch = useCallback((id: string) => {
    const cur = stateRef.current;
    if (!cur || cur.status !== 'over' || !cur.seats.some((s) => s.id === id)) return;
    const meta = GAMES.find((g) => g.id === cur.game);
    if (!meta) return;
    const votes = cur.rematch.includes(id) ? cur.rematch : [...cur.rematch, id];
    const present = cur.seats.filter((s) => membersRef.current.some((m) => m.id === s.id));
    if (present.length >= meta.min && present.every((s) => votes.includes(s.id))) begin(nextSeats(cur.game, present));
    else publish({ rematch: votes });
  }, [begin, publish]);

  useEffect(() => {
    if (hostGame) {
      commit({
        v: 0, status: 'waiting', game: hostGame, seats: [], g: null,
        round: 0, wins: {}, rematch: [], startIn: null, forfeit: null,
      });
    }
    let disposed = false;
    let askTimer: number | undefined;
    let goneTimer: number | undefined;
    let seenHost = false;

    const connect = () => {
      if (disposed) return;
      const channel = supabase.channel(`nex-talk-game-${roomId}`, {
        config: { presence: { key: sessionId }, broadcast: { self: false } },
      });
      chRef.current = channel;

      channel
        .on('presence', { event: 'sync' }, () => {
          const raw = Object.values(channel.presenceState<Member>()).flat() as unknown as Member[];
          const byId = new Map<string, Member>();
          raw.filter((m) => m?.id).sort((a, b) => a.joinedAt - b.joinedAt).forEach((m) => {
            if (!byId.has(m.id)) byId.set(m.id, m);
          });
          const list = [...byId.values()].sort((a, b) => Number(b.host) - Number(a.host) || a.joinedAt - b.joinedAt);
          membersRef.current = list;
          setMembers(list);
          if (list.some((m) => m.host)) {
            seenHost = true;
            window.clearTimeout(goneTimer);
            setHostGone(false);
          } else if (seenHost && !hostGame) {
            window.clearTimeout(goneTimer);
            goneTimer = window.setTimeout(() => setHostGone(true), 5000);
          }
        })
        .on('broadcast', { event: 'state' }, ({ payload }) => {
          if (hostGame) return;
          const next = payload as RoomState;
          if (next && typeof next.v === 'number' && (!stateRef.current || next.v > stateRef.current.v)) commit(next);
        })
        .on('broadcast', { event: 'req' }, () => {
          if (hostGame && stateRef.current) void channel.send({ type: 'broadcast', event: 'state', payload: stateRef.current });
        })
        .on('broadcast', { event: 'move' }, ({ payload }) => {
          if (hostGame && payload && typeof payload.from === 'string') applyFrom(payload.from, payload.move);
        })
        .on('broadcast', { event: 'rematch' }, ({ payload }) => {
          if (hostGame && payload && typeof payload.from === 'string') voteRematch(payload.from);
        })
        .on('broadcast', { event: 'chat' }, ({ payload }) => {
          const l = payload as Partial<ChatLine> | null;
          if (l && typeof l.id === 'string' && typeof l.from === 'string' && typeof l.name === 'string' && typeof l.text === 'string') {
            addChat({ id: l.id, from: l.from, name: l.name.slice(0, 24), text: l.text.slice(0, 200), ts: Number(l.ts) || Date.now() });
          }
        })
        .subscribe(async (status) => {
          if (disposed || chRef.current !== channel || status !== 'SUBSCRIBED') return;
          await channel.track({
            sessionId, id: meRef.current.id, name: meRef.current.displayName,
            avatarUrl: meRef.current.avatarUrl, joinedAt: Date.now(), host: Boolean(hostGame),
          });
          if (!hostGame) {
            const ask = () => void channel.send({ type: 'broadcast', event: 'req', payload: {} });
            let tries = 0;
            ask();
            askTimer = window.setInterval(() => {
              tries += 1;
              if (stateRef.current) { window.clearInterval(askTimer); return; }
              if (tries > 6) { window.clearInterval(askTimer); setNotFound(true); return; }
              ask();
            }, 1500);
          }
        });
    };

    // Deferred so React StrictMode does not subscribe the same topic twice.
    const startTimer = window.setTimeout(connect, 0);
    return () => {
      disposed = true;
      window.clearTimeout(startTimer);
      window.clearInterval(askTimer);
      window.clearTimeout(goneTimer);
      const channel = chRef.current;
      chRef.current = null;
      if (channel) { void channel.untrack(); void supabase.removeChannel(channel); }
    };
  }, [roomId, hostGame, sessionId, commit, applyFrom, voteRematch, addChat]);

  const status = state?.status;
  const startIn = state?.startIn ?? null;
  const gameId = state?.game;

  // Auto start: the moment the room is full a short countdown begins.
  useEffect(() => {
    if (!hostGame || status !== 'waiting') return;
    const meta = GAMES.find((g) => g.id === gameId);
    if (!meta) return;
    const full = members.length >= meta.max;
    if (full && startIn === null) publish({ startIn: 3000 });
    else if (!full && startIn !== null) publish({ startIn: null });
  }, [hostGame, status, gameId, startIn, members.length, publish]);

  useEffect(() => {
    if (!hostGame || status !== 'waiting' || startIn === null) return undefined;
    const timer = window.setTimeout(() => startRef.current(), startIn);
    return () => window.clearTimeout(timer);
  }, [hostGame, status, startIn]);

  // Bingo numbers are called automatically by the host.
  useEffect(() => {
    if (!hostGame || status !== 'playing' || gameId !== 'bingo') return undefined;
    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      if (!cur || cur.status !== 'playing' || !cur.g) return;
      const g = bingoDraw(cur.g);
      if (g.done) finish(g); else publish({ g });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [hostGame, status, gameId, publish, finish]);

  // If a player leaves mid-game the others win by forfeit instead of waiting forever.
  const seatsKey = state?.seats.map((s) => s.id).join(',');
  useEffect(() => {
    if (!hostGame || status !== 'playing') return undefined;
    const cur0 = stateRef.current;
    if (!cur0 || !cur0.seats.some((s) => !members.some((m) => m.id === s.id))) return undefined;
    const timer = window.setTimeout(() => {
      const cur = stateRef.current;
      if (!cur || cur.status !== 'playing' || !cur.g) return;
      const here = (s: Seat) => membersRef.current.some((m) => m.id === s.id);
      const gone = cur.seats.filter((s) => !here(s));
      if (!gone.length) return;
      const present = cur.seats.map((s, i) => (here(s) ? i : -1)).filter((i) => i >= 0);
      finish(forfeitResult(cur.game, cur.g, cur.seats.length, present), { forfeit: gone.map((s) => s.name).join(', ') });
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [hostGame, status, seatsKey, members, finish]);

  const act = useCallback((move: unknown) => {
    if (hostGame) applyFrom(meRef.current.id, move);
    else void chRef.current?.send({ type: 'broadcast', event: 'move', payload: { from: meRef.current.id, move } });
  }, [hostGame, applyFrom]);

  const rematch = useCallback(() => {
    if (hostGame) voteRematch(meRef.current.id);
    else void chRef.current?.send({ type: 'broadcast', event: 'rematch', payload: { from: meRef.current.id } });
  }, [hostGame, voteRematch]);

  const sendChat = useCallback((raw: string) => {
    const text = raw.trim().slice(0, 200);
    const now = Date.now();
    if (!text || now - lastChatRef.current < 400) return;
    lastChatRef.current = now;
    const line: ChatLine = { id: uuid(), from: meRef.current.id, name: meRef.current.displayName, text, ts: now };
    addChat(line);
    void chRef.current?.send({ type: 'broadcast', event: 'chat', payload: line });
  }, [addChat]);

  const mySeat = state ? state.seats.findIndex((s) => s.id === me.id) : -1;
  return { state, members, isHost, start, act, rematch, chat, sendChat, hostGone, notFound, mySeat };
};

/* ------------------------------------------------------------------ small chat */
const GameChat: React.FC<{
  lines: ChatLine[]; meId: string; open: boolean; unread: number; onToggle: () => void; onSend: (text: string) => void;
}> = ({ lines, meId, open, unread, onToggle, onSend }) => {
  const [text, setText] = useState('');
  const inputId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [lines.length, open]);

  const submit = (e: React.FormEvent) => { e.preventDefault(); onSend(text); setText(''); };

  return (
    <div className="w-full rounded-2xl border border-[#2C2C35] bg-[#111114]/70">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#A0A0AD]">
        <span className="flex items-center gap-2"><MessageCircle size={14} /> Game chat</span>
        {!open && unread > 0 && <span className="rounded-full bg-[#ec4899] px-2 py-0.5 text-[10px] text-white">{unread} new</span>}
        {open && <span className="text-[10px] font-semibold normal-case tracking-normal">Hide</span>}
      </button>
      {open && (
        <div className="border-t border-[#23232A] p-2.5">
          <div ref={listRef} className="mb-2 flex max-h-32 min-h-16 flex-col gap-1.5 overflow-y-auto pr-1" aria-live="polite">
            {lines.length === 0 && <p className="m-auto text-xs text-[#8E8E9C]">Say something to the other players.</p>}
            {lines.map((l) => (
              <p key={l.id} className="break-words text-sm leading-snug">
                <b className={l.from === meId ? 'text-[#67e8f9]' : 'text-[#c4b5fd]'}>{l.from === meId ? 'You' : l.name}</b>
                <span className="text-[#E4E4EC]"> {l.text}</span>
              </p>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor={inputId} className="sr-only">Message to players</label>
            <input id={inputId} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Type a message…"
              className="h-10 min-w-0 flex-1 rounded-xl border border-[#2C2C35] bg-[#17171C] px-3 text-sm outline-none placeholder:text-[#8E8E9C] focus:border-[#22d3ee]" />
            <button type="submit" disabled={!text.trim()} aria-label="Send chat message"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] disabled:opacity-40"><Send size={16} /></button>
          </form>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ room view */
const RoomView: React.FC<{
  roomId: string;
  hostGame: GameId | null;
  me: NexTalkUser;
  onInfo: (info: RoomInfo | null) => void;
  onLeave: () => void;
  onPlaying: (playing: boolean) => void;
  onInvite?: (code: string, game: GameId) => void;
}> = ({ roomId, hostGame, me, onInfo, onLeave, onPlaying, onInvite }) => {
  const { state, members, isHost, start, act, rematch, chat, sendChat, hostGone, notFound, mySeat } = useGameRoom(roomId, me, hostGame);
  const [invited, setInvited] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [unread, setUnread] = useState(0);
  const [secs, setSecs] = useState<number | null>(null);
  const seenChat = useRef(0);

  const meta = state ? GAMES.find((g) => g.id === state.game) : undefined;
  const g = state?.g;
  const status = state?.status;
  const startIn = state?.startIn ?? null;
  const round = state?.round ?? 0;
  const turnSeat: number | null = status === 'playing' && typeof g?.turn === 'number' ? g.turn : null;
  const myTurn = turnSeat !== null && turnSeat === mySeat;
  const winner: number | null = status === 'over' && typeof g?.winner === 'number' ? g.winner : null;
  const result = status !== 'over' ? null : winner === -1 || winner === null ? 'draw' : winner === mySeat ? 'win' : mySeat < 0 ? 'watch' : 'lose';

  useEffect(() => {
    if (hostGame && state && meta) {
      onInfo({ roomId, game: hostGame, hostName: me.displayName, count: members.length, max: meta.max, status: state.status });
    }
  }, [hostGame, state?.status, members.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onInfo(null), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPlaying(status === 'playing'); return () => onPlaying(false); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setDismissed(false); }, [round, status]);
  useEffect(() => { if (myTurn) vibrate(20); }, [myTurn]);
  useEffect(() => { if (result === 'win') vibrate([60, 40, 60]); else if (result) vibrate(30); }, [result, round]);

  useEffect(() => {
    if (startIn === null) { setSecs(null); return undefined; }
    const deadline = Date.now() + startIn;
    const tick = () => setSecs(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [startIn]);

  useEffect(() => {
    if (chatOpen) { setUnread(0); seenChat.current = chat.length; return; }
    const fresh = chat.slice(seenChat.current).filter((l) => l.from !== me.id).length;
    if (fresh) setUnread((u) => u + fresh);
    seenChat.current = chat.length;
  }, [chat.length, chatOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyCode = () => {
    navigator.clipboard?.writeText(roomId).then(() => toast.success('Room code copied'), () => toast.error('Could not copy'));
  };

  if (notFound && !state) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <p className="text-sm text-[#A0A0AD]">That room could not be found. It may have closed.</p>
        <button type="button" onClick={onLeave} className="h-11 rounded-xl border border-[#2C2C35] px-5 text-sm font-semibold">Back to games</button>
      </div>
    );
  }
  if (!state || !meta) return <p className="py-12 text-center text-sm text-[#A0A0AD]">Joining room…</p>;

  const players = state.status === 'waiting'
    ? members.map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl }))
    : state.seats;
  const present = (id: string) => members.some((m) => m.id === id);
  const winnerName = winner !== null && winner >= 0 ? state.seats[winner]?.name ?? 'Someone' : '';

  let banner = '';
  if (state.status === 'waiting') {
    if (secs !== null) banner = `Room full. Starting in ${secs}…`;
    else if (members.length >= meta.min) banner = isHost ? `Starts automatically at ${meta.max} players, or start now.` : 'Waiting for the host to start…';
    else banner = isHost ? `Waiting for players (need ${meta.min}+)` : 'Waiting for the host to start…';
  } else if (state.status === 'playing') {
    banner = turnSeat === null ? 'Game on. Mark your numbers.' : myTurn ? 'Your turn' : `${state.seats[turnSeat]?.name ?? 'Player'}’s turn`;
  } else if (result === 'draw') banner = 'It’s a draw.';
  else banner = result === 'win' ? 'You won!' : `${winnerName} won.`;

  const myVote = state.rematch.includes(me.id);
  const hostLeft = hostGone;

  return (
    <div className="relative flex flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#A0A0AD]">
          {meta.name}{round > 1 ? ` · Round ${round}` : ''}
        </span>
        <button type="button" onClick={copyCode} className="flex items-center gap-1.5 rounded-full border border-[#2C2C35] px-3 py-1.5 text-xs font-semibold text-[#67e8f9]" aria-label={`Copy room code ${roomId}`}>
          <Copy size={13} /> Code {roomId}
        </button>
      </div>

      <div className="flex w-full flex-wrap gap-2">
        {players.map((p, i) => {
          const wins = state.wins[p.id] || 0;
          const away = state.status === 'playing' && !present(p.id);
          return (
            <div key={p.id} className={`flex items-center gap-2 rounded-full bg-[#1F1F26] py-1 pl-1 pr-3 text-xs font-semibold ${turnSeat === i ? 'ring-2 ring-[#67e8f9]' : ''} ${away ? 'opacity-50' : ''}`}>
              <Avatar src={p.avatarUrl} name={p.name} size="md" />
              <span className="max-w-[7rem] truncate">{p.name}{p.id === me.id ? ' (you)' : ''}{away ? ' · left' : ''}</span>
              {state.status !== 'waiting' && <span className="h-2.5 w-2.5 rounded-full" style={{ background: SEAT_COLORS[i % SEAT_COLORS.length] }} />}
              {state.game === 'dots' && state.status !== 'waiting' && g?.scores && <span className="text-[#A0A0AD]">{g.scores[i]}</span>}
              {wins > 0 && <span className="flex items-center gap-0.5 text-[#fbbf24]" aria-label={`${wins} wins`}><Trophy size={12} />{wins}</span>}
            </div>
          );
        })}
      </div>

      <p role="status" className={`text-base font-bold ${myTurn ? 'text-[#67e8f9]' : ''}`}>{banner}</p>

      {state.status === 'waiting' && (
        <div className="flex w-full flex-wrap gap-2">
          {isHost && onInvite && (
            <button type="button" disabled={invited} onClick={() => { onInvite(roomId, state.game); setInvited(true); }}
              className="h-10 flex-1 rounded-xl border border-[#3A3A45] px-4 text-xs font-bold text-[#67e8f9] disabled:text-[#8E8E9C]">
              {invited ? 'Invite sent to the chat' : 'Invite everyone in the chat'}
            </button>
          )}
          {isHost && members.length >= meta.min && (
            <button type="button" onClick={start} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] px-4 text-xs font-bold">
              <Zap size={14} /> Start now
            </button>
          )}
        </div>
      )}

      {state.status !== 'waiting' && g && (
        <GameBoard game={state.game} g={g} seats={state.seats} mySeat={mySeat} act={act} />
      )}
      {state.status !== 'waiting' && mySeat < 0 && <p className="text-xs text-[#A0A0AD]">You are watching this game.</p>}

      {state.status === 'playing' && state.seats.some((s) => !present(s.id)) && (
        <p className="text-xs text-amber-300">A player left. The game ends in a few seconds if they do not come back.</p>
      )}
      {hostLeft && <p className="text-xs text-amber-300">The host left this room.</p>}

      <GameChat lines={chat} meId={me.id} open={chatOpen} unread={unread} onToggle={() => setChatOpen((o) => !o)} onSend={sendChat} />

      <div className="flex w-full gap-2">
        {state.status === 'over' && dismissed && mySeat >= 0 && !hostLeft && (
          <button type="button" onClick={rematch} disabled={myVote} className="h-12 flex-1 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-sm font-bold disabled:opacity-60">
            {myVote ? 'Waiting for others…' : 'Rematch'}
          </button>
        )}
        <button type="button" onClick={onLeave} className="h-12 flex-1 rounded-xl border border-[#2C2C35] text-sm font-semibold text-[#C9C9D3] hover:bg-[#1F1F26]">Leave room</button>
      </div>

      {state.status === 'over' && !dismissed && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.9, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="result-title"
            className="w-full max-w-xs rounded-3xl border border-[#2C2C35] bg-[#17171C] p-6 text-center shadow-2xl"
          >
            <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${result === 'win' ? 'bg-[#fbbf24]/15 text-[#fbbf24]' : 'bg-[#1F1F26] text-[#A0A0AD]'}`}>
              <Trophy size={30} className={result === 'win' ? 'animate-bounce' : ''} />
            </span>
            <h3 id="result-title" className="mt-3 text-xl font-extrabold">
              {result === 'win' ? 'You won!' : result === 'draw' ? 'It’s a draw' : `${winnerName} won`}
            </h3>
            {state.forfeit && <p className="mt-1 text-xs text-amber-300">{state.forfeit} left the game.</p>}
            {Object.keys(state.wins).length > 0 && (
              <p className="mt-2 text-xs text-[#A0A0AD]">
                Series: {state.seats.map((s) => `${s.id === me.id ? 'You' : s.name} ${state.wins[s.id] || 0}`).join(' · ')}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2">
              {mySeat >= 0 && !hostLeft && (
                <button type="button" onClick={rematch} disabled={myVote} className="h-12 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-sm font-bold disabled:opacity-60">
                  {myVote
                    ? `Waiting for others (${state.rematch.length}/${state.seats.filter((s) => present(s.id)).length})`
                    : 'Rematch'}
                </button>
              )}
              <button type="button" onClick={onLeave} className="h-12 rounded-xl border border-[#2C2C35] text-sm font-semibold text-[#C9C9D3] hover:bg-[#1F1F26]">Exit</button>
              <button type="button" onClick={() => setDismissed(true)} className="h-9 text-xs font-semibold text-[#8E8E9C] hover:text-white">View board</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ hub */
export const GameHub: React.FC<{
  currentUser: NexTalkUser;
  onClose: () => void;
  initialRoom?: string | null;
  onInvite?: (code: string, game: GameId) => void;
}> = ({ currentUser, onClose, initialRoom = null, onInvite }) => {
  const [view, setView] = useState<{ roomId: string; host: GameId | null } | null>(
    initialRoom ? { roomId: initialRoom, host: null } : null,
  );
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [code, setCode] = useState('');
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [sessionId] = useState(() => uuid());
  const lobbyRef = useRef<Channel | null>(null);
  const readyRef = useRef(false);
  const myRoomRef = useRef<RoomInfo | null>(null);
  const playingRef = useRef(false);

  const track = useCallback(() => {
    if (lobbyRef.current && readyRef.current) void lobbyRef.current.track({ sessionId, room: myRoomRef.current });
  }, [sessionId]);

  useEffect(() => {
    let disposed = false;
    const connect = () => {
      if (disposed) return;
      const lobby = supabase.channel('nex-talk-games-lobby', { config: { presence: { key: sessionId } } });
      lobbyRef.current = lobby;
      lobby
        .on('presence', { event: 'sync' }, () => {
          const all = Object.values(lobby.presenceState<{ room: RoomInfo | null }>()).flat();
          const open = all
            .map((entry) => (entry as unknown as { room: RoomInfo | null }).room)
            .filter((r): r is RoomInfo => Boolean(r) && r!.status === 'waiting' && r!.count < r!.max);
          setRooms(open);
        })
        .subscribe((status) => {
          if (disposed || lobbyRef.current !== lobby) return;
          if (status === 'SUBSCRIBED') { readyRef.current = true; track(); }
        });
    };
    const startTimer = window.setTimeout(connect, 0);
    return () => {
      disposed = true;
      window.clearTimeout(startTimer);
      readyRef.current = false;
      const lobby = lobbyRef.current;
      lobbyRef.current = null;
      if (lobby) { void lobby.untrack(); void supabase.removeChannel(lobby); }
    };
  }, [sessionId, track]);

  const setInfo = useCallback((info: RoomInfo | null) => { myRoomRef.current = info; track(); }, [track]);
  const setPlaying = useCallback((playing: boolean) => { playingRef.current = playing; }, []);

  // Leaving a running game forfeits it, so ask first.
  const askLeave = (action: () => void) => {
    if (playingRef.current) setPending(() => action);
    else action();
  };

  const quickPlay = (game: GameId) => {
    const open = rooms.find((r) => r.game === game);
    setView(open ? { roomId: open.roomId, host: null } : { roomId: makeCode(), host: game });
  };

  const joinByCode = () => {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 5) { toast.error('Room codes have 5 characters.'); return; }
    setView({ roomId: clean, host: null });
  };

  const inRoom = view !== null;

  return (
    <div
      className="absolute inset-0 z-40 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !inRoom) onClose(); }}
    >
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="games-title"
        className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#2C2C35] bg-[#17171C] pb-[calc(env(safe-area-inset-bottom)+var(--nt-bottom-reserve,0px))] shadow-2xl sm:rounded-3xl sm:pb-0"
      >
        <div className="flex items-center justify-between border-b border-[#23232A] px-5 py-4">
          <div className="flex items-center gap-2">
            {inRoom && (
              <button type="button" onClick={() => askLeave(() => setView(null))} aria-label="Leave room and go back" className="-ml-2 rounded-full p-2 text-[#A0A0AD] hover:bg-[#23232A] hover:text-white">
                <ArrowLeft size={18} />
              </button>
            )}
            <h2 id="games-title" className="flex items-center gap-2 font-bold"><Gamepad2 size={18} className="text-[#67e8f9]" /> Games</h2>
          </div>
          <button type="button" onClick={() => askLeave(onClose)} aria-label="Close games" className="rounded-full p-2 text-[#A0A0AD] hover:bg-[#23232A] hover:text-white"><X size={18} /></button>
        </div>

        <div className="overflow-y-auto p-5">
          {view ? (
            <RoomView
              key={view.roomId}
              roomId={view.roomId}
              hostGame={view.host}
              me={currentUser}
              onInfo={setInfo}
              onPlaying={setPlaying}
              onLeave={() => askLeave(() => setView(null))}
              onInvite={onInvite}
            />
          ) : (
            <div className="flex flex-col gap-5">
              <div className="grid gap-3">
                {GAMES.map((game) => {
                  const openCount = rooms.filter((r) => r.game === game.id).length;
                  return (
                    <div key={game.id} className="flex items-center gap-3 rounded-2xl border border-[#2C2C35] bg-[#1F1F26] p-3.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#111114] text-[#67e8f9]">{ICONS[game.id]}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 text-sm font-bold">{game.name}<span className="rounded-full bg-[#111114] px-2 py-0.5 text-[10px] font-semibold text-[#A0A0AD]">{game.tag}</span></div>
                        <p className="text-xs text-[#A0A0AD]">{openCount > 0 ? `${openCount} open room${openCount > 1 ? 's' : ''} to join` : game.blurb}</p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1.5">
                        <button type="button" onClick={() => quickPlay(game.id)}
                          className="h-9 rounded-lg bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] px-4 text-xs font-bold">{openCount > 0 ? 'Join' : 'Play'}</button>
                        {openCount > 0 && (
                          <button type="button" onClick={() => setView({ roomId: makeCode(), host: game.id })}
                            className="h-7 rounded-lg border border-[#3A3A45] px-3 text-[11px] font-semibold text-[#C9C9D3]">New room</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#A0A0AD]"><Users size={14} /> Open rooms</h3>
                {rooms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#2C2C35] p-4 text-center text-xs text-[#A0A0AD]">No open rooms yet. Tap Play and others can join you.</p>
                ) : (
                  <ul className="grid gap-2">
                    {rooms.map((r) => (
                      <li key={r.roomId} className="flex items-center justify-between gap-3 rounded-xl bg-[#1F1F26] p-3 text-sm">
                        <span className="min-w-0 truncate"><b>{GAMES.find((g) => g.id === r.game)?.name}</b> <span className="text-[#A0A0AD]">· {r.hostName} · {r.count}/{r.max}</span></span>
                        <button type="button" onClick={() => setView({ roomId: r.roomId, host: null })} className="h-9 shrink-0 rounded-lg border border-[#3A3A45] px-4 text-xs font-bold text-[#67e8f9]">Join</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex gap-2">
                <label htmlFor="room-code" className="sr-only">Room code</label>
                <input id="room-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 5))} placeholder="Have a room code?"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-[#2C2C35] bg-[#111114] px-3 text-sm uppercase tracking-widest outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-[#8E8E9C] focus:border-[#22d3ee]" />
                <button type="button" onClick={joinByCode} className="h-11 rounded-xl border border-[#3A3A45] px-4 text-sm font-bold text-[#67e8f9]">Join</button>
              </div>
            </div>
          )}
        </div>

        {pending && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-5 backdrop-blur-sm">
            <div role="alertdialog" aria-modal="true" aria-labelledby="leave-title" className="w-full max-w-xs rounded-3xl border border-[#2C2C35] bg-[#17171C] p-5 text-center shadow-2xl">
              <h3 id="leave-title" className="text-base font-extrabold">Leave this game?</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A0A0AD]">The game is still running. If you leave, the others win by forfeit.</p>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setPending(null)} className="h-11 flex-1 rounded-xl border border-[#2C2C35] text-sm font-semibold text-[#C9C9D3]">Stay</button>
                <button type="button" onClick={() => { const action = pending; setPending(null); playingRef.current = false; action(); }}
                  className="h-11 flex-1 rounded-xl bg-gradient-to-br from-[#ec4899] to-[#f97316] text-sm font-bold">Leave</button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
