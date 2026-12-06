import React, { useEffect, useState } from 'react';
import { toast, Toaster } from 'sonner';
import { ChatArea } from './components/nex-talk/ChatArea';
import { LoginScreen } from './components/nex-talk/LoginScreen';
import { chatStore, type NexTalkUser } from './utils/supabase';
import { uuid } from './utils/uuid';

const STORAGE_KEY = 'nex-talk-user';

const loadUser = (): NexTalkUser | null => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!stored?.id) return null;

    // Migrate profiles saved by earlier NexTalk versions.
    return {
      id: stored.id,
      displayName: stored.displayName || stored.name || '',
      avatarUrl: stored.avatarUrl || stored.avatar || '',
    };
  } catch {
    return null;
  }
};

const saveUser = (user: NexTalkUser) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<NexTalkUser | null>(loadUser);
  const [isJoining, setIsJoining] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    const updateViewportHeight = () => {
      const height = viewport?.height || window.innerHeight;
      document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
    };

    updateViewportHeight();
    viewport?.addEventListener('resize', updateViewportHeight);
    viewport?.addEventListener('scroll', updateViewportHeight);
    window.addEventListener('resize', updateViewportHeight);

    return () => {
      viewport?.removeEventListener('resize', updateViewportHeight);
      viewport?.removeEventListener('scroll', updateViewportHeight);
      window.removeEventListener('resize', updateViewportHeight);
    };
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    saveUser(currentUser);
    chatStore.ensureBackend()
      .then(() => chatStore.saveProfile(currentUser))
      .catch(() => undefined);
  }, [currentUser]);

  const handleJoin = async (displayName: string, avatar: Blob | null) => {
    setIsJoining(true);
    const id = uuid();
    let avatarUrl = '';
    let backendAvailable = true;

    try {
      await chatStore.ensureBackend();
    } catch {
      backendAvailable = false;
      toast.error('Could not reach NexTalk. Reconnecting in the background.');
    }

    if (avatar && backendAvailable) {
      try {
        avatarUrl = await chatStore.uploadAvatar(id, avatar);
      } catch {
        toast.error('Avatar upload failed. You can still chat with your initial.');
      }
    }

    const user = { id, displayName, avatarUrl };
    setCurrentUser(user);
    saveUser(user);

    if (backendAvailable) {
      await chatStore.saveProfile(user).catch(() => undefined);
    }
    setIsJoining(false);
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setCurrentUser(null);
  };

  return (
    <div className="h-[var(--app-height,100dvh)] w-full overflow-hidden bg-[#121212] font-sans text-white">
      <Toaster position="top-center" theme="dark" richColors />
      {currentUser ? (
        <ChatArea currentUser={currentUser} onLogout={handleLogout} />
      ) : (
        <LoginScreen onJoin={handleJoin} isJoining={isJoining} />
      )}
    </div>
  );
}
