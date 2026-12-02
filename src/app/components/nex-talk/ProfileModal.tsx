import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Camera, User, Mail, Shield, Bell } from 'lucide-react';
import { Avatar } from './ui/Avatar';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Label } from '../ui/label';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: {
    name: string;
    avatar: string;
    bio?: string;
    email?: string;
  };
  onSave: (data: any) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, onClose, currentUser, onSave }) => {
  const [name, setName] = useState(currentUser.name);
  const [bio, setBio] = useState(currentUser.bio || '');
  const [email, setEmail] = useState(currentUser.email || '');
  const [avatar, setAvatar] = useState(currentUser.avatar);

  const handleSave = () => {
    onSave({ name, bio, email, avatar });
    onClose();
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 1024 * 1024) { // 1MB limit for demo
          alert("File too large. Please choose an image under 1MB.");
          return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatar(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            className="w-full max-w-md overflow-hidden rounded-2xl bg-[#1E1E1E] shadow-2xl border border-[#2A2A2A]"
          >
            <div className="relative h-32 bg-gradient-to-r from-[#4B6CB7] to-[#182848]">
              <button 
                onClick={onClose}
                className="absolute right-4 top-4 rounded-full bg-black/20 p-2 text-white hover:bg-black/40 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="px-6 pb-6">
              <div className="relative -mt-16 mb-6 flex justify-center">
                <div className="relative group cursor-pointer">
                  <Avatar 
                    src={avatar} 
                    size="xl" 
                    className="h-32 w-32 border-4 border-[#1E1E1E] shadow-xl" 
                  />
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
                    <label htmlFor="avatar-upload" className="cursor-pointer">
                        <Camera className="text-white" size={32} />
                    </label>
                    <input 
                        id="avatar-upload" 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={handleAvatarChange}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-[#B0B0B0]">Display Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 text-[#7F8C8D]" size={16} />
                    <Input 
                      id="name" 
                      value={name} 
                      onChange={(e) => setName(e.target.value)}
                      className="pl-10 bg-[#121212] border-[#2A2A2A] text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bio" className="text-[#B0B0B0]">Bio / Status</Label>
                   <Input 
                      id="bio" 
                      value={bio} 
                      onChange={(e) => setBio(e.target.value)}
                      className="bg-[#121212] border-[#2A2A2A] text-white"
                      placeholder="What's on your mind?"
                    />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-[#B0B0B0]">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 text-[#7F8C8D]" size={16} />
                    <Input 
                      id="email" 
                      type="email"
                      value={email} 
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-10 bg-[#121212] border-[#2A2A2A] text-white"
                      placeholder="your@email.com"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-8 flex gap-3">
                <Button 
                  variant="outline" 
                  className="flex-1 border-[#2A2A2A] text-[#B0B0B0] hover:bg-[#2A2A2A] hover:text-white"
                  onClick={onClose}
                >
                  Cancel
                </Button>
                <Button 
                  variant="primary" 
                  className="flex-1"
                  onClick={handleSave}
                >
                  Save Changes
                </Button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
