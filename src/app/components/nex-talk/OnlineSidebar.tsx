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
          animate={{ width: 300, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="flex flex-col border-l border-[#2A2A2A] bg-[#121212] overflow-hidden whitespace-nowrap"
        >
          <div className="flex items-center justify-between p-4 border-b border-[#2A2A2A]">
            <div>
              <h2 className="text-sm font-medium text-white">Online Now</h2>
              <span className="text-xs text-[#2ECC71] flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2ECC71]" />
                {users.length} active
              </span>
            </div>
            <button 
              onClick={onClose}
              className="rounded-lg p-1 text-[#7F8C8D] hover:bg-[#1E1E1E] hover:text-white transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
            {users.map((user) => (
              <motion.div
                key={user.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="group flex items-center justify-between rounded-xl p-2 hover:bg-[#1E1E1E] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Avatar src={user.avatar} size="md" fallback={user.name.substring(0, 2).toUpperCase()} />
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#2ECC71] ring-2 ring-[#121212]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-[#E0E0E0]">{user.name}</span>
                    <span className="text-[10px] text-[#7F8C8D]">{user.role || 'Member'}</span>
                  </div>
                </div>
                
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  onClick={() => onMessageUser(user.id)}
                  className="opacity-0 group-hover:opacity-100 text-[#4B6CB7] p-1.5 rounded-full hover:bg-[#4B6CB7]/10 transition-all"
                  title="Send message"
                >
                  <MessageSquare size={16} />
                </motion.button>
              </motion.div>
            ))}
            {users.length === 0 && (
                <div className="p-4 text-center text-xs text-[#7F8C8D]">
                    No other users online.
                </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
