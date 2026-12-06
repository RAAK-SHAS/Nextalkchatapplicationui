import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Camera, LoaderCircle, User, X } from 'lucide-react';
import { Avatar } from './ui/Avatar';
import { Logo } from './Logo';

interface LoginScreenProps {
  onJoin: (displayName: string, avatar: Blob | null) => Promise<string | void>;
  isJoining: boolean;
}

const cropAvatar = (file: File): Promise<Blob> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      const size = Math.min(image.naturalWidth, image.naturalHeight);
      const sourceX = (image.naturalWidth - size) / 2;
      const sourceY = (image.naturalHeight - size) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Canvas is unavailable'));
        return;
      }

      context.drawImage(image, sourceX, sourceY, size, size, 0, 0, 256, 256);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(objectUrl);
          blob ? resolve(blob) : reject(new Error('Image conversion failed'));
        },
        'image/webp',
        0.82,
      );
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image could not be read'));
    };
    image.src = objectUrl;
  });

export const LoginScreen: React.FC<LoginScreenProps> = ({ onJoin, isJoining }) => {
  const [displayName, setDisplayName] = useState('');
  const [avatar, setAvatar] = useState<Blob | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  const handleAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setError('Choose an image smaller than 10 MB.');
      return;
    }

    try {
      const cropped = await cropAvatar(file);
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatar(cropped);
      setAvatarPreview(URL.createObjectURL(cropped));
      setError('');
    } catch {
      setError('That image could not be processed.');
    }
  };

  const validateName = () => {
    const trimmed = displayName.trim().replace(/\s+/g, ' ');
    const length = [...trimmed].length;
    if (length < 2 || length > 24) {
      setError('Name must be between 2 and 24 characters.');
      return null;
    }
    if (trimmed.startsWith('~')) {
      setError('Names cannot start with “~”.');
      return null;
    }
    return trimmed;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = validateName();
    if (name && !isJoining) {
      const problem = await onJoin(name, avatar);
      if (problem) setError(problem);
    }
  };

  const removeAvatar = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatar(null);
    setAvatarPreview('');
  };

  return (
    <main className="relative flex h-full items-center justify-center overflow-y-auto px-4 py-3 lg:justify-between lg:px-0">
      <section className="hidden flex-1 flex-col justify-between gap-12 p-16 lg:flex xl:p-20">
        <Logo size="lg" tagline />
        <div className="max-w-xl">
          <h1 className="text-[clamp(2.5rem,5vw,4rem)] font-extrabold leading-[1.04] tracking-[-0.035em]">
            One room.<br /><span className="nt-talk">Everyone anonymous.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-[#A0A0AD]">
            Pick a name, drop in, and talk with whoever is online right now. No accounts, no trail.
          </p>
        </div>
        <ul className="flex flex-wrap gap-3 text-sm font-medium text-[#C9C9D3]">
          {['Messages vanish in 24h', 'Unique names', 'Mini games', 'Profile stays on your device'].map((t) => (
            <li key={t} className="rounded-full border border-[#2C2C35] px-4 py-2">{t}</li>
          ))}
        </ul>
      </section>
      <motion.form
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35 }}
        onSubmit={handleSubmit}
        className="relative z-10 my-auto w-full max-w-sm rounded-[28px] border border-[#2C2C35] bg-[#17171C]/90 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-7 lg:mx-[6vw]"
      >
        <div className="mb-4 flex justify-center lg:hidden"><Logo size="sm" /></div>
        <div className="mb-4 text-center sm:mb-6">
          <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl lg:hidden">Welcome to NexTalk</h2>
          <h2 className="hidden text-2xl font-extrabold tracking-tight lg:block">Join the room</h2>
          <p className="mt-1 text-xs text-[#A0A0AD] sm:text-sm lg:hidden">One room. Everyone anonymous.</p>
        </div>

        <div className="mb-4 flex flex-col items-center sm:mb-6">
          <div className="relative">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label={avatar ? 'Change avatar' : 'Upload avatar'}
              className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6A8DFF]"
            >
              <Avatar
                src={avatarPreview}
                name={displayName || 'N'}
                size="xl"
                className="h-[76px] w-[76px] rounded-full ring-4 ring-[#242424] sm:h-24 sm:w-24 [&>div:first-child]:h-full [&>div:first-child]:w-full"
              />
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Camera size={22} />
              </span>
            </button>
            {avatar && (
              <button
                type="button"
                onClick={removeAvatar}
                aria-label="Remove avatar"
                className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full border border-[#444] bg-[#252525] text-[#bbb] shadow-lg hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mt-2 text-xs font-medium text-[#67e8f9] hover:text-[#a5f3fc]"
          >
            {avatar ? 'Change photo' : 'Add photo (optional)'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatar}
          />
        </div>

        <label htmlFor="display-name" className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#888]">
          Display name
        </label>
        <div className="flex h-12 items-center gap-3 rounded-xl border border-[#2C2C35] bg-[#111114] px-3 transition-colors focus-within:border-[#22d3ee]">
          <User size={17} className="shrink-0 text-[#67e8f9]" />
          <input
            id="display-name"
            value={displayName}
            onChange={(event) => {
              setDisplayName(event.target.value);
              if (error) setError('');
            }}
            autoComplete="nickname"
            autoCapitalize="words"
            maxLength={48}
            placeholder="Your name"
            className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-[#555]"
          />
        </div>
        <div className="mt-1.5 flex min-h-5 items-start justify-between gap-3 text-[11px]">
          <span className="text-red-400">{error}</span>
          <span className="ml-auto shrink-0 text-[#555]">{[...displayName.trim()].length}/24</span>
        </div>

        <button
          type="submit"
          disabled={isJoining || [...displayName.trim()].length < 2 || [...displayName.trim()].length > 24}
          className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-sm font-bold text-white shadow-lg shadow-indigo-950/40 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isJoining && <LoaderCircle size={17} className="animate-spin" />}
          {isJoining ? 'Joining…' : 'Join chat'}
        </button>

        <p className="mt-3 text-center text-[10px] leading-relaxed text-[#555]">
          Your name is unique and saved on this device. Tap exit in the chat to pick a new one.
        </p>
      </motion.form>
    </main>
  );
};
