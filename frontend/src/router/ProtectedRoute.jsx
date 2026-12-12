import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

// The session itself is validated once at startup (App) and on any 401 (axios).
export function ProtectedRoute({ children }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const location = useLocation();

  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}
