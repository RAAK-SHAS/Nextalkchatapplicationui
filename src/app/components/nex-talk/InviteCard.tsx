import React from 'react';
import { Gamepad2 } from 'lucide-react';
import { GAMES, type GameInvite } from '../../utils/games';

const INVITE_LIFETIME_MS = 60 * 60 * 1000;

interface InviteCardProps {
  invite: GameInvite;
  isMe: boolean;
  createdAt: string;
  onJoin: (code: string) => void;
}

/** Shown in place of a text bubble when a message is a game invite. */
export const InviteCard: React.FC<InviteCardProps> = ({ invite, isMe, createdAt, onJoin }) => {
  const meta = GAMES.find((g) => g.id === invite.game);
  const expired = Date.now() - new Date(createdAt).getTime() > INVITE_LIFETIME_MS;
  return (
    <div className="flex w-64 max-w-full items-center gap-3 rounded-[20px] border border-[#22d3ee]/30 bg-[#1F1F26] p-3 shadow-sm sm:w-72">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-white">
        <Gamepad2 size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold">{meta?.name ?? 'Game'}</div>
        <div className="truncate text-xs text-[#A0A0AD]">{isMe ? 'You invited everyone' : `${invite.host} invited you`}</div>
      </div>
      {expired ? (
        <span className="text-[11px] font-semibold text-[#8E8E9C]">Expired</span>
      ) : (
        <button
          type="button"
          onClick={() => onJoin(invite.code)}
          className="h-9 shrink-0 rounded-lg border border-[#3A3A45] px-3 text-xs font-bold text-[#67e8f9] transition hover:bg-[#262630]"
        >
          {isMe ? 'Open' : 'Join'}
        </button>
      )}
    </div>
  );
};
