import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore, homePath } from '../store/authStore';
import { PageBackground } from '../components/ui/PageBackground';
import authBg from '../assets/auth_page_background.png';

export function AuthLayout() {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();
  // Signed in (also right after login): back to the page that sent the user here, else their home.
  if (isAuthenticated) return <Navigate to={location.state?.from?.pathname ?? homePath(user)} replace />;

  return (
    <div className="min-h-screen gradient-hero flex items-center justify-center p-4 relative overflow-hidden">
      <PageBackground src={authBg} opacity={0.25} />
      <div className="w-full relative z-10">
        <Outlet />
      </div>
    </div>
  );
}
