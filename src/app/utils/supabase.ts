import { createClient } from '@supabase/supabase-js';
import { projectId, publicAnonKey } from '../../../utils/supabase/info';

export const supabase = createClient(
  `https://${projectId}.supabase.co`,
  publicAnonKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  },
);

const FUNCTION_URL = `https://${projectId}.supabase.co/functions/v1/make-server-881cd6e8`;
let backendReady: Promise<void> | null = null;

export interface NexTalkUser {
  id: string;
  displayName: string;
  avatarUrl: string;
}

export interface DatabaseMessage {
  id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  content: string;
  created_at: string;
  archived: boolean;
}

export const cutoffIso = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

// A name that nobody has used for this long is considered abandoned (cleared
// browser data, lost phone) and can be claimed by someone else.
const NAME_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

export type NameClaim = { ok: true } | { ok: false; message: string };
const NAME_TAKEN: NameClaim = { ok: false, message: 'That name is already taken. Try another one.' };

/** Turn a backend failure into a message that says what to fix. */
export const explainBackendError = (error: unknown): string => {
  const e = error as { message?: string; code?: string } | null;
  const msg = e?.message || String(error);
  const code = e?.code ? ` (${e.code})` : '';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg)) {
    return 'Cannot connect to the Supabase project. It may be paused (free projects pause when idle), deleted, or blocked by the network. Check the Supabase dashboard.';
  }
  if (e?.code === '42501' || /permission denied|row-level security/i.test(msg)) {
    return `The database refused access${code}. Re-run the SQL files in supabase/migrations to restore the policies.`;
  }
  if (/backend setup failed/i.test(msg)) {
    return `The database tables are missing and the setup function did not run (${msg}). Run the SQL files in supabase/migrations in the Supabase SQL editor.`;
  }
  if (e?.code === 'PGRST301' || /jwt|invalid api key|apikey/i.test(msg)) {
    return `Supabase rejected the API key${code}. The key in utils/supabase/info.tsx may be outdated.`;
  }
  return `${msg}${code}`;
};

export const isNameTakenError = (error: unknown) =>
  (error as { code?: string } | null)?.code === '23505';

export const chatStore = {
  ensureBackend() {
    if (backendReady) return backendReady;

    backendReady = (async () => {
      const { error } = await supabase.from('messages').select('id').limit(1);
      if (!error) return;
      if (error.code !== 'PGRST205' && error.code !== '42P01') throw error;

      const response = await fetch(`${FUNCTION_URL}/setup`, {
        headers: {
          Authorization: `Bearer ${publicAnonKey}`,
        },
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || `Backend setup failed, HTTP ${response.status}`);
      }

      // PostgREST refreshes its schema cache asynchronously after DDL.
      await new Promise((resolve) => window.setTimeout(resolve, 750));
    })().catch((error) => {
      backendReady = null;
      throw error;
    });

    return backendReady;
  },

  async saveProfile(user: NexTalkUser) {
    await this.ensureBackend();
    const { error } = await supabase.from('profiles').upsert({
      id: user.id,
      display_name: user.displayName,
      avatar_url: user.avatarUrl || null,
      last_seen: new Date().toISOString(),
    });
    if (error) throw error;
  },

  async loadMessages() {
    await this.ensureBackend();
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('archived', false)
      .gt('created_at', cutoffIso())
      .order('created_at', { ascending: true })
      .limit(500);
    if (error) throw error;
    return (data || []) as DatabaseMessage[];
  },

  async sendMessage(message: {
    id: string;
    userId: string;
    displayName: string;
    avatarUrl: string;
    content: string;
  }) {
    await this.ensureBackend();
    const { data, error } = await supabase
      .from('messages')
      .insert({
        id: message.id,
        user_id: message.userId,
        display_name: message.displayName,
        avatar_url: message.avatarUrl || null,
        content: message.content,
        archived: false,
      })
      .select()
      .single();
    if (error) throw error;
    return data as DatabaseMessage;
  },

  /** Reserve a unique (case-insensitive) display name for this profile id. */
  async claimName(id: string, name: string): Promise<NameClaim> {
    await this.ensureBackend();
    const { data, error } = await supabase
      .from('profiles')
      .select('id,last_seen')
      .ilike('display_name', escapeLike(name))
      .limit(10);
    if (error) throw error;

    const others = (data || []).filter((row) => row.id !== id);
    const live = others.filter(
      (row) => Date.now() - new Date(row.last_seen).getTime() < NAME_TTL_MS,
    );
    if (live.length) return NAME_TAKEN;

    // Free names held by abandoned profiles before taking them over.
    await Promise.all(others.map((row) => this.releaseName(row.id).catch(() => undefined)));

    const { error: saveError } = await supabase.from('profiles').upsert({
      id,
      display_name: name,
      avatar_url: null,
      last_seen: new Date().toISOString(),
    });
    if (saveError) {
      if (isNameTakenError(saveError)) return NAME_TAKEN;
      throw saveError;
    }
    return { ok: true };
  },

  /** Give the name back (used when someone taps exit) so others can use it. */
  async releaseName(id: string) {
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: `~${id.replace(/-/g, '').slice(0, 12)}`, avatar_url: null })
      .eq('id', id);
    if (error) throw error;
  },

  async archiveExpired() {
    await this.ensureBackend();
    const { error } = await supabase
      .from('messages')
      .update({ archived: true })
      .eq('archived', false)
      .lt('created_at', cutoffIso());
    if (error) throw error;
  },

  async uploadAvatar(userId: string, avatar: Blob) {
    await this.ensureBackend();
    const path = `${userId}/avatar.webp`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, avatar, {
        contentType: 'image/webp',
        upsert: true,
        cacheControl: '3600',
      });
    if (error) throw error;

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    return `${data.publicUrl}?v=${Date.now()}`;
  },
};
