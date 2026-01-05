import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Avatar } from './ui/Avatar';
import { Badge } from './ui/Badge';
import { Search, Settings, Plus } from 'lucide-react';
import { Input } from './ui/Input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '../ui/dialog';
import { Button } from './ui/Button';
import { Label } from '../ui/label';
import { Switch } from '../ui/switch';

interface User {
  id: string;
  name: string;
  avatar: string;
  status: 'online' | 'offline';
}

export interface Chat {
  id: string;
  name: string;
  avatar: string;
  lastMessage?: string;
  timestamp?: string;
  unreadCount?: number;
  isGroup?: boolean;
  status?: 'online' | 'offline';
  members?: number;
}

interface SidebarProps {
  currentUser: User;
  chats: Chat[];
  onlineUsers: any[];
  activeChatId?: string;
  onSelectChat: (chatId: string) => void;
  onCreateChat: (name: string, isGroup: boolean) => void;
  onToggleOnlineSidebar: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  chats,
  onlineUsers,
  activeChatId,
  onSelectChat,
  onCreateChat,
  onToggleOnlineSidebar,
  onOpenProfile,
  onOpenSettings
}) => {
  const [newChatName, setNewChatName] = useState("");
  const [isGroup, setIsGroup] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleCreate = () => {
    if (newChatName.trim()) {
      onCreateChat(newChatName, isGroup);
      setNewChatName("");
      setIsGroup(false);
      setIsDialogOpen(false);
    }
  };

  return (
    <div className="flex h-full w-[280px] flex-col border-r border-[#2A2A2A] bg-[#121212] flex-shrink-0">
      {/* User Profile */}
      <div className="flex items-center justify-between p-4 border-b border-[#2A2A2A]">
        <div 
          className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
          onClick={onOpenProfile}
        >
          <Avatar 
            src={currentUser.avatar} 
            size="md" 
            status={currentUser.status} 
          />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-white">{currentUser.name}</span>
            <span className="text-xs text-[#2ECC71]">Online</span>
          </div>
        </div>
        <button 
          onClick={onOpenSettings}
          className="text-[#7F8C8D] hover:text-white transition-colors"
        >
          <Settings size={18} />
        </button>
      </div>

      {/* Search & Header */}
      <div className="p-4 pb-2">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#7F8C8D]">Active Chats</h2>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <button className="text-[#7F8C8D] hover:text-white transition-colors">
                <Plus size={16} />
              </button>
            </DialogTrigger>
            <DialogContent className="bg-[#1E1E1E] border-[#2A2A2A] text-white">
              <DialogHeader>
                <DialogTitle>Create New Chat</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="name" className="text-right text-[#B0B0B0]">
                    Name
                  </Label>
                  <Input
                    id="name"
                    value={newChatName}
                    onChange={(e) => setNewChatName(e.target.value)}
                    className="col-span-3 bg-[#121212] border-[#2A2A2A] text-white"
                    placeholder="Chat Name"
                  />
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="group" className="text-right text-[#B0B0B0]">
                    Group Chat
                  </Label>
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="group"
                      checked={isGroup}
                      onCheckedChange={setIsGroup}
                    />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="primary" onClick={handleCreate}>
                  Create Chat
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <Input 
          placeholder="Search chats..." 
          leftIcon={<Search size={14} />} 
          className="h-9 bg-[#1E1E1E] border-none text-xs" 
        />
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto px-2 py-2 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
        <div className="space-y-1">
          {chats.map((chat) => (
            <motion.button
              key={chat.id}
              onClick={() => onSelectChat(chat.id)}
              whileHover={{ x: 4 }}
              className={`flex w-full items-center gap-3 rounded-xl p-3 text-left transition-all ${
                activeChatId === chat.id 
                  ? 'bg-[#1E1E1E]' 
                  : 'hover:bg-[#1E1E1E]/50'
              }`}
            >
              <div className="relative">
                <Avatar 
                  src={chat.avatar} 
                  size="md" 
                  status={chat.isGroup ? undefined : chat.status} 
                  fallback={chat.name.substring(0, 2).toUpperCase()}
                />
              </div>
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className={`text-sm font-medium truncate ${
                    activeChatId === chat.id ? 'text-white' : 'text-[#E0E0E0]'
                  }`}>
                    {chat.name}
                  </span>
                  <span className="text-[10px] text-[#7F8C8D] ml-2 shrink-0">{chat.timestamp || 'Just now'}</span>
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="truncate text-xs text-[#7F8C8D] max-w-[140px]">
                    {chat.lastMessage || 'No messages yet'}
                  </span>
                  {chat.unreadCount && chat.unreadCount > 0 ? (
                    <Badge count={chat.unreadCount} />
                  ) : null}
                </div>
              </div>
            </motion.button>
          ))}
          {chats.length === 0 && (
             <div className="text-center text-[#7F8C8D] text-xs py-4">
                No chats found. Create one!
             </div>
          )}
        </div>
      </div>

      {/* Online Participants Footer */}
      <div className="border-t border-[#2A2A2A] bg-[#181818] p-4">
        <div 
          className="flex items-center justify-between cursor-pointer group"
          onClick={onToggleOnlineSidebar}
        >
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-[#2ECC71] animate-pulse" />
            <span className="text-xs font-medium text-[#B0B0B0] group-hover:text-white transition-colors">
              Online • {onlineUsers.length}
            </span>
          </div>
          <span className="text-[10px] text-[#4B6CB7] group-hover:underline">View all</span>
        </div>
        
        <div className="mt-3 flex -space-x-2 overflow-x-auto pb-1 scrollbar-none">
          {onlineUsers.slice(0, 5).map((user, i) => (
            <div 
              key={user.id || i} 
              className="relative inline-block h-7 w-7 rounded-full ring-2 ring-[#121212] transition-transform hover:-translate-y-1 hover:z-10"
            >
              <img src={user.avatar} alt={user.name} className="h-full w-full rounded-full object-cover" />
            </div>
          ))}
          {onlineUsers.length > 5 && (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2A2A2A] text-[10px] text-[#B0B0B0] ring-2 ring-[#121212]">
              +{onlineUsers.length - 5}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
