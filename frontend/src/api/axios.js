import axios from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 anywhere except the sign-in and verification requests themselves means
    // the session has expired. Clear the user, so protected pages send them back
    // to sign in instead of failing one request at a time.
    const url = error?.config?.url ?? '';
    const isCredentialCheck = /\/auth\/(login|register|is-authenticated|verify-otp)/.test(url);
    if (error?.response?.status === 401 && !isCredentialCheck) {
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);

export default api;   // ← لازم يكون موجود