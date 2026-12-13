import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Train, Mail, Lock, KeyRound, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { forgotPassword, resetPassword } from '../../api/auth.api';
import { errorMessage } from '../../api/axios';
import { isStrongPassword } from '../../utils/password';
import { PasswordRules } from '../../components/ui/PasswordRules';

/**
 * Forgot / reset password flow:
 * 1) enter email -> server emails a reset link with a 6-digit code (10 min)
 * 2) enter code + new password (arriving from the email link pre-fills both)
 * The backend always answers step 1 the same way (no email enumeration).
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState(params.get('code') ? 2 : 1);
  const [email, setEmail] = useState(params.get('email') || '');
  const [code, setCode] = useState(params.get('code') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSend = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await forgotPassword(email);
      toast.success('If an account exists for that email, a reset link has been sent');
      setStep(2);
    } catch (err) {
      setError(errorMessage(err, 'Could not send reset email. Try again.'));
    } finally { setLoading(false); }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    if (!isStrongPassword(newPassword)) { setError('Password does not meet all the requirements.'); return; }
    if (newPassword !== confirm) { setError("Passwords don't match"); return; }
    setLoading(true);
    try {
      await resetPassword({ email, code: code.trim(), new_password: newPassword });
      toast.success('Password reset — log in with your new password');
      navigate('/login');
    } catch (err) {
      setError(errorMessage(err, 'Reset failed — check the code and try again'));
    } finally { setLoading(false); }
  };

  const inputCls = 'input-glass';
  return (
    <div className="min-h-screen flex items-center justify-center px-4 relative overflow-hidden">
      <motion.div initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="relative z-10 w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl gradient-gold flex items-center justify-center mx-auto mb-4 shadow-[0_0_30px_rgba(245,158,11,0.4)]">
            <Train className="w-8 h-8 text-black" />
          </div>
          <h1 className="text-2xl font-black text-white tracking-widest">RAIL EGYPT</h1>
          <p className="text-slate-500 text-sm mt-1">{step === 1 ? 'Reset your password' : 'Enter the code from your email'}</p>
        </div>

        <div className="glass rounded-2xl p-6 border border-[rgba(0,229,255,0.12)]">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl mb-4" style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)' }}>
              <AlertCircle className="w-4 h-4 text-red-400" />
              <span className="text-red-400 text-sm">{error}</span>
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleSend} className="space-y-4">
              <div>
                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">Email Address</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className={`${inputCls} pl-10`} required autoComplete="email" />
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-gold w-full py-3 rounded-xl font-bold text-sm">
                {loading ? 'Sending…' : 'Send reset link'}
              </button>
              <p className="text-slate-500 text-xs text-center">We&apos;ll email you a 6-digit reset code (valid 10 minutes).</p>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">Email Address</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className={inputCls} required autoComplete="email" />
              </div>
              <div>
                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">Reset Code</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                  <input value={code} onChange={e => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} placeholder="6-digit code" inputMode="numeric" className={`${inputCls} pl-10 text-center tracking-[0.3em] font-mono`} required />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                  <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="New password" className={`${inputCls} pl-10`} required autoComplete="new-password" />
                </div>
              </div>
              <PasswordRules password={newPassword} />
              <div>
                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-widest mb-2">Confirm New Password</label>
                <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Re-enter new password" className={inputCls} required autoComplete="new-password" />
              </div>
              <button type="submit" disabled={loading} className="btn-gold w-full py-3 rounded-xl font-bold text-sm">
                {loading ? 'Resetting…' : 'Reset password'}
              </button>
              <button type="button" onClick={() => setStep(1)} className="w-full text-slate-500 text-xs hover:text-slate-300">← Use a different email</button>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-white/8 text-center text-sm text-slate-500">
            Remembered it?{' '}
            <Link to="/login" className="text-[#f59e0b] font-semibold hover:opacity-80">Sign in</Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
