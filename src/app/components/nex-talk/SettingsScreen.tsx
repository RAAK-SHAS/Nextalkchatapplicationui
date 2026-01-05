import React from 'react';
import { motion } from 'motion/react';
import { 
  Bell, Lock, Cloud, Shield, Globe, Moon, ChevronRight, Check
} from 'lucide-react';

interface SettingsScreenProps {
  // Props if needed
}

export const SettingsScreen: React.FC<SettingsScreenProps> = () => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-1 flex-col bg-[#121212] overflow-y-auto"
    >
      <div className="border-b border-[#2A2A2A] bg-[#1E1E1E] px-8 py-6">
        <h1 className="text-2xl font-semibold text-white">Settings</h1>
        <p className="mt-1 text-sm text-[#B0B0B0]">Manage your preferences and security</p>
      </div>

      <div className="mx-auto w-full max-w-3xl space-y-8 p-8">
        
        {/* Notifications */}
        <section>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#7F8C8D]">Notifications</h2>
          <div className="overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1E1E1E]">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#2A2A2A] p-2 text-white">
                  <Bell size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">Push Notifications</h3>
                  <p className="text-xs text-[#B0B0B0]">Receive messages when you're not active</p>
                </div>
              </div>
              <label className="relative inline-flex cursor-pointer items-center">
                <input type="checkbox" className="peer sr-only" defaultChecked />
                <div className="peer h-6 w-11 rounded-full bg-[#2A2A2A] after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-all after:content-[''] peer-checked:bg-[#4B6CB7] peer-checked:after:translate-x-full peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[#4B6CB7] dark:border-gray-600"></div>
              </label>
            </div>
          </div>
        </section>

        {/* Security */}
        <section>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#7F8C8D]">Security</h2>
          <div className="overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1E1E1E] divide-y divide-[#2A2A2A]">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#2A2A2A] p-2 text-[#2ECC71]">
                  <Lock size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">End-to-end Encryption</h3>
                  <p className="text-xs text-[#B0B0B0]">Your messages are secured and private</p>
                </div>
              </div>
              <span className="text-xs text-[#2ECC71] font-medium px-2 py-1 bg-[#2ECC71]/10 rounded">Active</span>
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#2A2A2A] p-2 text-white">
                  <Cloud size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">Cloud Backup</h3>
                  <p className="text-xs text-[#B0B0B0]">Messages auto-saved to cloud</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-[#7F8C8D]" />
            </div>

             <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#2A2A2A] p-2 text-white">
                  <Shield size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">Blocked Users</h3>
                  <p className="text-xs text-[#B0B0B0]">Manage who can contact you</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-[#7F8C8D]" />
            </div>
          </div>
        </section>

        {/* Preferences */}
        <section>
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-[#7F8C8D]">Preferences</h2>
          <div className="overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1E1E1E] divide-y divide-[#2A2A2A]">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-[#2A2A2A] p-2 text-white">
                  <Globe size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">Language</h3>
                  <p className="text-xs text-[#B0B0B0]">English (US)</p>
                </div>
              </div>
              <ChevronRight size={16} className="text-[#7F8C8D]" />
            </div>

            <div className="p-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="rounded-lg bg-[#2A2A2A] p-2 text-white">
                  <Moon size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-medium text-white">Theme</h3>
                </div>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pl-12">
                <div className="relative cursor-pointer rounded-lg border border-[#4B6CB7] bg-[#121212] p-3 shadow-md">
                   <div className="flex items-center justify-between mb-2">
                     <span className="text-sm font-medium text-white">Dark</span>
                     <div className="h-4 w-4 rounded-full bg-[#4B6CB7] flex items-center justify-center">
                       <Check size={10} className="text-white" />
                     </div>
                   </div>
                   <div className="h-2 w-full rounded bg-[#1E1E1E] mb-1"></div>
                   <div className="h-2 w-2/3 rounded bg-[#2A2A2A]"></div>
                </div>

                <div className="cursor-pointer rounded-lg border border-[#2A2A2A] bg-[#0F172A] p-3 opacity-60 hover:opacity-100 transition-opacity">
                   <div className="flex items-center justify-between mb-2">
                     <span className="text-sm font-medium text-white">Deep Blue</span>
                     <div className="h-4 w-4 rounded-full border border-[#7F8C8D]"></div>
                   </div>
                   <div className="h-2 w-full rounded bg-[#1E293B] mb-1"></div>
                   <div className="h-2 w-2/3 rounded bg-[#334155]"></div>
                </div>

                <div className="cursor-pointer rounded-lg border border-[#2A2A2A] bg-[#18181B] p-3 opacity-60 hover:opacity-100 transition-opacity">
                   <div className="flex items-center justify-between mb-2">
                     <span className="text-sm font-medium text-white">Midnight</span>
                     <div className="h-4 w-4 rounded-full border border-[#7F8C8D]"></div>
                   </div>
                   <div className="h-2 w-full rounded bg-[#27272A] mb-1"></div>
                   <div className="h-2 w-2/3 rounded bg-[#3F3F46]"></div>
                </div>
              </div>
            </div>
          </div>
        </section>

      </div>
    </motion.div>
  );
};
