import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';

/** Logout handler shared by the navbar and the admin layout. */
export function useSignOut() {
  const signOut = useAuthStore((s) => s.signOut);
  const navigate = useNavigate();
  return async () => {
    await signOut();
    toast.success('Logged out');
    navigate('/login');
  };
}
