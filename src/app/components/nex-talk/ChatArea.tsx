import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar } from './ui/Avatar';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { GroupInfoModal } from './GroupInfoModal';
import { 
  Smile, Paperclip, Send, Search, Info, Lock, 
  MoreVertical, Phone, Video, Check, CheckCheck 
} from 'lucide-react';

import { api } from '../../utils/api';

interface Message {
  id: string;
  senderId: string;
  text: string;
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
}

interface ChatAreaProps {
  activeChat?: {
    id: string;
    name: string;
    avatar: string;
    status?: 'online' | 'offline';
    isGroup?: boolean;
    members?: number;
  };
  currentUser: {
    id: string;
    name: string;
    avatar: string;
  };
  onStartCall: (video: boolean) => void;
}

const TypingIndicator = () => (
  <div className="flex space-x-1">
    <div className="w-1.5 h-1.5 bg-[#7F8C8D] rounded-full animate-bounce [animation-delay:-0.3s]"></div>
    <div className="w-1.5 h-1.5 bg-[#7F8C8D] rounded-full animate-bounce [animation-delay:-0.15s]"></div>
    <div className="w-1.5 h-1.5 bg-[#7F8C8D] rounded-full animate-bounce"></div>
  </div>
);

export const ChatArea: React.FC<ChatAreaProps> = ({ activeChat, currentUser, onStartCall }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeChat) {
      const fetchMessages = () => {
        api.getMessages(activeChat.id).then((msgs: any[]) => {
           // Transform timestamp if needed or use as is
           setMessages(msgs.map(m => ({
             ...m,
             status: m.status || 'read',
             timestamp: new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
           })));
        });
      };

      fetchMessages();
      const interval = setInterval(fetchMessages, 3000);
      return () => clearInterval(interval);
    }
  }, [activeChat?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!inputText.trim() || !activeChat) return;
    
    const text = inputText;
    setInputText("");
    
    // Optimistic update
    const tempId = Date.now().toString();
    const tempMsg: Message = {
      id: tempId,
      senderId: currentUser.id,
      text: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'sent'
    };
    
    setMessages(prev => [...prev, tempMsg]);
    
    try {
      await api.sendMessage(activeChat.id, {
        text,
        senderId: currentUser.id,
        senderName: currentUser.name,
        senderAvatar: currentUser.avatar
      });
    } catch (error) {
      console.error("Failed to send message", error);
    }
  };

  if (!activeChat) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center bg-[#181818] text-center text-[#7F8C8D]">
        <div className="mb-4 rounded-full bg-[#1E1E1E] p-6 shadow-inner">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <Send size={48} className="ml-1 text-[#4B6CB7]" />
          </motion.div>
        </div>
        <h3 className="text-xl font-medium text-white">Select a chat to start messaging</h3>
        <p className="mt-2 text-sm max-w-xs">Choose from your existing conversations or start a new one.</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-1 flex-col bg-[#181818]">
      {/* Header */}
      <div className="flex h-[72px] items-center justify-between border-b border-[#2A2A2A] bg-[#1E1E1E] px-6">
        <div 
          className={`flex items-center gap-3 ${activeChat.isGroup ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}`}
          onClick={() => activeChat.isGroup && setIsGroupInfoOpen(true)}
        >
          <Avatar 
            src={activeChat.avatar} 
            size="md" 
            status={!activeChat.isGroup ? activeChat.status : undefined} 
            fallback={activeChat.name.substring(0, 2).toUpperCase()}
          />
          <div className="flex flex-col">
            <span className="font-medium text-white">{activeChat.name}</span>
            <div className="flex items-center gap-1.5 text-xs text-[#7F8C8D]">
              {activeChat.isGroup ? (
                <span>{activeChat.members || 8} members</span>
              ) : (
                <>
                  <div className={`h-1.5 w-1.5 rounded-full ${activeChat.status === 'online' ? 'bg-[#2ECC71]' : 'bg-[#7F8C8D]'}`} />
                  <span>{activeChat.status === 'online' ? 'Active now' : 'Offline'}</span>
                </>
              )}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-4 text-[#B0B0B0]">
           <button 
             className="hover:text-white transition-colors p-2 hover:bg-[#2A2A2A] rounded-full"
             onClick={() => onStartCall(false)}
           >
             <Phone size={20} />
           </button>
           <button 
             className="hover:text-white transition-colors p-2 hover:bg-[#2A2A2A] rounded-full"
             onClick={() => onStartCall(true)}
           >
             <Video size={20} />
           </button>
          <div className="h-6 w-[1px] bg-[#2A2A2A]" />
          <button className="hover:text-white"><Search size={20} /></button>
          <button 
            className="hover:text-white"
            onClick={() => activeChat.isGroup && setIsGroupInfoOpen(true)}
          >
            <Info size={20} />
          </button>
        </div>
      </div>

      <GroupInfoModal 
        isOpen={isGroupInfoOpen} 
        onClose={() => setIsGroupInfoOpen(false)} 
        chat={activeChat} 
      />

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
        <div className="flex flex-col gap-4">
          <div className="py-4 text-center text-xs text-[#7F8C8D]">
            <span className="bg-[#1E1E1E] px-3 py-1 rounded-full border border-[#2A2A2A]">Today</span>
          </div>
          
          {messages.map((msg) => {
            const isMe = msg.senderId === currentUser.id;
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex w-full ${isMe ? 'justify-end' : 'justify-start'}`}
              >
                {!isMe && activeChat.isGroup && (
                   <div className="mr-2 self-end pb-1">
                     <Avatar size="sm" fallback="U" />
                   </div>
                )}
                <div className={`flex max-w-[60%] flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  {activeChat.isGroup && !isMe && (
                    <span className="mb-1 ml-1 text-[10px] text-[#7F8C8D]">{msg.senderId === 'other' ? 'Alex Chen' : 'User'}</span>
                  )}
                  <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm ${
                    isMe 
                      ? 'bg-[#4B6CB7]/10 text-white border border-[#4B6CB7] rounded-tr-none' 
                      : 'bg-[#1E1E1E] text-[#E0E0E0] border border-[#2A2A2A] rounded-tl-none'
                  }`}>
                    {msg.text}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-[10px] text-[#7F8C8D]">
                    <span>{msg.timestamp}</span>
                    {isMe && (
                      <span className={msg.status === 'read' ? 'text-[#4B6CB7]' : ''}>
                        {msg.status === 'read' ? <CheckCheck size={12} /> : <Check size={12} />}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
          
          {isTyping && (
             <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex w-full justify-start"
              >
                <div className="flex items-center gap-2">
                   <div className="bg-[#1E1E1E] rounded-2xl rounded-tl-none border border-[#2A2A2A] p-2">
                      <TypingIndicator />
                   </div>
                   <span className="text-xs text-[#7F8C8D]">{activeChat.name} is typing...</span>
                </div>
              </motion.div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="border-t border-[#2A2A2A] bg-[#1E1E1E] p-4">
        <div className="flex items-center gap-3">
          <button className="text-[#B0B0B0] hover:text-white transition-colors">
            <Smile size={24} />
          </button>
          <button className="text-[#B0B0B0] hover:text-white transition-colors">
            <Paperclip size={24} />
          </button>
          <div className="relative flex-1">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Type a message..."
              className="w-full rounded-xl border border-[#2A2A2A] bg-[#121212] px-4 py-3 pr-12 text-sm text-white placeholder-[#7F8C8D] focus:border-[#4B6CB7] focus:outline-none focus:ring-1 focus:ring-[#4B6CB7]"
            />
          </div>
          <Button 
            variant="primary" 
            size="icon" 
            onClick={handleSend}
            disabled={!inputText.trim()}
            className="rounded-xl h-11 w-11"
          >
            <Send size={20} className={inputText.trim() ? "ml-0.5" : ""} />
          </Button>
        </div>
      </div>
    </div>
  );
};
