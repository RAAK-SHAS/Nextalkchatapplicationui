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
        throw new Error(result.error || 'Backend setup failed');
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
