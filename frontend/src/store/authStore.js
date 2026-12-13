import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isAuthenticated as fetchSession, logout as logoutApi } from '../api/auth.api';

const ADMIN_ROLES = ['admin', 'super_admin'];

// Shared in-flight promise so App + ProtectedRoute don't fire duplicate checks.
let validatePromise = null;

export const useAuthStore = create(
  persist(
    (set, get) => ({
      // The JWT itself is in an HttpOnly cookie; only the public user profile is kept here.
      user: null,
      isAuthenticated: false,

      setAuth: (user) => set({ user, isAuthenticated: true }),
      setUser: (user) => set({ user }),

      // Local state only — used when the server already considers the session gone.
      logout: () => set({ user: null, isAuthenticated: false }),

      // Full sign-out: clear the cookie on the server, then local state.
      signOut: async () => {
        try { await logoutApi(); } catch { /* the cookie may already be gone */ }
        get().logout();
      },

      isAdmin: () => ADMIN_ROLES.includes(get().user?.role),
      isSuperAdmin: () => get().user?.role === 'super_admin',

      // Re-check the cookie session; any failure means "not logged in".
      validateAuth: () => {
        validatePromise ??= fetchSession()
          .then((user) => set({ user, isAuthenticated: true }))
          // Only a refused session (401) means signed out. A 429, a timeout or a
          // server error says nothing about the session, so the user is kept.
          .catch((error) => { if (error?.response?.status === 401) get().logout(); })
          .finally(() => { validatePromise = null; });
        return validatePromise;
      },
    }),
    {
      name: 'railway-auth',
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    }
  )
);

export const isAdminRole = (role) => ADMIN_ROLES.includes(role);

/** Where a signed-in user lands by default. */
export const homePath = (user) => (isAdminRole(user?.role) ? '/admin/dashboard' : '/');
