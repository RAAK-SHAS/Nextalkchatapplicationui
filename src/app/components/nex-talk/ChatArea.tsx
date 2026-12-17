import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Clock3,
  Gamepad2,
  LogOut,
  RefreshCw,
  Send,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from './ui/Avatar';
import { Logo } from './Logo';
import { GameHub } from './GameHub';
import { InviteCard } from './InviteCard';
import { inviteToken, parseInvite, type GameId } from '../../utils/games';
import {
  chatStore,
  cutoffIso,
  supabase,
  type DatabaseMessage,
  type NexTalkUser,
} from '../../utils/supabase';
import { uuid } from '../../utils/uuid';

interface UiMessage extends DatabaseMessage {
  delivery?: 'sending' | 'sent' | 'failed';
}

interface PresenceUser {
  sessionId: string;
  id: string;
  displayName: string;
  avatarUrl: string;
  onlineAt: string;
}

interface ChatAreaProps {
  currentUser: NexTalkUser;
  onLogout: () => void | Promise<void>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const isDatabaseMessage = (value: unknown): value is DatabaseMessage => {
  const m = value as Partial<DatabaseMessage> | null;
  return Boolean(
    m &&
      typeof m.id === 'string' &&
      typeof m.user_id === 'string' &&
      typeof m.display_name === 'string' &&
      typeof m.content === 'string' &&
      typeof m.created_at === 'string',
  );
};

const mergeMessages = (current: UiMessage[], incoming: UiMessage[]) => {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => {
    const existing = byId.get(message.id);
    byId.set(message.id, {
      ...existing,
      ...message,
      delivery: message.delivery || existing?.delivery || 'sent',
    });
  });

  return [...byId.values()]
    .filter((message) => !message.archived && new Date(message.created_at).getTime() > Date.now() - DAY_MS)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
};

const dateLabel = (value: string) => {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
};

const sameDay = (first: string, second: string) =>
  new Date(first).toDateString() === new Date(second).toDateString();

