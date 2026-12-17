import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CircleDot, Copy, Gamepad2, Grip, Hash, Ticket, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase, type NexTalkUser } from '../../utils/supabase';
import { uuid } from '../../utils/uuid';
import {
  GAMES, SEAT_COLORS, applyMove, bingoDraw, initGame, type GameId, type RoomState,
} from '../../utils/games';
import { Avatar } from './ui/Avatar';
import { GameBoard } from './GameBoards';

type Channel = ReturnType<typeof supabase.channel>;

interface Member { sessionId: string; id: string; name: string; avatarUrl: string; joinedAt: number; host: boolean }
interface RoomInfo { roomId: string; game: GameId; hostName: string; count: number; max: number; status: RoomState['status'] }

const ICONS: Record<GameId, React.ReactNode> = {
  tictactoe: <Hash size={20} />,
  connect4: <CircleDot size={20} />,
  dots: <Grip size={20} />,
  bingo: <Ticket size={20} />,
};

const makeCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(5);
  (crypto?.getRandomValues ? crypto.getRandomValues(bytes) : bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); }));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

/* ------------------------------------------------------------------ room sync */
const useGameRoom = (roomId: string, me: NexTalkUser, hostGame: GameId | null) => {
  const isHost = hostGame !== null;
  const [sessionId] = useState(() => uuid());
  const [members, setMembers] = useState<Member[]>([]);
  const [state, setState] = useState<RoomState | null>(null);
  const [hostGone, setHostGone] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const stateRef = useRef<RoomState | null>(null);
  const membersRef = useRef<Member[]>([]);
  const chRef = useRef<Channel | null>(null);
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

  // Host is the single source of truth: it validates every move.
  const applyFrom = useCallback((from: string, move: unknown) => {
    const cur = stateRef.current;
    if (!cur || cur.status !== 'playing' || !cur.g) return;
    const seat = cur.seats.findIndex((s) => s.id === from);
    if (seat < 0) return;
    const g = applyMove(cur.game, cur.g, seat, move);
    if (g) publish({ g, status: g.done ? 'over' : 'playing' });
  }, [publish]);

  useEffect(() => {
    if (hostGame) commit({ v: 0, status: 'waiting', game: hostGame, seats: [], g: null });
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
  }, [roomId, hostGame, sessionId, commit, applyFrom]);

  const start = useCallback(() => {
    const cur = stateRef.current;
    if (!cur || !hostGame) return;
    const meta = GAMES.find((g) => g.id === cur.game);
    if (!meta) return;
    const seats = membersRef.current.slice(0, meta.max).map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl }));
    if (seats.length < meta.min) return;
    publish({ status: 'playing', seats, g: initGame(cur.game, seats.length) });
  }, [hostGame, publish]);

  const act = useCallback((move: unknown) => {
    if (hostGame) applyFrom(meRef.current.id, move);
    else void chRef.current?.send({ type: 'broadcast', event: 'move', payload: { from: meRef.current.id, move } });
  }, [hostGame, applyFrom]);

  // Bingo numbers are called automatically by the host.
  useEffect(() => {
    if (!hostGame || state?.status !== 'playing' || state.game !== 'bingo') return undefined;
    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      if (!cur || cur.status !== 'playing' || !cur.g) return;
      const g = bingoDraw(cur.g);
      publish({ g, status: g.done ? 'over' : 'playing' });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [hostGame, state?.status, state?.game, publish]);

  const mySeat = state ? state.seats.findIndex((s) => s.id === me.id) : -1;
  return { state, members, isHost, start, act, hostGone, notFound, mySeat };
};

