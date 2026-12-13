import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true, // the JWT lives in an HttpOnly cookie
});

/** Every API response is `{ success, message, data }` — callers only need `data`. */
export const unwrap = (response) => response.data.data;

/** The server's error message (they are written for users), or a fallback. */
export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
  error?.response?.data?.message || fallback;

// Requests that answer 401 as a normal "not logged in" result.
const AUTH_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/is-authenticated'];

// Only cross-cutting failures are handled here; pages toast their own errors
// with errorMessage(), so nothing is reported twice.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A request the page cancelled itself (a newer search replaced it) is not a failure
    if (axios.isCancel(error)) return Promise.reject(error);
    const status = error?.response?.status;
    const url = error?.config?.url || '';

    if (status === 401 && !AUTH_ENDPOINTS.some((path) => url.includes(path))) {
      const wasAuthenticated = useAuthStore.getState().isAuthenticated;
      useAuthStore.getState().logout();
      if (wasAuthenticated && window.location.pathname !== '/login') {
        toast.error('Your session has expired. Please log in again.');
        window.location.assign('/login');
      }
    } else if (status === 429) {
      toast.error(errorMessage(error, 'Too many requests. Please wait a moment.'));
    } else if (!error.response) {
      toast.error('Cannot reach the server. Check your connection.');
    }
    return Promise.reject(error);
  }
);

export default api;
