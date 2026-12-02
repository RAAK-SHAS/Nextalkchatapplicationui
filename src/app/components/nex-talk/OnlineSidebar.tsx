import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar } from './ui/Avatar';
import { X, MessageSquare } from 'lucide-react';

interface OnlineUser {
  id: string;
  name: string;
  avatar: string;
  role?: string;
  lastSeen?: string;
}

interface OnlineSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onMessageUser: (userId: string) => void;
  users: OnlineUser[];
}

export const OnlineSidebar: React.FC<OnlineSidebarProps> = ({ isOpen, onClose, onMessageUser, users }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 280, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="flex flex-col border-l border-[#2A2A2A] bg-[#121212] overflow-hidden whitespace-nowrap shadow-[-10px_0_30px_rgba(0,0,0,0.5)] z-20"
        >
          <div className="flex items-center justify-between p-5 border-b border-[#2A2A2A]">
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight">Online Now</h2>
              <span className="text-xs text-[#2ECC71] flex items-center gap-1.5 mt-1 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2ECC71] animate-pulse shadow-[0_0_8px_#2ECC71]" />
                {users.length} active users
              </span>
            </div>
            <button 
              onClick={onClose}
              className="rounded-full p-1.5 text-[#555] hover:bg-[#1E1E1E] hover:text-white transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
            {users.map((user) => (
              <motion.div
                key={user.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="group flex items-center justify-between rounded-xl p-3 hover:bg-[#1A1A1A] transition-all duration-200 border border-transparent hover:border-[#2A2A2A]"
              >
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Avatar src={user.avatar} name={user.name} size="md" fallback={user.name.substring(0, 2).toUpperCase()} className="ring-2 ring-transparent group-hover:ring-[#4F6EF7]/20 transition-all" />
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#2ECC71] ring-2 ring-[#121212]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-[#E0E0E0] group-hover:text-white transition-colors">{user.name}</span>
                    <span className="text-[10px] text-[#555] uppercase tracking-wider">{user.role || 'Guest'}</span>
                  </div>
                </div>
                
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  onClick={() => onMessageUser(user.id)}
                  className="opacity-0 group-hover:opacity-100 text-[#4F6EF7] p-2 rounded-full hover:bg-[#4F6EF7]/10 transition-all"
                  title="Send message"
                >
                  <MessageSquare size={16} />
                </motion.button>
              </motion.div>
            ))}
            {users.length === 0 && (
                <div className="flex flex-col items-center justify-center h-40 text-[#555]">
                    <div className="w-12 h-12 rounded-full bg-[#1A1A1A] flex items-center justify-center mb-3">
                        <div className="w-2 h-2 bg-[#333] rounded-full" />
                    </div>
                    <p className="text-xs">No one else is online</p>
                </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
