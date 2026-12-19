import React, { useEffect, useState } from 'react';
import { toast, Toaster } from 'sonner';
import { ChatArea } from './components/nex-talk/ChatArea';
import { LoginScreen } from './components/nex-talk/LoginScreen';
import { chatStore, explainBackendError, isNameTakenError, type NexTalkUser } from './utils/supabase';
import { ParticleBackground } from './components/nex-talk/ParticleBackground';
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
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {
    // Storage can be blocked (private mode); the session still works until reload.
  }
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<NexTalkUser | null>(loadUser);
  const [isJoining, setIsJoining] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    // The visual viewport is what the person actually sees. When they pinch-zoom or the
    // keyboard opens it shrinks and moves, so the app is sized and positioned to match it.
    // That keeps the header on top and the message box on the bottom edge at any zoom.
    let frame = 0;
    const apply = () => {
      frame = 0;
      const root = document.documentElement.style;
      root.setProperty('--app-w', `${viewport?.width ?? window.innerWidth}px`);
      root.setProperty('--app-h', `${viewport?.height ?? window.innerHeight}px`);
      root.setProperty('--app-x', `${viewport?.offsetLeft ?? 0}px`);
      root.setProperty('--app-y', `${viewport?.offsetTop ?? 0}px`);
    };
    const updateViewportHeight = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };

    apply();
    viewport?.addEventListener('resize', updateViewportHeight);
    viewport?.addEventListener('scroll', updateViewportHeight);
    window.addEventListener('resize', updateViewportHeight);

    return () => {
      if (frame) cancelAnimationFrame(frame);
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
      .catch((error) => {
        // Someone else now owns this name (e.g. it was released and re-claimed).
        if (isNameTakenError(error)) {
          localStorage.removeItem(STORAGE_KEY);
          setCurrentUser(null);
          toast.error('Your name was taken by someone else. Please pick a new one.');
        }
      });
  }, [currentUser]);

  // Returns an error message to show on the login screen, or nothing on success.
  const handleJoin = async (displayName: string, avatar: Blob | null): Promise<string | void> => {
    setIsJoining(true);
    try {
      const id = uuid();
      try {
        await chatStore.ensureBackend();
      } catch (error) {
        console.error('[NexTalk] backend check failed', error);
        return `Could not reach NexTalk, so your name cannot be checked. ${explainBackendError(error)}`;
      }

      try {
        const claim = await chatStore.claimName(id, displayName);
        if (!claim.ok) return claim.message;
      } catch (error) {
        console.error('[NexTalk] name claim failed', error);
        return `Could not reserve that name. ${explainBackendError(error)}`;
      }

      let avatarUrl = '';
      if (avatar) {
        try {
          avatarUrl = await chatStore.uploadAvatar(id, avatar);
        } catch {
          toast.error('Avatar upload failed. You can still chat with your initial.');
        }
      }

      const user = { id, displayName, avatarUrl };
      setCurrentUser(user);
      saveUser(user);
      await chatStore.saveProfile(user).catch(() => undefined);
    } finally {
      setIsJoining(false);
    }
  };

  // Explicit exit: give the name back so this person (or anyone) can pick a new one.
  const handleLogout = async () => {
    const user = currentUser;
    localStorage.removeItem(STORAGE_KEY);
    if (user) {
      await Promise.race([
        chatStore.releaseName(user.id).catch(() => undefined),
        new Promise((resolve) => window.setTimeout(resolve, 2000)),
      ]);
    }
    setCurrentUser(null);
  };

  return (
    <div
      className="nt-root overflow-hidden bg-[#111114] text-white"
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        width: 'var(--app-w, 100%)',
        height: 'var(--app-h, 100dvh)',
        transform: 'translate(var(--app-x, 0px), var(--app-y, 0px))',
      }}
    >
      <ParticleBackground intensity={currentUser ? 0.55 : 1} />
      <Toaster position="top-center" theme="dark" richColors />
      <div className="relative z-10 h-full w-full">
        {currentUser ? (
          <ChatArea currentUser={currentUser} onLogout={handleLogout} />
        ) : (
          <LoginScreen onJoin={handleJoin} isJoining={isJoining} />
        )}
      </div>
    </div>
  );
}
