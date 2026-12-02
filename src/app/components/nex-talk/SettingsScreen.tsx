import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Shield, Moon, Volume2, Globe, LogOut, ChevronRight, Monitor, Laptop } from 'lucide-react';
import { Switch } from '../ui/switch';
import { Button } from './ui/Button';

interface SettingSectionProps {
  title: string;
  children: React.ReactNode;
}

const SettingSection: React.FC<SettingSectionProps> = ({ title, children }) => (
  <div className="mb-8">
    <h3 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#7F8C8D]">{title}</h3>
    <div className="space-y-1 rounded-xl bg-[#1E1E1E] overflow-hidden border border-[#2A2A2A]">
      {children}
    </div>
  </div>
);

interface SettingItemProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  isDestructive?: boolean;
}

const SettingItem: React.FC<SettingItemProps> = ({ icon, title, description, action, isDestructive }) => (
  <div className="flex items-center justify-between p-4 hover:bg-[#252525] transition-colors border-b border-[#2A2A2A] last:border-0">
    <div className="flex items-center gap-4">
      <div className={`rounded-full p-2 ${isDestructive ? 'bg-red-500/10 text-red-500' : 'bg-[#2A2A2A] text-[#B0B0B0]'}`}>
        {icon}
      </div>
      <div>
        <h4 className={`text-sm font-medium ${isDestructive ? 'text-red-500' : 'text-white'}`}>{title}</h4>
        {description && <p className="text-xs text-[#7F8C8D]">{description}</p>}
      </div>
    </div>
    {action || <ChevronRight size={16} className="text-[#7F8C8D]" />}
  </div>
);

interface SettingsScreenProps {
    onLogout?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onLogout }) => {
    const [notifications, setNotifications] = useState(true);
    const [sound, setSound] = useState(true);
    const [theme, setTheme] = useState('dark');

  return (
    <div className="flex h-full flex-1 flex-col bg-[#181818]">
      {/* Header */}
      <div className="flex h-[72px] items-center border-b border-[#2A2A2A] bg-[#1E1E1E] px-8">
        <h1 className="text-xl font-bold text-white">Settings</h1>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-8 scrollbar-thin scrollbar-thumb-[#2A2A2A]">
        <div className="mx-auto max-w-2xl">
          
          <SettingSection title="Appearance">
            <SettingItem 
              icon={<Moon size={18} />} 
              title="Theme" 
              description="Customize your interface theme"
              action={
                  <div className="flex items-center gap-2 bg-[#121212] p-1 rounded-lg border border-[#2A2A2A]">
                      <button 
                        onClick={() => setTheme('dark')}
                        className={`p-1.5 rounded ${theme === 'dark' ? 'bg-[#2A2A2A] text-white' : 'text-[#7F8C8D]'}`}
                      >
                          <Moon size={14} />
                      </button>
                      <button 
                         onClick={() => setTheme('light')}
                         className={`p-1.5 rounded ${theme === 'light' ? 'bg-[#2A2A2A] text-white' : 'text-[#7F8C8D]'}`}
                      >
                          <Monitor size={14} />
                      </button>
                  </div>
              }
            />
            <SettingItem 
              icon={<Globe size={18} />} 
              title="Language" 
              description="English (United States)"
            />
          </SettingSection>

          <SettingSection title="Notifications">
            <SettingItem 
              icon={<Bell size={18} />} 
              title="Push Notifications" 
              description="Receive notifications for messages"
              action={<Switch checked={notifications} onCheckedChange={setNotifications} />}
            />
            <SettingItem 
              icon={<Volume2 size={18} />} 
              title="Sound Effects" 
              description="Play sound for incoming messages"
              action={<Switch checked={sound} onCheckedChange={setSound} />}
            />
          </SettingSection>

          <SettingSection title="Privacy & Security">
            <SettingItem 
              icon={<Shield size={18} />} 
              title="Two-Factor Authentication" 
              description="Add an extra layer of security"
            />
            <SettingItem 
              icon={<Laptop size={18} />} 
              title="Active Sessions" 
              description="Manage your logged-in devices"
            />
          </SettingSection>

          <div className="mt-8">
            <Button 
                variant="outline" 
                className="w-full justify-center border-red-500/20 text-red-500 hover:bg-red-500/10 hover:text-red-400 h-12"
                onClick={onLogout}
            >
              <LogOut size={18} className="mr-2" />
              Log Out
            </Button>
            <p className="mt-4 text-center text-xs text-[#555]">
                NexTalk v1.2.0 • Build 2024.05.15
            </p>
          </div>

        </div>
      </div>
    </div>
  );
};
