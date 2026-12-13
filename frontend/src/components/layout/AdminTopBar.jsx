import { Link } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useSignOut } from '../../hooks/useSignOut';
import { StatusBadge } from '../ui/Badge';
import { TripNotifications } from './TripNotifications';

export function AdminTopBar({ title }) {
  const user = useAuthStore((s) => s.user);
  const handleLogout = useSignOut();

  return (
    <header className="h-16 glass border-b border-white/8 flex items-center justify-between px-6" style={{ borderRadius: 0 }}>
      <h1 className="text-white font-semibold text-lg">{title}</h1>
      <div className="flex items-center gap-3">
        <TripNotifications />
        <Link to="/profile" className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/5 transition-all">
          <div className="w-8 h-8 rounded-full bg-gold-500 flex items-center justify-center text-black text-sm font-bold">
            {user?.full_name?.[0]?.toUpperCase() || <User className="w-4 h-4" />}
          </div>
          <div className="hidden sm:block">
            <div className="text-sm font-medium text-white leading-none mb-1">{user?.full_name || 'Admin'}</div>
            <StatusBadge status={user?.role} dot={false} />
          </div>
        </Link>
        <button
          onClick={handleLogout}
          className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all"
          title="Logout"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
