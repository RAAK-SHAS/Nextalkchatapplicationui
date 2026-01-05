import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Avatar } from './ui/Avatar';
import { User } from 'lucide-react';

const AVATARS = [
  "https://images.unsplash.com/photo-1672685667592-0392f458f46f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1588560979004-a4de3190506e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1560250097-0b93528c311a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80"
];

interface LoginScreenProps {
  onJoin: (username: string, avatar: string) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onJoin }) => {
  const [username, setUsername] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(AVATARS[0]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim()) {
      onJoin(username, selectedAvatar);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#121212] p-4 font-sans text-white">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl bg-[#1E1E1E] p-8 shadow-xl border border-[#2A2A2A]"
      >
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to NexTalk</h1>
          <p className="mt-2 text-[#B0B0B0]">Join the conversation</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <label className="block text-sm font-medium text-[#B0B0B0]">Choose your look</label>
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
              {AVATARS.map((avatar) => (
                <button
                  key={avatar}
                  type="button"
                  onClick={() => setSelectedAvatar(avatar)}
                  className={`relative aspect-square rounded-full transition-all ${
                    selectedAvatar === avatar 
                      ? 'ring-2 ring-[#4B6CB7] ring-offset-2 ring-offset-[#1E1E1E] scale-110' 
                      : 'opacity-70 hover:opacity-100 hover:scale-105'
                  }`}
                >
                  <img 
                    src={avatar} 
                    alt="Avatar option" 
                    className="h-full w-full rounded-full object-cover"
                  />
                  {selectedAvatar === avatar && (
                    <motion.div 
                      layoutId="avatar-check"
                      className="absolute bottom-0 right-0 h-4 w-4 rounded-full bg-[#4B6CB7] ring-2 ring-[#1E1E1E]"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="username" className="block text-sm font-medium text-[#B0B0B0]">
              Display Name
            </label>
            <Input
              id="username"
              placeholder="e.g. Alex Chen"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              leftIcon={<User size={16} />}
              required
            />
          </div>

          <Button 
            type="submit" 
            className="w-full"
            size="lg"
            disabled={!username.trim()}
          >
            Join Chat
          </Button>

          <div className="text-center text-xs text-[#7F8C8D]">
            Or <a href="#" className="text-[#4B6CB7] hover:underline">join via shared link</a>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
