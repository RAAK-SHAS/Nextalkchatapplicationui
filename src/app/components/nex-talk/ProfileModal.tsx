import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, User, Check } from 'lucide-react';
import { Input } from './ui/Input';
import { Button } from './ui/Button';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: {
    name: string;
    avatar: string;
    bio?: string;
  };
  onSave: (data: any) => void;
}

const AVATARS = [
  "https://images.unsplash.com/photo-1672685667592-0392f458f46f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1588560979004-a4de3190506e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1560250097-0b93528c311a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80",
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80"
];

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, currentUser, onSave }) => {
  const [name, setName] = useState(currentUser.name);
  const [avatar, setAvatar] = useState(currentUser.avatar);
  const [bio, setBio] = useState(currentUser.bio || "Available");
  const [theme, setTheme] = useState("Dark");

  const handleSave = () => {
    onSave({ name, avatar, bio, theme });
    onClose();
  };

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
            className="relative w-full max-w-[400px] rounded-2xl bg-[#1E1E1E] shadow-2xl border border-[#2A2A2A] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#2A2A2A] p-4">
              <h2 className="text-lg font-semibold text-white">Edit Profile</h2>
              <button onClick={onClose} className="text-[#B0B0B0] hover:text-white">
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto custom-scrollbar">
              
              {/* Avatar Selection */}
              <div className="space-y-3">
                <label className="block text-sm font-medium text-[#B0B0B0]">Avatar</label>
                <div className="grid grid-cols-4 gap-3">
                  {AVATARS.map((url) => (
                    <button
                      key={url}
                      onClick={() => setAvatar(url)}
                      className={`relative aspect-square rounded-full overflow-hidden transition-all ${
                        avatar === url 
                          ? 'ring-2 ring-[#4B6CB7] ring-offset-2 ring-offset-[#1E1E1E] scale-105' 
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="Avatar" className="h-full w-full object-cover" />
                      {avatar === url && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                          <Check size={16} className="text-white" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fields */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-[#B0B0B0]">Username</label>
                  <Input 
                    value={name} 
                    onChange={(e) => setName(e.target.value)} 
                    leftIcon={<User size={16} />}
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-[#B0B0B0]">Bio</label>
                  <textarea 
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-[#2A2A2A] bg-[#121212] p-3 text-sm text-white placeholder-[#7F8C8D] focus:border-[#4B6CB7] focus:outline-none focus:ring-1 focus:ring-[#4B6CB7] resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-[#B0B0B0]">Theme</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['Dark', 'Deep Blue', 'Midnight'].map((t) => (
                      <button
                        key={t}
                        onClick={() => setTheme(t)}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                          theme === t
                            ? 'border-[#4B6CB7] bg-[#4B6CB7]/10 text-[#4B6CB7]'
                            : 'border-[#2A2A2A] bg-[#121212] text-[#7F8C8D] hover:bg-[#2A2A2A]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="border-t border-[#2A2A2A] bg-[#121212] p-4 flex justify-end gap-3">
              <Button variant="icon" onClick={onClose} className="text-sm">Cancel</Button>
              <Button onClick={handleSave}>Save Changes</Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
