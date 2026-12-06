import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import postgres from "npm:postgres@3.4.5";
import * as kv from "./kv_store.tsx";

const CHAT_LIFETIME_MS = 24 * 60 * 60 * 1000;

// Create the core API application
const api = new Hono();

// Idempotent bootstrap for the direct Supabase Realtime client.
api.get("/setup", async (c) => {
  const databaseUrl = Deno.env.get("SUPABASE_DB_URL");
  if (!databaseUrl) return c.json({ error: "Database URL is unavailable" }, 500);

  const sql = postgres(databaseUrl, { prepare: false, max: 1 });
  try {
    await sql.unsafe(`
      create extension if not exists pgcrypto;

      create table if not exists public.profiles (
        id uuid primary key,
        display_name text not null check (char_length(display_name) between 2 and 24),
        avatar_url text,
        last_seen timestamptz not null default now()
      );

      create table if not exists public.messages (
        id uuid primary key,
        user_id uuid not null,
        display_name text not null check (char_length(display_name) between 2 and 24),
        avatar_url text,
        content text not null check (char_length(content) between 1 and 1000),
        created_at timestamptz not null default now(),
        archived boolean not null default false
      );

      create index if not exists messages_active_created_at_idx
        on public.messages (created_at desc) where archived = false;

      alter table public.profiles enable row level security;
      alter table public.messages enable row level security;

      drop policy if exists "profiles are publicly readable" on public.profiles;
      create policy "profiles are publicly readable" on public.profiles
        for select to anon, authenticated using (true);
      drop policy if exists "anonymous users can create profiles" on public.profiles;
      create policy "anonymous users can create profiles" on public.profiles
        for insert to anon, authenticated with check (true);
      drop policy if exists "anonymous users can refresh profiles" on public.profiles;
      create policy "anonymous users can refresh profiles" on public.profiles
        for update to anon, authenticated using (true) with check (true);

      drop policy if exists "messages are publicly readable" on public.messages;
      create policy "messages are publicly readable" on public.messages
        for select to anon, authenticated using (true);
      drop policy if exists "anonymous users can send messages" on public.messages;
      create policy "anonymous users can send messages" on public.messages
        for insert to anon, authenticated with check (archived = false);
      drop policy if exists "anonymous clients can archive expired messages" on public.messages;
      create policy "anonymous clients can archive expired messages" on public.messages
        for update to anon, authenticated
        using (created_at < now() - interval '24 hours')
        with check (archived = true);

      insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
      on conflict (id) do update set
        public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

      drop policy if exists "avatar images are publicly readable" on storage.objects;
      create policy "avatar images are publicly readable" on storage.objects
        for select to public using (bucket_id = 'avatars');
      drop policy if exists "anonymous users can upload avatars" on storage.objects;
      create policy "anonymous users can upload avatars" on storage.objects
        for insert to anon, authenticated with check (bucket_id = 'avatars');
      drop policy if exists "anonymous users can replace avatars" on storage.objects;
      create policy "anonymous users can replace avatars" on storage.objects
        for update to anon, authenticated
        using (bucket_id = 'avatars') with check (bucket_id = 'avatars');

      do $$
      begin
        create unique index if not exists profiles_display_name_lower_key
          on public.profiles (lower(display_name));
      exception when unique_violation then null;
      end $$;

      do $$
      begin
        alter publication supabase_realtime add table public.messages;
      exception when duplicate_object then null;
      end $$;
    `);
    return c.json({ success: true });
  } catch (error) {
    console.error("NexTalk setup failed", error);
    return c.json({ error: error instanceof Error ? error.message : "Setup failed" }, 500);
  } finally {
    await sql.end();
  }
});

// Health check
api.get("/health", (c) => {
  return c.json({ status: "ok" });
});

// --- MESSAGES ---
api.get("/messages/:chatId", async (c) => {
  const chatId = c.req.param("chatId");
  const messages = await kv.getByPrefix(`msg:${chatId}:`);
  const cutoff = Date.now() - CHAT_LIFETIME_MS;
  const activeMessages = messages.filter(
    (message: any) => new Date(message.timestamp).getTime() > cutoff,
  );
  activeMessages.sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  return c.json(activeMessages);
});

