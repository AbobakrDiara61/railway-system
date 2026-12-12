import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, validateAuth } = useAuthStore();
  // Decide only once the session check has answered (see ProtectedRoute)
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    validateAuth().finally(() => {
      if (active) setChecked(true);
    });
    return () => {
      active = false;
    };
  }, [validateAuth]);

  if (!checked) {
    return (
      <p className="p-8 text-center text-sm text-slate-400" role="status">
        Checking your session…
      </p>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!isAdmin()) return <Navigate to="/access-denied" replace />;

  return children;
}
