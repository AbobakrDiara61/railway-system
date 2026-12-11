import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true
});

// Request interceptor — attach token
api.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;

    // Auth endpoints (login / register / is-authenticated) return 401 normally
    // when there is no session yet. NEVER redirect/reload for those — that caused
    // an infinite reload loop on /login (401 -> location.href -> reload -> 401 ...).
    const url = error?.config?.url || '';
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/is-authenticated');

    if (status === 401) {
      if (!isAuthEndpoint) {
        useAuthStore.getState().logout();
        if (window.location.pathname !== '/login') {
          toast.error('Session expired. Please login again.');
          window.location.href = '/login';
        }
      }
    } else if (status === 403 && !isAuthEndpoint) {
      toast.error('You are not authorized to access this page.');
      window.location.href = '/access-denied';
    //      console.error('403 Forbidden:', error.config.url);
    // toast.error('Access denied: ' + error.config.url);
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

export default api;