/* ------------------------------------------------------------------ room view */
const RoomView: React.FC<{
  roomId: string;
  hostGame: GameId | null;
  me: NexTalkUser;
  onInfo: (info: RoomInfo | null) => void;
  onLeave: () => void;
  onInvite?: (code: string, game: GameId) => void;
}> = ({ roomId, hostGame, me, onInfo, onLeave, onInvite }) => {
  const [invited, setInvited] = useState(false);
  const { state, members, isHost, start, act, hostGone, notFound, mySeat } = useGameRoom(roomId, me, hostGame);
  const meta = state ? GAMES.find((g) => g.id === state.game) : undefined;

  useEffect(() => {
    if (hostGame && state && meta) {
      onInfo({ roomId, game: hostGame, hostName: me.displayName, count: members.length, max: meta.max, status: state.status });
    }
  }, [hostGame, state?.status, members.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onInfo(null), []); // eslint-disable-line react-hooks/exhaustive-deps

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
  if (!state || !meta) {
    return <p className="py-12 text-center text-sm text-[#A0A0AD]">Joining room…</p>;
  }

  const inGame = mySeat >= 0;
  const g = state.g;
  const turnSeat: number | null = state.status === 'playing' && typeof g?.turn === 'number' ? g.turn : null;
  let banner = '';
  if (state.status === 'waiting') banner = isHost ? (members.length >= meta.min ? 'Everyone in? Start the game.' : `Waiting for players (need ${meta.min}+)`) : 'Waiting for the host to start…';
  else if (state.status === 'playing') banner = turnSeat === null ? 'Game on. Mark your numbers.' : turnSeat === mySeat ? 'Your turn' : `${state.seats[turnSeat]?.name ?? 'Player'}’s turn`;
  else if (g?.winner === -1) banner = 'It’s a draw.';
  else if (typeof g?.winner === 'number') banner = g.winner === mySeat ? 'You won!' : `${state.seats[g.winner]?.name ?? 'Someone'} won.`;
  else banner = 'Game over';
  const missing = state.status === 'playing' ? state.seats.filter((s) => !members.some((m) => m.id === s.id)) : [];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#A0A0AD]">{meta.name}</span>
        <button type="button" onClick={copyCode} className="flex items-center gap-1.5 rounded-full border border-[#2C2C35] px-3 py-1.5 text-xs font-semibold text-[#67e8f9]" aria-label={`Copy room code ${roomId}`}>
          <Copy size={13} /> Code {roomId}
        </button>
      </div>

      <div className="flex w-full flex-wrap gap-2">
        {(state.status === 'waiting' ? members.map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl })) : state.seats).map((p, i) => (
          <div key={p.id} className={`flex items-center gap-2 rounded-full bg-[#1F1F26] py-1 pl-1 pr-3 text-xs font-semibold ${turnSeat === i ? 'ring-2 ring-[#67e8f9]' : ''}`}>
            <Avatar src={p.avatarUrl} name={p.name} size="md" />
            <span className="max-w-[7rem] truncate">{p.name}{p.id === me.id ? ' (you)' : ''}</span>
            {state.status !== 'waiting' && <span className="h-2.5 w-2.5 rounded-full" style={{ background: SEAT_COLORS[i % SEAT_COLORS.length] }} />}
            {state.game === 'dots' && state.status !== 'waiting' && <span className="text-[#A0A0AD]">{g.scores[i]}</span>}
          </div>
        ))}
      </div>

      <p role="status" className="text-base font-bold">{banner}</p>

      {isHost && state.status === 'waiting' && onInvite && (
        <button
          type="button"
          disabled={invited}
          onClick={() => { onInvite(roomId, state.game); setInvited(true); }}
          className="h-10 rounded-xl border border-[#3A3A45] px-4 text-xs font-bold text-[#67e8f9] disabled:text-[#8E8E9C]"
        >
          {invited ? 'Invite sent to the chat' : 'Invite everyone in the chat'}
        </button>
      )}

      {state.status !== 'waiting' && g && (
        inGame
          ? <GameBoard game={state.game} g={g} seats={state.seats} mySeat={mySeat} act={act} />
          : <p className="text-sm text-[#A0A0AD]">This game already started. You can watch, or leave and join another room.</p>
      )}

      {(missing.length > 0 || hostGone) && state.status === 'playing' && (
        <p className="text-xs text-amber-300">{hostGone ? 'The host left. This game cannot continue.' : `${missing.map((m) => m.name).join(', ')} left the game.`}</p>
      )}
      {hostGone && state.status !== 'playing' && <p className="text-xs text-amber-300">The host left this room.</p>}

      <div className="flex w-full gap-2">
        {isHost && state.status === 'waiting' && (
          <button type="button" onClick={start} disabled={members.length < meta.min}
            className="h-12 flex-1 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-sm font-bold disabled:opacity-40">
            Start game
          </button>
        )}
        {isHost && state.status === 'over' && (
          <button type="button" onClick={start} className="h-12 flex-1 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-sm font-bold">Play again</button>
        )}
        <button type="button" onClick={onLeave} className="h-12 flex-1 rounded-xl border border-[#2C2C35] text-sm font-semibold text-[#C9C9D3] hover:bg-[#1F1F26]">Leave room</button>
      </div>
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
  const [sessionId] = useState(() => uuid());
  const lobbyRef = useRef<Channel | null>(null);
  const readyRef = useRef(false);
  const myRoomRef = useRef<RoomInfo | null>(null);

  const track = useCallback(() => {
    if (lobbyRef.current && readyRef.current) {
      void lobbyRef.current.track({ sessionId, room: myRoomRef.current });
    }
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
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#2C2C35] bg-[#17171C] pb-[calc(env(safe-area-inset-bottom)+var(--nt-bottom-reserve,0px))] shadow-2xl sm:rounded-3xl sm:pb-0"
      >
        <div className="flex items-center justify-between border-b border-[#23232A] px-5 py-4">
          <div className="flex items-center gap-2">
            {inRoom && (
              <button type="button" onClick={() => setView(null)} aria-label="Leave room and go back" className="-ml-2 rounded-full p-2 text-[#A0A0AD] hover:bg-[#23232A] hover:text-white">
                <ArrowLeft size={18} />
              </button>
            )}
            <h2 id="games-title" className="flex items-center gap-2 font-bold"><Gamepad2 size={18} className="text-[#67e8f9]" /> Games</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close games" className="rounded-full p-2 text-[#A0A0AD] hover:bg-[#23232A] hover:text-white"><X size={18} /></button>
        </div>

        <div className="overflow-y-auto p-5">
          {view ? (
            <RoomView key={view.roomId} roomId={view.roomId} hostGame={view.host} me={currentUser} onInfo={setInfo} onLeave={() => setView(null)} onInvite={onInvite} />
          ) : (
            <div className="flex flex-col gap-5">
              <div className="grid gap-3">
                {GAMES.map((game) => (
                  <div key={game.id} className="flex items-center gap-3 rounded-2xl border border-[#2C2C35] bg-[#1F1F26] p-3.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#111114] text-[#67e8f9]">{ICONS[game.id]}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm font-bold">{game.name}<span className="rounded-full bg-[#111114] px-2 py-0.5 text-[10px] font-semibold text-[#A0A0AD]">{game.tag}</span></div>
                      <p className="text-xs text-[#A0A0AD]">{game.blurb}</p>
                    </div>
                    <button type="button" onClick={() => setView({ roomId: makeCode(), host: game.id })}
                      className="h-10 shrink-0 rounded-xl bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] px-4 text-xs font-bold">Create</button>
                  </div>
                ))}
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#A0A0AD]"><Users size={14} /> Open rooms</h3>
                {rooms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#2C2C35] p-4 text-center text-xs text-[#A0A0AD]">No open rooms yet. Create one and others can join.</p>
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
      </motion.div>
    </div>
  );
};
