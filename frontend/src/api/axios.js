import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

const SILENT_URLS = ['/auth/is-authenticated', '/auth/login', '/auth/register', '/auth/verify-otp', '/auth/generate-otp'];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;

    // Auth endpoints return 401 normally when there is no session yet.
    // NEVER redirect/reload for those — that caused an infinite reload
    // loop on /login (401 -> location.href -> reload -> 401 ...).
    // (Merged: logic from docker branch + silent-URL list from smart-route branch.)
    const url = error?.config?.url || '';
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/is-authenticated') ||
      url.includes('/auth/verify-otp') ||
      url.includes('/auth/generate-otp');

    if (status === 401) {
      if (!isAuthEndpoint) {
        const wasAuthenticated = useAuthStore.getState().isAuthenticated;
        useAuthStore.getState().logout();
        if (wasAuthenticated && window.location.pathname !== '/login') {
          toast.error('Session expired. Please login again.');
          window.location.href = '/login';
        }
      }
    } else if (status === 403 && !isAuthEndpoint) {
      toast.error('You are not authorized to access this page.');
      window.location.href = '/access-denied';
    } else if (status === 404) {
      toast.error('Resource not found.');
    } else if (status >= 500) {
      toast.error('Server error. Please try again.');
    } else if (!error.response) {
      toast.error('No connection. Check your internet.');
    }

    return Promise.reject(error);
  }
);

export default api;   // ← لازم يكون موجود