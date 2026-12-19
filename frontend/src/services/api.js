import axios from 'axios';

// Empty in development (Vite proxy). In production set VITE_API_URL to the backend's public URL.
const API_ROOT = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const api = axios.create({ baseURL: `${API_ROOT}/api` });

// Attach the JWT to every request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the token expired, clear it and send the user to the login page.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const isLoginCall = err.config?.url?.includes('/auth/login') || err.config?.url?.includes('/auth/register');
    if (err.response?.status === 401 && localStorage.getItem('token') && !isLoginCall) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// Turns any axios error into a friendly message.
export const errMsg = (err, fallback = 'Something went wrong. Please try again.') =>
  err.response?.data?.message || (err.request ? 'Cannot reach the server. Is the backend running?' : fallback);

export default api;