export const ChatArea: React.FC<ChatAreaProps> = ({ currentUser, onLogout }) => {
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [connected, setConnected] = useState(false);
  const [presenceUsers, setPresenceUsers] = useState<PresenceUser[]>([]);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map());
  const [newMessageCount, setNewMessageCount] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [joinCode, setJoinCode] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [exiting, setExiting] = useState(false);

  const sessionIdRef = useRef(uuid());
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const typingStopRef = useRef<number | undefined>(undefined);
  const typingTimersRef = useRef<Map<string, number>>(new Map());
  const sendTimesRef = useRef<number[]>([]);
  const previousMessageCountRef = useRef(0);
  const messagesRef = useRef<UiMessage[]>([]);
  messagesRef.current = messages;

  const addRealtimeMessage = (message: DatabaseMessage) => {
    setMessages((current) => mergeMessages(current, [{ ...message, delivery: 'sent' }]));
    if (message.user_id !== currentUser.id && !atBottomRef.current) {
      setNewMessageCount((count) => count + 1);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadHistory = async () => {
      try {
        const history = await chatStore.loadMessages();
        if (!cancelled) {
          setMessages((current) => mergeMessages(current, history.map((message) => ({
            ...message,
            delivery: 'sent',
          }))));
        }
      } catch {
        if (!cancelled) toast.error('Could not load message history.');
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let retryTimer: number | undefined;
    let attempts = 0;

    const clearTypingUser = (sessionId: string) => {
      const timer = typingTimersRef.current.get(sessionId);
      if (timer) window.clearTimeout(timer);
      typingTimersRef.current.delete(sessionId);
      setTypingUsers((current) => {
        const next = new Map(current);
        next.delete(sessionId);
        return next;
      });
    };

    const connect = () => {
      if (disposed) return;
      const channel = supabase.channel('nex-talk-universal', {
        config: {
          presence: { key: sessionIdRef.current },
          broadcast: { self: false },
        },
      });
      channelRef.current = channel;

      channel
        .on('postgres_changes', {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        }, (payload) => {
          addRealtimeMessage(payload.new as DatabaseMessage);
        })
        .on('broadcast', { event: 'message' }, ({ payload }) => {
          if (isDatabaseMessage(payload)) addRealtimeMessage(payload);
        })
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState<PresenceUser>();
          const users = Object.values(state)
            .flat()
            .map((entry) => entry as unknown as PresenceUser)
            .filter((entry) => Boolean(entry?.sessionId));
          setPresenceUsers(users);
        })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          const typing = payload as PresenceUser & { typing: boolean };
          if (!typing.sessionId || typing.sessionId === sessionIdRef.current) return;
          if (!typing.typing) {
            clearTypingUser(typing.sessionId);
            return;
          }

          setTypingUsers((current) => new Map(current).set(typing.sessionId, typing.displayName));
          const existing = typingTimersRef.current.get(typing.sessionId);
          if (existing) window.clearTimeout(existing);
          typingTimersRef.current.set(
            typing.sessionId,
            window.setTimeout(() => clearTypingUser(typing.sessionId), 2_500),
          );
        })
        .subscribe(async (status) => {
          if (disposed || channelRef.current !== channel) return;
          if (status === 'SUBSCRIBED') {
            attempts = 0;
            if (retryTimer) window.clearTimeout(retryTimer);
            setConnected(true);
            await channel.track({
              sessionId: sessionIdRef.current,
              id: currentUser.id,
              displayName: currentUser.displayName,
              avatarUrl: currentUser.avatarUrl,
              onlineAt: new Date().toISOString(),
            });
            return;
          }

          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConnected(false);
            if (retryTimer) window.clearTimeout(retryTimer);
            const delay = Math.min(1_000 * 2 ** attempts, 30_000);
            attempts += 1;
            retryTimer = window.setTimeout(async () => {
              if (channelRef.current === channel) channelRef.current = null;
              await supabase.removeChannel(channel);
              connect();
            }, delay);
          }
        });
    };

    // Deferred so React StrictMode's mount/unmount/mount does not subscribe to the
    // same topic twice (the second subscribe gets closed by the first one's leave).
    const startTimer = window.setTimeout(connect, 0);
    return () => {
      disposed = true;
      window.clearTimeout(startTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
      typingTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      const channel = channelRef.current;
      channelRef.current = null;
      if (channel) {
        channel.untrack();
        supabase.removeChannel(channel);
      }
    };
  }, [currentUser.id, currentUser.displayName, currentUser.avatarUrl]);

  // Safety net: if the realtime feed drops or is not enabled, still pick up new
  // messages. Also catches up right after a reconnect or when the tab returns.
  useEffect(() => {
    let stopped = false;

    const sync = async () => {
      if (stopped || document.hidden) return;
      try {
        const history = await chatStore.loadMessages();
        if (stopped) return;
        const known = new Set(messagesRef.current.map((message) => message.id));
        const fresh = history.filter(
          (message) => !known.has(message.id) && message.user_id !== currentUser.id,
        );
        if (fresh.length && !atBottomRef.current) {
          setNewMessageCount((count) => count + fresh.length);
        }
        setMessages((current) => {
          const next = mergeMessages(current, history.map((message) => ({
            ...message,
            delivery: 'sent' as const,
          })));
          const unchanged =
            next.length === current.length &&
            next.every((message, index) =>
              message.id === current[index].id && message.delivery === current[index].delivery);
          return unchanged ? current : next;
        });
      } catch {
        // Offline or backend unavailable: the next tick retries.
      }
    };

    const onWake = () => { if (!document.hidden) void sync(); };
    const interval = window.setInterval(sync, connected ? 10_000 : 4_000);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('online', onWake);
    window.addEventListener('focus', onWake);
    if (connected) void sync();

    return () => {
      stopped = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('online', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [connected, currentUser.id]);

  useEffect(() => {
    const archive = () => {
      const cutoff = cutoffIso();
      setMessages((current) => current.filter(
        (message) => !message.archived && message.created_at > cutoff,
      ));
      chatStore.archiveExpired().catch(() => undefined);
    };

    archive();
    const interval = window.setInterval(archive, 3 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const hasNewMessages = messages.length > previousMessageCountRef.current;
    const latest = messages[messages.length - 1];
    if (hasNewMessages && (atBottomRef.current || latest?.user_id === currentUser.id)) {
      requestAnimationFrame(() => endRef.current?.scrollIntoView({
        behavior: previousMessageCountRef.current ? 'smooth' : 'auto',
      }));
      setNewMessageCount(0);
    }
    previousMessageCountRef.current = messages.length;
  }, [messages, currentUser.id]);

  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = '0px';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 96)}px`;
  }, [inputText]);

  const sendTyping = (typing: boolean) => {
    channelRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        sessionId: sessionIdRef.current,
        id: currentUser.id,
        displayName: currentUser.displayName,
        avatarUrl: currentUser.avatarUrl,
        onlineAt: new Date().toISOString(),
        typing,
      },
    });
  };

  const handleInput = (value: string) => {
    setInputText(value.slice(0, 1000));
    sendTyping(Boolean(value.trim()));
    if (typingStopRef.current) window.clearTimeout(typingStopRef.current);
    typingStopRef.current = window.setTimeout(() => sendTyping(false), 1_400);
  };

  const insertMessage = async (message: UiMessage) => {
    try {
      const saved = await chatStore.sendMessage({
        id: message.id,
        userId: message.user_id,
        displayName: message.display_name,
        avatarUrl: message.avatar_url || '',
        content: message.content,
      });
      setMessages((current) => mergeMessages(
        current.filter((item) => item.id !== message.id),
        [{ ...saved, delivery: 'sent' }],
      ));
      // Second delivery route besides the database change feed.
      Promise.resolve(channelRef.current?.send({
        type: 'broadcast',
        event: 'message',
        payload: saved,
      })).catch(() => undefined);
    } catch {
      setMessages((current) => current.map((item) =>
        item.id === message.id ? { ...item, delivery: 'failed' } : item
      ));
      toast.error('Message failed to send. Tap it to retry.');
    }
  };

  const handleSend = () => {
    const content = inputText.trim();
    if (!content) return;

    const now = Date.now();
    sendTimesRef.current = sendTimesRef.current.filter((time) => now - time < 10_000);
    if (sendTimesRef.current.length >= 6) {
      toast.error('Slow down for a moment before sending again.');
      return;
    }
    sendTimesRef.current.push(now);

    const message: UiMessage = {
      id: uuid(),
      user_id: currentUser.id,
      display_name: currentUser.displayName,
      avatar_url: currentUser.avatarUrl || null,
      content,
      created_at: new Date().toISOString(),
      archived: false,
      delivery: 'sending',
    };

    setMessages((current) => mergeMessages(current, [message]));
    setInputText('');
    sendTyping(false);
    insertMessage(message);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const sendInvite = (code: string, game: GameId) => {
    const now = Date.now();
    sendTimesRef.current = sendTimesRef.current.filter((time) => now - time < 10_000);
    if (sendTimesRef.current.length >= 6) {
      toast.error('Slow down for a moment before sending again.');
      return;
    }
    sendTimesRef.current.push(now);
    const message: UiMessage = {
      id: uuid(),
      user_id: currentUser.id,
      display_name: currentUser.displayName,
      avatar_url: currentUser.avatarUrl || null,
      content: inviteToken(code, game, currentUser.displayName),
      created_at: new Date().toISOString(),
      archived: false,
      delivery: 'sending',
    };
    setMessages((current) => mergeMessages(current, [message]));
    insertMessage(message);
  };

  const openInvite = (code: string) => {
    setJoinCode(code);
    setGamesOpen(true);
  };

  const closeGames = () => {
    setGamesOpen(false);
    setJoinCode(null);
  };

  const retryMessage = (message: UiMessage) => {
    if (message.delivery !== 'failed') return;
    setMessages((current) => current.map((item) =>
      item.id === message.id ? { ...item, delivery: 'sending' } : item
    ));
    insertMessage({ ...message, delivery: 'sending' });
    inputRef.current?.focus({ preventScroll: true });
  };

  const handleListScroll = () => {
    const list = listRef.current;
    if (!list) return;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    atBottomRef.current = nearBottom;
    if (nearBottom) setNewMessageCount(0);
  };

  const jumpToLatest = () => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
    setNewMessageCount(0);
  };

  const typingLabel = useMemo(() => {
    const names = [...new Set(typingUsers.values())];
    if (!names.length) return '';
    if (names.length === 1) return `${names[0]} is typing…`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
    return `${names.length} people are typing…`;
  }, [typingUsers]);

  return (
    <main className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-transparent">
      <header className="z-20 flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-[#23232A] bg-[#15151A]/80 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl sm:min-h-[76px] sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size="sm" />
          <div className="hidden min-w-0 items-center gap-2 rounded-full bg-[#1F1F26] py-1 pl-1 pr-3 md:flex">
            <Avatar
              src={currentUser.avatarUrl}
              name={currentUser.displayName}
              size="md"
              status={connected ? 'online' : undefined}
            />
            <span className="max-w-[10rem] truncate text-sm font-semibold">{currentUser.displayName}</span>
          </div>
        </div>

        <div className="ml-2 flex shrink-0 items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            onClick={() => { setJoinCode(null); setGamesOpen(true); }}
            className="flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] px-3 text-xs font-bold text-white shadow-lg shadow-indigo-950/40 transition hover:brightness-110"
            aria-label="Open games"
          >
            <Gamepad2 size={16} />
            <span className="hidden sm:inline">Games</span>
          </button>
          <button
            type="button"
            onClick={() => connected && setOnlineOpen(true)}
            className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
              connected
                ? 'bg-[#22d3ee]/10 text-[#67e8f9] hover:bg-[#22d3ee]/15'
                : 'bg-amber-500/10 text-amber-300'
            }`}
            aria-label={connected ? `View ${presenceUsers.length} online users` : 'Reconnecting'}
          >
            {connected ? <span className="nt-dot" /> : <WifiOff size={13} />}
            <span>{connected ? Math.max(1, presenceUsers.length) : ''}</span>
            <span className="hidden sm:inline">{connected ? 'online' : 'Reconnecting…'}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="rounded-full p-2 text-[#A0A0AD] transition hover:bg-[#23232A] hover:text-white sm:p-2.5"
            aria-label="Exit and choose a new name"
            title="Exit and choose a new name"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <div
        ref={listRef}
        onScroll={handleListScroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col">
          <div className="pb-5 text-center text-[10px] font-medium uppercase tracking-[0.2em] text-[#555]">
            Messages disappear after 24 hours
          </div>

          {!historyLoading && messages.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#232323] text-[#67e8f9]">
                <Send size={21} />
              </div>
              <p className="text-sm font-medium text-[#bbb]">No messages yet, say hi</p>
              <p className="mt-1 text-xs text-[#555]">Everyone online will see it instantly.</p>
            </div>
          )}

          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const isMe = message.user_id === currentUser.id;
            const invite = parseInvite(message.content);
            const showDate = !previous || !sameDay(previous.created_at, message.created_at);
            const grouped = Boolean(
              previous &&
              previous.user_id === message.user_id &&
              !showDate &&
              new Date(message.created_at).getTime() - new Date(previous.created_at).getTime() < 5 * 60 * 1000,
            );

            return (
              <React.Fragment key={message.id}>
                {showDate && (
                  <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-[#555]">
                    <span className="h-px flex-1 bg-[#262626]" />
                    {dateLabel(message.created_at)}
                    <span className="h-px flex-1 bg-[#262626]" />
                  </div>
                )}
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.18 }}
                  className={`flex w-full ${isMe ? 'justify-end' : 'justify-start'} ${
                    grouped ? 'mt-1' : 'mt-3'
                  }`}
                >
                  {!isMe && (
                    <div className="mr-2 w-7 shrink-0 sm:mr-3 sm:w-8">
                      {!grouped && (
                        <Avatar
                          size="sm"
                          src={message.avatar_url || ''}
                          name={message.display_name}
                        />
                      )}
                    </div>
                  )}
                  <div className={`flex max-w-[84%] flex-col sm:max-w-[70%] lg:max-w-[60%] ${
                    isMe ? 'items-end' : 'items-start'
                  }`}>
                    {!isMe && !grouped && (
                      <span className="mb-1 ml-1 text-[11px] font-semibold text-[#8991a0]">
                        {message.display_name}
                      </span>
                    )}
                    {invite && message.delivery !== 'failed' ? (
                      <InviteCard invite={invite} isMe={isMe} createdAt={message.created_at} onJoin={openInvite} />
                    ) : (
                    <button
                      type="button"
                      onClick={() => retryMessage(message)}
                      disabled={message.delivery !== 'failed'}
                      className={`break-words px-3.5 py-2.5 text-left text-[15px] leading-relaxed shadow-sm sm:px-4 ${
                        isMe
                          ? message.delivery === 'failed'
                            ? 'rounded-[20px] rounded-tr-sm border border-red-500/50 bg-red-500/10 text-red-100'
                            : 'rounded-[20px] rounded-tr-sm bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-white'
                          : 'rounded-[20px] rounded-tl-sm border border-white/[0.06] bg-[#1F1F26] text-[#ECECF2]'
                      }`}
                    >
                      {message.content}
                    </button>
                    )}
                    <div className={`mt-1 flex items-center gap-1 px-1 text-[10px] ${
                      message.delivery === 'failed' ? 'text-red-400' : 'text-[#666]'
                    }`}>
                      <span>{new Date(message.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}</span>
                      {isMe && message.delivery === 'sending' && <Clock3 size={11} />}
                      {isMe && message.delivery === 'sent' && <Check size={12} className="text-[#67e8f9]" />}
                      {isMe && message.delivery === 'failed' && (
                        <span className="flex items-center gap-1"><RefreshCw size={10} /> Failed · tap to retry</span>
                      )}
                    </div>
                  </div>
                </motion.div>
              </React.Fragment>
            );
          })}
          <div ref={endRef} />
        </div>
      </div>

      <AnimatePresence>
        {newMessageCount > 0 && (
          <motion.button
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            type="button"
            onClick={jumpToLatest}
            className="absolute bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#4f46e5] px-3.5 py-2 text-xs font-semibold text-white shadow-xl"
          >
            <ChevronDown size={14} />
            {newMessageCount} new {newMessageCount === 1 ? 'message' : 'messages'}
          </motion.button>
        )}
      </AnimatePresence>

      <footer className="shrink-0 border-t border-[#23232A] bg-[#15151A]/80 backdrop-blur-xl px-3 pb-[calc(max(0.75rem,env(safe-area-inset-bottom))+var(--nt-bottom-reserve,0px))] pt-2 sm:px-6 sm:pt-3">
        <div className="mx-auto h-5 max-w-5xl pl-3 text-[11px] text-[#76809a]">
          {typingLabel}
        </div>
        <div className="mx-auto flex w-full max-w-5xl items-end gap-2 rounded-[24px] border border-[#2C2C35] bg-[#111114]/90 p-1.5 pl-4 shadow-[0_-8px_24px_rgba(0,0,0,0.16)] focus-within:border-[#22d3ee]/60">
          <textarea
            ref={inputRef}
            value={inputText}
            rows={1}
            maxLength={1000}
            enterKeyHint="send"
            aria-label="Message"
            placeholder="Message everyone…"
            onChange={(event) => handleInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                handleSend();
              }
            }}
            className="max-h-24 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2.5 text-base leading-5 text-white outline-none placeholder:text-[#555]"
          />
          <button
            type="button"
            disabled={!inputText.trim()}
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={(event) => event.preventDefault()}
            onTouchStart={(event) => event.preventDefault()}
            onTouchEnd={(event) => {
              event.preventDefault();
              handleSend();
            }}
            onClick={handleSend}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#4f46e5] to-[#7c3aed] text-white shadow-lg shadow-blue-950/30 transition enabled:hover:brightness-110 disabled:bg-[#2A2A2A] disabled:text-[#555] disabled:shadow-none"
          >
            <Send size={18} className={inputText.trim() ? 'ml-0.5' : ''} />
          </button>
        </div>
        <div className="mx-auto mt-1 flex max-w-5xl justify-start pl-3 text-[10px] text-[#6b6b78]">
          {inputText.length}/1000
        </div>
      </footer>

      {gamesOpen && (
        <GameHub
          key={joinCode ?? 'menu'}
          currentUser={currentUser}
          onClose={closeGames}
          initialRoom={joinCode}
          onInvite={sendInvite}
        />
      )}

      <AnimatePresence>
        {confirmExit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !exiting) setConfirmExit(false);
            }}
          >
            <div role="alertdialog" aria-modal="true" aria-labelledby="exit-title" className="w-full max-w-sm rounded-3xl border border-[#2C2C35] bg-[#17171C] p-6 shadow-2xl">
              <h2 id="exit-title" className="text-lg font-extrabold">Exit and change name?</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A0A0AD]">
                You will leave the room and your name “{currentUser.displayName}” will be released, so anyone can use it.
                You can choose a new name right after.
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  disabled={exiting}
                  onClick={() => setConfirmExit(false)}
                  className="h-11 flex-1 rounded-xl border border-[#2C2C35] text-sm font-semibold text-[#C9C9D3] hover:bg-[#1F1F26]"
                >
                  Stay
                </button>
                <button
                  type="button"
                  disabled={exiting}
                  onClick={async () => {
                    setExiting(true);
                    await onLogout();
                  }}
                  className="h-11 flex-1 rounded-xl bg-gradient-to-br from-[#ec4899] to-[#f97316] text-sm font-bold text-white disabled:opacity-60"
                >
                  {exiting ? 'Exiting…' : 'Exit'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {onlineOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOnlineOpen(false);
            }}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="online-title"
              className="max-h-[72dvh] w-full max-w-sm overflow-hidden rounded-t-3xl border border-[#2C2C35] bg-[#17171C] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-[#292929] px-5 py-4">
                <div>
                  <h2 id="online-title" className="flex items-center gap-2 font-semibold">
                    <Users size={17} className="text-[#67e8f9]" />
                    Online now
                  </h2>
                  <p className="mt-0.5 text-xs text-[#666]">{presenceUsers.length} connected</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOnlineOpen(false)}
                  className="rounded-full p-2 text-[#777] hover:bg-[#292929] hover:text-white"
                  aria-label="Close online users"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="max-h-[55dvh] overflow-y-auto p-3">
                {presenceUsers.map((user) => (
                  <div key={user.sessionId} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-[#222]">
                    <Avatar src={user.avatarUrl} name={user.displayName} size="md" status="online" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {user.displayName}
                        {user.sessionId === sessionIdRef.current && (
                          <span className="ml-1.5 text-xs font-normal text-[#67e8f9]">(you)</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#666]">Online</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
