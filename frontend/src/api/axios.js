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
    // ... الـ interceptor الجديد زي ما هو
    return Promise.reject(error);
  }
);

export default api;   // ← لازم يكون موجود