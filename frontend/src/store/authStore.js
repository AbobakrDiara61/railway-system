import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/axios';

let pendingCheck = null; // the session check in flight, shared by its callers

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

      validateAuth: async () => {
        const { logout } = get();
        // The app and every route guard ask on a page load: one request answers all
        pendingCheck ??= api
          .get('/auth/is-authenticated')
          .then((res) => {
            const { user } = res.data;
            if (!user) logout();
            else set({ user, isAuthenticated: true });
          })
          .catch((error) => {
            // Only a refused session (401) means signed out. A 429, a timeout or a
            // server error says nothing about the session, so the user is kept.
            if (error.response?.status === 401) logout();
          })
          .finally(() => {
            pendingCheck = null;
          });
        return pendingCheck;
      },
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

