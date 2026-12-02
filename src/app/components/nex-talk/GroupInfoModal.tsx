import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Settings, User } from 'lucide-react';
import { Avatar } from './ui/Avatar';

interface GroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  chat: {
    name: string;
    avatar: string;
    description?: string;
    members?: number;
  };
}

const MEMBERS = [
  { name: 'Alex Chen', role: 'Admin', avatar: 'https://images.unsplash.com/photo-1672685667592-0392f458f46f?w=100&q=80' },
  { name: 'Sarah Miller', role: 'Member', avatar: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=100&q=80' },
  { name: 'James Wilson', role: 'Member', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&q=80' },
  { name: 'Emma Watson', role: 'Member', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&q=80' },
  { name: 'David Kim', role: 'Member', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&q=80' },
];

export const GroupInfoModal: React.FC<GroupInfoModalProps> = ({ isOpen, onClose, chat }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className="relative w-full max-w-[480px] rounded-2xl bg-[#1E1E1E] shadow-2xl border border-[#2A2A2A] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 absolute top-0 w-full z-10">
              <div />
              <button onClick={onClose} className="rounded-full bg-black/20 p-1 text-white hover:bg-black/40 backdrop-blur-md">
                <X size={20} />
              </button>
            </div>

            {/* Cover / Info */}
            <div className="flex flex-col items-center pt-12 pb-6 px-6 bg-[#252525]">
               <Avatar src={chat.avatar} name={chat.name} size="xl" className="h-20 w-20 text-3xl mb-4 ring-4 ring-[#1E1E1E]" />
               <h2 className="text-xl font-bold text-white">{chat.name}</h2>
               <span className="text-sm text-[#B0B0B0] mt-1">{chat.members || 5} members</span>
               <p className="text-center text-sm text-[#7F8C8D] mt-3 max-w-xs">
                 {chat.description || "Official group chat for the design team to discuss projects and share updates."}
               </p>
            </div>

            {/* Actions */}
            <div className="p-4 border-b border-[#2A2A2A] flex justify-center gap-4">
               {/* Could add action buttons here if needed */}
            </div>

            {/* Members List */}
            <div className="p-4">
              <div className="flex items-center justify-between mb-3 px-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#7F8C8D]">Members</h3>
                <Settings size={16} className="text-[#7F8C8D] cursor-pointer hover:text-white" />
              </div>
              <div className="space-y-1 max-h-[240px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
                {MEMBERS.map((member, i) => (
                  <div key={i} className="flex items-center justify-between p-2 rounded-lg hover:bg-[#252525] transition-colors group">
                    <div className="flex items-center gap-3">
                      <Avatar src={member.avatar} name={member.name} size="md" />
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-[#E0E0E0]">{member.name}</span>
                        <span className="text-xs text-[#7F8C8D]">{member.role}</span>
                      </div>
                    </div>
                    {member.role === 'Admin' && (
                      <span className="text-[10px] bg-[#4B6CB7]/20 text-[#4B6CB7] px-2 py-0.5 rounded border border-[#4B6CB7]/30">
                        Admin
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
