import { Link } from 'react-router-dom';
import { Train } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

const LINKS = [
  { to: '/', label: 'Home' },
  { to: '/trains/search', label: 'Search Trains' },
  { to: '/smart-route', label: 'Smart Route Planner', auth: true },
  { to: '/my-bookings', label: 'My Bookings', auth: true },
  { to: '/profile', label: 'Profile', auth: true },
];

export function Footer() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const links = LINKS.filter((l) => !l.auth || isAuthenticated);

  return (
    <footer className="glass border-t border-white/8 mt-16" style={{ borderRadius: 0 }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl gradient-gold flex items-center justify-center">
                <Train className="w-5 h-5 text-black" />
              </div>
              <span className="text-white font-bold text-lg">Rail Egypt</span>
            </div>
            <p className="text-slate-400 text-sm leading-relaxed mb-4">
              The premier Egyptian railway booking platform. Travel in comfort and style across Egypt's extensive rail network.
            </p>
          </div>

          <div>
            <h3 className="text-white font-semibold text-sm mb-4">Quick Links</h3>
            <ul className="space-y-2">
              {links.map(({ to, label }) => (
                <li key={to}>
                  <Link to={to} className="text-slate-400 text-sm hover:text-gold-400 transition-colors">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/8 mt-8 pt-8 text-center sm:text-left">
          <p className="text-slate-500 text-sm">
            © {new Date().getFullYear()} Rail Egypt — university software engineering project.
          </p>
        </div>
      </div>
    </footer>
  );
}
