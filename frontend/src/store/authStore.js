import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/axios';

// Shared in-flight promise so App + ProtectedRoute don't fire duplicate checks.
let validatePromise = null;

export const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isAuthenticated: false,

      // setAuth(user, token)  — pages pass user first, token second
      setAuth: (user, token) => {
        set({ user, token, isAuthenticated: true });
      },

      setUser: (user) => set({ user }),

      updateUser: (data) =>
        set((state) => ({ user: { ...state.user, ...data } })),

      logout: () =>
        set({ token: null, user: null, isAuthenticated: false }),

      isAdmin: () => {
        const { user } = get();
        return user?.role === 'admin' || user?.role === 'superAdmin';
      },

      isSuperAdmin: () => {
        const { user } = get();
        return user?.role === 'superAdmin';
      },

      validateAuth: () => {
        if (validatePromise) return validatePromise;
        validatePromise = (async () => {
          try {
            const res = await api.get('/auth/is-authenticated');
            const { user } = res.data;
            if (!user) return get().logout();
            set({ user, isAuthenticated: true });
          } catch (error) {
            // 401 here just means "no session" (normal on /login) — not an error.
            // Only clear a stale persisted session; never throw, never reload.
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
      partialize: (state) => ({
        token: state.token,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
