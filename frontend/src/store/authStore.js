import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/axios';

// Shared in-flight promise so App + ProtectedRoute don't fire duplicate checks.
let validatePromise = null;

export const useAuthStore = create(
  persist(
    (set, get) => ({
      // token is in the httpOnly cookie — do NOT persist it to localStorage (S-09)
      user: null,
      isAuthenticated: false,

      // setAuth(user, token?) — token param accepted for legacy compat but not stored
      setAuth: (user, _token) => {
        set({ user, isAuthenticated: true });
      },

      setUser: (user) => set({ user }),

      updateUser: (data) =>
        set((state) => ({ user: { ...state.user, ...data } })),

      logout: () =>
        set({ user: null, isAuthenticated: false }),

      // Fixed C-01: was 'superAdmin' — DB/backend uses 'super_admin' (snake_case)
      isAdmin: () => {
        const { user } = get();
        return user?.role === 'admin' || user?.role === 'super_admin';
      },

      isSuperAdmin: () => {
        const { user } = get();
        return user?.role === 'super_admin';
      },

      // Merged: dedupe shared promise (docker branch) — silent 401 = no session.
      validateAuth: () => {
        if (validatePromise) return validatePromise;
        validatePromise = (async () => {
          try {
            const res = await api.get('/auth/is-authenticated');
            const { user } = res.data;
            if (!user) return get().logout();
            set({ user, isAuthenticated: true });
          } catch (error) {
            if (error?.response?.status === 401) get().logout();
          } finally {
            validatePromise = null;
          }
        })();
        return validatePromise;
      }
    }),
    {
      name: 'railway-auth',
      // Persist only non-sensitive UI state; real auth is the httpOnly cookie
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