api.post("/messages/:chatId", async (c) => {
  const chatId = c.req.param("chatId");
  const body = await c.req.json();
  const { text, senderId, senderName, senderAvatar, type, fileUrl } = body;

  if (!senderId || !senderName || typeof text !== "string" || !text.trim()) {
    return c.json({ error: "Invalid message" }, 400);
  }
  
  const timestamp = new Date().toISOString();
  const id = typeof body.id === "string" && body.id ? body.id : crypto.randomUUID();
  const key = `msg:${chatId}:${id}`;
  
  const message = {
    id,
    chatId,
    senderId,
    senderName,
    senderAvatar,
    text: text.trim().slice(0, 2000),
    type: type || 'text', // 'text', 'image', 'file'
    fileUrl: fileUrl || null,
    timestamp,
    status: 'sent'
  };
  
  await kv.set(key, message);
  return c.json(message);
});

// --- SIGNALING (For WebRTC) ---
api.post("/signal/:toUserId", async (c) => {
  const toUserId = c.req.param("toUserId");
  const body = await c.req.json();
  
  const id = crypto.randomUUID();
  await kv.set(`signal:${toUserId}:${id}`, { ...body, id, timestamp: Date.now() });
  return c.json({ success: true });
});

api.get("/signal/:userId", async (c) => {
  const userId = c.req.param("userId");
  const signals = await kv.getByPrefix(`signal:${userId}:`);
  
  try {
     await Promise.all(signals.map(sig => kv.del(`signal:${userId}:${sig.id}`).catch(e => console.error("Del err", e))));
  } catch (e) {
      // Ignore
  }
  
  return c.json({ signals });
});

// --- USERS ---
api.post("/users/:userId", async (c) => {
  const userId = c.req.param("userId");
  const body = await c.req.json();
  const key = `user:${userId}`;
  
  const existing = await kv.get(key) || {};
  const updated = { ...existing, ...body, id: userId, lastSeen: new Date().toISOString() };
  
  await kv.set(key, updated);
  return c.json(updated);
});

api.get("/users/:userId", async (c) => {
  const userId = c.req.param("userId");
  const user = await kv.get(`user:${userId}`);
  return c.json(user || {});
});

api.get("/users", async (c) => {
  const users = await kv.getByPrefix("user:");
  return c.json(users);
});

// --- CHATS ---
api.post("/chats", async (c) => {
  const body = await c.req.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";

  if (!name) {
    return c.json({ error: "A chat name is required" }, 400);
  }

  const id = body.id || crypto.randomUUID();
  const createdAt = new Date();
  const chat = {
    ...body,
    id,
    name,
    createdAt: createdAt.toISOString(),
    expiresAt: new Date(createdAt.getTime() + CHAT_LIFETIME_MS).toISOString(),
  };
  await kv.set(`chat:${id}`, chat);
  return c.json(chat);
});

api.get("/chats", async (c) => {
  const chats = await kv.getByPrefix("chat:");
  const now = Date.now();
  const activeChats = [];
  const expiredChatIds = [];

  for (const chat of chats) {
    const createdAt = new Date(chat.createdAt || 0).getTime();
    const expiresAt = new Date(
      chat.expiresAt || createdAt + CHAT_LIFETIME_MS,
    ).getTime();

    if (!Number.isFinite(expiresAt) || expiresAt <= now) {
      expiredChatIds.push(chat.id);
      continue;
    }

    activeChats.push({
      ...chat,
      expiresAt: new Date(expiresAt).toISOString(),
    });
  }

  await Promise.all(
    expiredChatIds.map((id) =>
      kv.del(`chat:${id}`).catch((error) =>
        console.error("Failed to remove expired chat", id, error)
      )
    ),
  );

  activeChats.sort(
    (a: any, b: any) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return c.json(activeChats);
});


// Create the main application that handles routing and middleware
const app = new Hono();

// Global Middleware
app.use(
  "*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization", "x-client-info", "apikey"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 86400,
  }),
);

app.use('*', logger(console.log));

// Mount the API at both potential paths to ensure it works regardless of environment path stripping
app.route("/", api);
app.route("/make-server-881cd6e8", api);
app.route("/functions/v1/make-server-881cd6e8", api);

// Default route for debugging or mismatched paths
app.all("*", (c) => {
    return c.json({ error: "Not Found", path: c.req.path }, 404);
});

Deno.serve(app.fetch);
