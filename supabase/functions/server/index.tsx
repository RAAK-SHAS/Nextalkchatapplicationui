import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";

const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Enable CORS
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

const BASE_PATH = "/make-server-881cd6e8";

// Health check
app.get(`${BASE_PATH}/health`, (c) => {
  return c.json({ status: "ok" });
});

// --- MESSAGES ---
// Get messages for a chat
app.get(`${BASE_PATH}/messages/:chatId`, async (c) => {
  const chatId = c.req.param("chatId");
  // Fetch messages with prefix msg:{chatId}:
  const messages = await kv.getByPrefix(`msg:${chatId}:`);
  // Sort by timestamp
  messages.sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  return c.json(messages);
});

// Send a message
app.post(`${BASE_PATH}/messages/:chatId`, async (c) => {
  const chatId = c.req.param("chatId");
  const body = await c.req.json();
  const { text, senderId, senderName, senderAvatar } = body;
  
  const timestamp = new Date().toISOString();
  const id = crypto.randomUUID();
  // Key format: msg:{chatId}:{timestamp}:{messageId} to allow prefix search and implicit sort
  const key = `msg:${chatId}:${timestamp}:${id}`;
  
  const message = {
    id,
    chatId,
    senderId,
    senderName,
    senderAvatar,
    text,
    timestamp,
    status: 'sent'
  };
  
  await kv.set(key, message);
  return c.json(message);
});

// --- USERS ---
// Update user profile/status
app.post(`${BASE_PATH}/users/:userId`, async (c) => {
  const userId = c.req.param("userId");
  const body = await c.req.json();
  const key = `user:${userId}`;
  
  const existing = await kv.get(key) || {};
  const updated = { ...existing, ...body, id: userId, lastSeen: new Date().toISOString() };
  
  await kv.set(key, updated);
  return c.json(updated);
});

app.get(`${BASE_PATH}/users/:userId`, async (c) => {
  const userId = c.req.param("userId");
  const user = await kv.get(`user:${userId}`);
  return c.json(user || {});
});

// Get all online users (simplified: just get all users for now)
app.get(`${BASE_PATH}/users`, async (c) => {
  const users = await kv.getByPrefix("user:");
  return c.json(users);
});

// --- CHATS ---
// Create a chat
app.post(`${BASE_PATH}/chats`, async (c) => {
  const body = await c.req.json();
  const id = crypto.randomUUID();
  const chat = { ...body, id, createdAt: new Date().toISOString() };
  await kv.set(`chat:${id}`, chat);
  return c.json(chat);
});

// Get all chats
app.get(`${BASE_PATH}/chats`, async (c) => {
  const chats = await kv.getByPrefix("chat:");
  return c.json(chats);
});

Deno.serve(app.fetch);