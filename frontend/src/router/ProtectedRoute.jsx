import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, validateAuth } = useAuthStore();
  const location = useLocation();
  // Decide only once the session check has answered. The session is an httpOnly
  // cookie, so on a cold load the browser store can be empty while the user is
  // still signed in; redirecting immediately would send them to /login.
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

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
