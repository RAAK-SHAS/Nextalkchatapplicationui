import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Avatar } from './ui/Avatar';
import { Badge } from './ui/Badge';
import { Search, Settings, Plus } from 'lucide-react';
import { Input } from './ui/Input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '../ui/dialog';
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
  onCreateChat: (name: string, isGroup: boolean) => Promise<boolean>;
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
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = async () => {
    const name = newChatName.trim();
    if (name && !isCreating) {
      setIsCreating(true);
      const created = await onCreateChat(name, isGroup);
      setIsCreating(false);

      if (!created) return;

      setNewChatName("");
      setIsGroup(false);
      setIsDialogOpen(false);
    }
  };

  return (
    <div className="flex h-full w-[280px] flex-col border-r border-[#2A2A2A] bg-[#121212] flex-shrink-0">
      {/* User Profile */}
      <div className="flex items-center justify-between p-5 border-b border-[#2A2A2A]">
        <div 
          className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
          onClick={onOpenProfile}
        >
          <Avatar 
            src={currentUser.avatar} 
            name={currentUser.name}
            size="md" 
            status={currentUser.status} 
          />
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-white">{currentUser.name}</span>
            <span className="text-[10px] text-[#2ECC71] font-medium tracking-wide">ONLINE</span>
          </div>
        </div>
        <button 
          onClick={onOpenSettings}
          className="text-[#7F8C8D] hover:text-white transition-colors p-2 hover:bg-[#1E1E1E] rounded-full"
        >
          <Settings size={18} />
        </button>
      </div>

      {/* Search & Header */}
      <div className="p-5 pb-2">
        <div className="flex items-center justify-between mb-4 border-b border-[#2A2A2A] pb-2">
          <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#555]">Active Chats</h2>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <button className="text-[#7F8C8D] hover:text-[#4F6EF7] transition-colors p-1">
                <Plus size={16} />
              </button>
            </DialogTrigger>
            <DialogContent className="bg-[#1E1E1E] border-[#2A2A2A] text-white">
              <DialogHeader>
                <DialogTitle>Create New Chat</DialogTitle>
                <DialogDescription className="text-[#7F8C8D]">
                  Start a direct or group conversation. Chats remain active for 24 hours.
                </DialogDescription>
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
                    className="col-span-3 bg-[#121212] border-[#2A2A2A] text-white focus:border-[#4F6EF7]"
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
                <Button 
                    className="bg-gradient-to-r from-[#4F6EF7] to-[#6A8DFF] hover:opacity-90 border-none"
                    onClick={handleCreate}
                    disabled={!newChatName.trim() || isCreating}
                >
                  {isCreating ? 'Creating…' : 'Create Chat'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <Input 
          placeholder="Search chats..." 
          leftIcon={<Search size={14} className="text-[#555]" />} 
          className="h-9 bg-[#1A1A1A] border-none text-xs rounded-lg text-white placeholder-[#555] focus:ring-1 focus:ring-[#4F6EF7]/30" 
        />
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto px-3 py-2 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
        <div className="space-y-1">
          {chats.map((chat) => {
            const isActive = activeChatId === chat.id;
            return (
                <motion.button
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                whileHover={{ x: 2 }}
                className={`group relative flex w-full items-center gap-3 rounded-xl p-3 py-4 text-left transition-all duration-200 ${
                    isActive 
                    ? 'bg-[rgba(79,110,247,0.12)]' 
                    : 'hover:bg-[#1E1E1E]'
                }`}
                >
                {/* Active Indicator Bar */}
                {isActive && (
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 h-8 w-[3px] bg-[#4F6EF7] rounded-r-full" />
                )}

                <div className="relative">
                    <Avatar 
                    src={chat.avatar} 
                    name={chat.name}
                    size="md" 
                    status={chat.isGroup ? undefined : chat.status} 
                    fallback={chat.name.substring(0, 2).toUpperCase()}
                    className={isActive ? "ring-2 ring-[#4F6EF7]/20" : ""}
                    />
                </div>
                <div className="flex flex-1 flex-col overflow-hidden">
                    <div className="flex items-center justify-between">
                    <span className={`text-sm font-medium truncate ${
                        isActive ? 'text-white' : 'text-[#E0E0E0] group-hover:text-white'
                    }`}>
                        {chat.name}
                    </span>
                    <span className={`text-[10px] ml-2 shrink-0 ${isActive ? 'text-[#4F6EF7]' : 'text-[#555]'}`}>
                        {chat.timestamp || 'Just now'}
                    </span>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                    <span className={`truncate text-xs max-w-[140px] ${isActive ? 'text-[#B0B0B0]' : 'text-[#7F8C8D]'}`}>
                        {chat.lastMessage || 'No messages yet'}
                    </span>
                    {chat.unreadCount && chat.unreadCount > 0 ? (
                        <Badge count={chat.unreadCount} className="bg-[#4F6EF7]" />
                    ) : null}
                    </div>
                </div>
                </motion.button>
            )
          })}
          {chats.length === 0 && (
             <div className="text-center text-[#555] text-xs py-8">
                No active chats
             </div>
          )}
        </div>
      </div>

      {/* Online Participants Footer */}
      <div className="border-t border-[#2A2A2A] bg-[#141414] p-4">
        <div 
          className="flex items-center justify-between cursor-pointer group"
          onClick={onToggleOnlineSidebar}
        >
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-[#2ECC71] shadow-[0_0_8px_#2ECC71]" />
            <span className="text-xs font-semibold text-[#B0B0B0] group-hover:text-white transition-colors tracking-wide">
              ONLINE • {onlineUsers.length}
            </span>
          </div>
          <span className="text-[10px] text-[#4F6EF7] font-medium group-hover:text-[#6A8DFF] transition-colors">View all</span>
        </div>
        
        <div className="mt-4 flex -space-x-3 overflow-x-auto pb-1 scrollbar-none pl-1">
          {onlineUsers.slice(0, 5).map((user, i) => (
            <div 
              key={user.id || i} 
              className="relative inline-block h-8 w-8 rounded-full ring-2 ring-[#141414] transition-all hover:-translate-y-1 hover:z-20 hover:scale-110 cursor-pointer"
              title={user.name}
            >
              <Avatar src={user.avatar} name={user.name} size="md" />
            </div>
          ))}
          {onlineUsers.length > 5 && (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2A2A2A] text-[10px] font-medium text-[#B0B0B0] ring-2 ring-[#141414]">
              +{onlineUsers.length - 5}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
