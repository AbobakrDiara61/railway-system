import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Train, Eye, EyeOff, AlertCircle, Zap } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { login } from '../../api/auth.api';
import toast from 'react-hot-toast';

export function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [showPw,   setShowPw]   = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login({ email, password });
      const { token, user } = res.data;
      setAuth(user, token);
      toast.success(`Welcome back, ${user.name || 'traveller'}!`);
      navigate(user.role === 'admin' || user.role === 'super_admin' ? '/admin/dashboard' : '/');
      
    } catch (err) {
      const msg = err.response?.data?.message || 'Invalid email or password';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  // One-click demo login against the REAL seeded accounts (docker/seed.sql).
  // This goes through the backend like a normal login — real cookie + JWT.
  const handleDemoLogin = async (demoEmail, demoPassword) => {
    setError('');
    setLoading(true);
    try {
      const res = await login({ email: demoEmail, password: demoPassword });
      const { token, user } = res.data;
      setAuth(user, token);
      toast.success(`Demo: signed in as ${user.full_name || demoEmail}`);
      navigate(user.role === 'admin' || user.role === 'super_admin' ? '/admin/dashboard' : '/');
    } catch {
      setError('Demo account not found. Run: docker compose down -v && docker compose up --build (recreates seed data), or register a new account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">

      <motion.div
        initial={{ opacity:0, y:30, scale:0.97 }}
        animate={{ opacity:1, y:0,  scale:1 }}
        transition={{ duration:0.4 }}
        className="relative z-10 w-full max-w-sm"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl gradient-gold flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(245,158,11,0.4)]">
            <Train className="w-8 h-8 text-black" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-widest">RAIL EGYPT</h1>
          <p className="text-slate-500 text-sm mt-1">Sign in to your account</p>
        </div>

        {/* Card */}
        <div className="glass rounded-2xl p-6 border border-[rgba(0,229,255,0.12)]">
          {error && (
            <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
              className="flex items-center gap-2 p-3 rounded-xl mb-4"
              style={{ background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.25)' }}>
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span className="text-red-400 text-sm">{error}</span>
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">
                Email Address
              </label>
              <input
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={`input-glass ${error ? 'error' : ''}`}
                required autoComplete="email"
              />
            </div>

            <div>
              <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`input-glass pr-10 ${error ? 'error' : ''}`}
                  required autoComplete="current-password"
                />
                <button type="button" onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#00e5ff] transition-colors">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
                <input type="checkbox" className="checkbox-cyan" />
                Remember me
              </label>
              <button type="button" className="text-[#00e5ff] hover:opacity-75 transition-opacity">
                Forgot password?
              </button>
            </div>

            <button type="submit" disabled={loading}
              className="btn-gold w-full py-3 rounded-xl font-bold text-sm mt-2 flex items-center justify-center gap-2">
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  Signing in...
                </>
              ) : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-white/8 text-center text-sm text-slate-500">
            Don't have an account?{' '}
            <Link to="/register" className="text-[#f59e0b] font-semibold hover:opacity-80 transition-opacity">
              Create one
            </Link>
          </div>
        </div>

        {/* ── DEMO QUICK ACCESS (real login with seeded accounts) ── */}
        <div className="mt-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="flex-1 h-px bg-white/8" />
            <span className="text-slate-600 text-xs uppercase tracking-widest">Quick Demo</span>
            <div className="flex-1 h-px bg-white/8" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin('passenger@rail.eg', 'Passenger123!')}
              className="py-3 rounded-xl text-sm font-bold flex flex-col items-center gap-1 transition-all disabled:opacity-50"
              style={{ background: 'rgba(0,229,255,0.06)', border: '1px solid rgba(0,229,255,0.25)', color: '#00e5ff' }}
            >
              <Zap className="w-4 h-4" />
              <span>Passenger View</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin('admin@rail.eg', 'Admin123!')}
              className="py-3 rounded-xl text-sm font-bold flex flex-col items-center gap-1 transition-all disabled:opacity-50"
              style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.30)', color: '#f59e0b' }}
            >
              <Zap className="w-4 h-4" />
              <span>Admin Dashboard</span>
            </button>
          </div>
          <p className="text-center text-xs text-slate-700 mt-3">Demo login uses seeded accounts (docker/seed.sql)</p>
        </div>
      </motion.div>
    </div>
  );
}
