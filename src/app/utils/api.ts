import { projectId, publicAnonKey } from '../../../utils/supabase/info';

const BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-881cd6e8`;

const headers = {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${publicAnonKey}`
};

export const api = {
  async getMessages(chatId: string) {
    const res = await fetch(`${BASE_URL}/messages/${chatId}`, { headers });
    return res.json();
  },

  async sendMessage(chatId: string, message: any) {
    const res = await fetch(`${BASE_URL}/messages/${chatId}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(message)
    });
    return res.json();
  },

  async updateUser(userId: string, data: any) {
    const res = await fetch(`${BASE_URL}/users/${userId}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async getUsers() {
    const res = await fetch(`${BASE_URL}/users`, { headers });
    return res.json();
  },

  async getChats() {
    const res = await fetch(`${BASE_URL}/chats`, { headers });
    return res.json();
  },

  async createChat(data: any) {
    const res = await fetch(`${BASE_URL}/chats`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data)
    });
    return res.json();
  }
};
