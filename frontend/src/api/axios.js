import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  // Fixed C-02: was hardcoded to port 5000; backend runs on 4000
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true
});

// Auth is cookie-based (httpOnly cookie sent automatically with withCredentials:true)
// No need to manually attach a Bearer token from localStorage

// Response interceptor — handle errors globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;

    if (status === 401) {
      useAuthStore.getState().logout();
      toast.error('Session expired. Please login again.');
      window.location.href = '/login';
    } else if (status === 403) {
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
