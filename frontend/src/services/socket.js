import { io } from 'socket.io-client';

// Empty in development (Vite proxies /socket.io). In production VITE_API_URL is the backend URL.
const ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// Opens the live connection. The login token is sent in the handshake; the server rejects bad tokens.
export function connectSocket(token) {
  return io(ROOT || undefined, { auth: { token }, reconnection: true, reconnectionDelay: 2000, reconnectionDelayMax: 15000 });
}
