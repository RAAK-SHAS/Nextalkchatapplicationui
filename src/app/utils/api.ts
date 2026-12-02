import { projectId, publicAnonKey } from '../../../utils/supabase/info';

const BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-881cd6e8`;

const headers = {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${publicAnonKey}`
};

const RETRY_DELAY_MS = 5_000;
let retryAfter = 0;

export class ApiUnavailableError extends Error {
  constructor() {
    super('Chat service is temporarily unavailable');
    this.name = 'ApiUnavailableError';
  }
}

const request = async (path: string, init?: RequestInit) => {
  if (Date.now() < retryAfter) {
    throw new ApiUnavailableError();
  }

  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...init?.headers,
      },
    });

    retryAfter = response.status >= 500 ? Date.now() + RETRY_DELAY_MS : 0;
    return response;
  } catch {
    retryAfter = Date.now() + RETRY_DELAY_MS;
    throw new ApiUnavailableError();
  }
};

const parseResponse = async (res: Response) => {
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const message = typeof data === 'object' && data?.error
      ? data.error
      : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return data;
};

export const api = {
  async getMessages(chatId: string) {
    const res = await request(`/messages/${chatId}`);
    return parseResponse(res);
  },

  async sendMessage(chatId: string, message: any) {
    const res = await request(`/messages/${chatId}`, {
      method: 'POST',
      body: JSON.stringify(message)
    });
    return parseResponse(res);
  },

  async updateUser(userId: string, data: any) {
    const res = await request(`/users/${userId}`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
    return parseResponse(res);
  },
  
  deleteUserSession(userId: string) {
      const url = `${BASE_URL}/users/${userId}`;
      const data = JSON.stringify({ status: 'offline' });

      // sendBeacon cannot include the Authorization header required by Supabase.
      return fetch(url, {
          method: 'POST',
          headers,
          body: data,
          keepalive: true
      }).catch(() => undefined);
  },

  async getUsers() {
    const res = await request('/users');
    return parseResponse(res);
  },

  async getChats() {
    const res = await request('/chats');
    return parseResponse(res);
  },

  async createChat(data: any) {
    const res = await request('/chats', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    return parseResponse(res);
  },

  async sendSignal(toUserId: string, signal: any) {
    const res = await request(`/signal/${toUserId}`, {
      method: 'POST',
      body: JSON.stringify(signal)
    });
    return parseResponse(res);
  },

  async getSignals(userId: string) {
    try {
        const res = await request(`/signal/${userId}`);
        if (!res.ok) return [];
        
        const text = await res.text();
        try {
            const data = JSON.parse(text);
            return data.signals || data; 
        } catch (e) {
            // console.warn("Signal parse error:", text);
            return [];
        }
    } catch (e) {
        // console.error("Signal fetch error", e);
        return [];
    }
  }
};
