import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { User, Lock, Eye, EyeOff, ChevronRight, Train } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { updateProfile, changePassword, verifyOtp, generateOtp, deleteAccount } from '../../api/auth.api';
import { getMyBookingHistory } from '../../api/bookings.api';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { PageBackground } from '../../components/ui/PageBackground';
import profileBg from '../../assets/profile_history_background.png';

// Recent bookings are loaded from the API (was: hardcoded fake data).

export function ProfilePage() {
  const { user, updateUser, logout, validateAuth } = useAuthStore();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    name:  user?.full_name  || '',
    email: user?.email || '',
    phone: user?.phone || '',
    city: user?.city || '',
    street: user?.street || '',
    building: user?.building || '',
    birth_date: user?.birth_date ? String(user.birth_date).slice(0, 10) : '',
    national_id: user?.national_id || '',
  });
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [recentBookings, setRecentBookings] = useState([]);

  useEffect(() => {
    getMyBookingHistory()
      .then(r => setRecentBookings((r?.data?.bookingHistory ?? []).slice(0, 3)))
      .catch(() => setRecentBookings([]));
  }, []);

  const [passwords, setPasswords] = useState({ old:'', newP:'', confirm:'' });
  const [showOld,  setShowOld]  = useState(false);
  const [showNew,  setShowNew]  = useState(false);
  const [saving,   setSaving]   = useState(false);
  const [changing, setChanging] = useState(false);

  const strength = passwords.newP.length > 10 ? 100 : passwords.newP.length * 10;

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile(profile);
      updateUser(profile);
      toast.success('Profile updated!');
    } catch { toast.error('Update failed'); }
    finally { setSaving(false); }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otpCode.trim())) { toast.error('Enter the 6-digit code from your email'); return; }
    setVerifying(true);
    try {
      await verifyOtp({ code: otpCode.trim() });
      toast.success('Email verified!');
      setOtpCode('');
      await validateAuth();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Verification failed — check the code and try again');
    } finally { setVerifying(false); }
  };

  const handleResendOtp = async () => {
    setResending(true);
    try {
      await generateOtp();
      toast.success('New OTP sent to your email');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not send OTP. Wait a minute and try again');
    } finally { setResending(false); }
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteAccount();
      logout();
      toast.success('Account deleted');
      navigate('/login');
    } catch {
      toast.error('Failed to delete account');
      setConfirmDelete(false);
    }
  };

  const handlePassword = async () => {
    if (passwords.newP !== passwords.confirm) { toast.error("Passwords don't match"); return; }
    setChanging(true);
    try {
      await changePassword({ oldPassword: passwords.old, newPassword: passwords.newP });
      toast.success('Password updated!');
      setPasswords({ old:'', newP:'', confirm:'' });
    } catch { toast.error('Password change failed'); }
    finally { setChanging(false); }
  };

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      {/* BG */}
      <PageBackground src={profileBg} opacity={0.8} fixed /
      >
      <div className="relative z-10 max-w-5xl mx-auto px-4 py-10">
        {/* EGYPT RAIL label */}
        <div className="flex items-center gap-2 mb-8">
          <div className="w-8 h-8 rounded-lg gradient-gold flex items-center justify-center">
            <Train className="w-4 h-4 text-black" />
          </div>
          <span className="text-white font-black tracking-widest text-sm">EGYPT RAIL</span>
        </div>

        {/* Avatar hero card */}
        <motion.div initial={{ opacity:0, y:-20 }} animate={{ opacity:1, y:0 }}
          className="glass-hover cursor-pointer rounded-2xl p-8 text-center mb-8 relative overflow-hidden backdrop-blur-sm"
          style={{ border:'1px solid rgba(0,229,255,0.12)' }}>
          {/* Glow ring */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-48 h-48 rounded-full"
              style={{ background:'radial-gradient(circle,rgba(0,229,255,0.08) 0%,transparent 70%)' }} />
          </div>

          <div className="relative">
            {/* Avatar with cyan glow ring */}
            <div className="w-24 h-24 mx-auto rounded-full flex items-center justify-center mb-4 relative"
              style={{
                background:'linear-gradient(135deg,#1a2a4a,#0a1220)',
                border:'3px solid rgba(0,229,255,0.5)',
                boxShadow:'0 0 30px rgba(0,229,255,0.25), 0 0 60px rgba(0,229,255,0.1)',
              }}>
              {user?.avatar ? (
                <img src={user.avatar} alt="" className="w-full h-full object-cover rounded-full" />
              ) : (
                <User className="w-12 h-12 text-[#00e5ff]" />
              )}
              {/* Online dot */}
              <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-[#00e5ff] border-2 border-[#070b14]" />
            </div>

            <h1 className="text-2xl font-black text-white mb-2">
              {profile.name.toUpperCase()}
            </h1>
            <span className="px-4 py-1 rounded-full text-xs font-bold"
              style={{ background:'rgba(0,229,255,0.1)', border:'1px solid rgba(0,229,255,0.25)', color:'#00e5ff' }}>
              ✈ Passenger
            </span>
          </div>
        </motion.div>

        {/* Three-column grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Edit Profile */}
          <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.1 }}
            className="glass glass-hover rounded-2xl p-5" style={{ border:'1px solid rgba(0,229,255,0.10)' }}>
            <h2 className="text-[#00e5ff] font-bold text-xs uppercase tracking-widest mb-5">Edit Profile</h2>

            <div className="space-y-3">
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Full Name</label>
                <input value={profile.name} onChange={e => setProfile({...profile, name:e.target.value})}
                  className="input-glass" />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Email Address</label>
                <input value={profile.email} onChange={e => setProfile({...profile, email:e.target.value})}
                  className="input-glass" type="email" />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Phone Number</label>
                <input value={profile.phone} onChange={e => setProfile({...profile, phone:e.target.value})}
                  className="input-glass" />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">City</label>
                <input value={profile.city} onChange={e => setProfile({...profile, city:e.target.value})} className="input-glass" />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Street</label>
                <input value={profile.street} onChange={e => setProfile({...profile, street:e.target.value})} className="input-glass" />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Building</label>
                <input value={profile.building} onChange={e => setProfile({...profile, building:e.target.value})} className="input-glass" />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Birth Date</label>
                <input type="date" value={profile.birth_date} onChange={e => setProfile({...profile, birth_date:e.target.value})} className="input-glass" style={{ colorScheme: 'dark' }} />
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">National ID</label>
                <input value={profile.national_id} onChange={e => setProfile({...profile, national_id:e.target.value})} className="input-glass" />
              </div>
            </div>

            <button onClick={handleSave} disabled={saving}
              className="btn-gold w-full py-2.5 text-xs rounded-xl font-bold mt-5">
              {saving ? 'Saving...' : 'SAVE CHANGES'}
            </button>
          </motion.div>

          {/* Change Password */}
          <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.15 }}
            className="glass glass-hover rounded-2xl p-5" style={{ border:'1px solid rgba(0,229,255,0.10)' }}>
            <h2 className="text-[#00e5ff] font-bold text-xs uppercase tracking-widest mb-5">Change Password</h2>

            <div className="space-y-3">
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Old Password</label>
                <div className="relative">
                  <input type={showOld ? 'text':'password'} value={passwords.old}
                    onChange={e => setPasswords({...passwords, old:e.target.value})}
                    className="input-glass pr-10" />
                  <button type="button" onClick={() => setShowOld(!showOld)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors">
                    {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">New Password</label>
                <div className="relative">
                  <input type={showNew ? 'text':'password'} value={passwords.newP}
                    onChange={e => setPasswords({...passwords, newP:e.target.value})}
                    className="input-glass pr-10" />
                  <button type="button" onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors">
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {/* Strength bar */}
                {passwords.newP && (
                  <div className="mt-2">
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span>STRENGTH</span>
                      <span style={{ color: strength > 70 ? '#4ade80' : strength > 40 ? '#f59e0b' : '#ef4444' }}>
                        {strength > 70 ? 'Strong' : strength > 40 ? 'Medium' : 'Weak'}
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all"
                        style={{
                          width:`${Math.min(100,strength)}%`,
                          background: strength > 70 ? '#4ade80' : strength > 40 ? '#f59e0b' : '#ef4444',
                        }} />
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label className="text-slate-500 text-xs mb-1 block">Confirm Password</label>
                <input type="password" value={passwords.confirm}
                  onChange={e => setPasswords({...passwords, confirm:e.target.value})}
                  className="input-glass" />
              </div>
            </div>

            <button onClick={handlePassword} disabled={changing}
              className="btn-gold w-full py-2.5 text-xs rounded-xl font-bold mt-5">
              {changing ? 'Updating...' : 'UPDATE PASSWORD'}
            </button>
          </motion.div>

          {/* Recent Bookings */}
          <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.2 }}
            className="glass glass-hover rounded-2xl p-5" style={{ border:'1px solid rgba(0,229,255,0.10)' }}>
            <h2 className="text-[#00e5ff] font-bold text-xs uppercase tracking-widest mb-5">Recent Bookings</h2>

            <div className="space-y-3">
              {recentBookings.length === 0 && (
                <p className="text-slate-500 text-sm text-center py-4">No bookings yet</p>
              )}
              {recentBookings.map((b, i) => (
                <div key={b.booking_id ?? i}
                  className="p-3 rounded-xl border border-[rgba(0,229,255,0.08)] bg-[rgba(0,229,255,0.02)] flex items-center justify-between">
                  <div>
                    <div className="text-white text-sm font-semibold">
                      {b.origin} to {b.destination}
                    </div>
                    <div className="text-slate-500 text-xs mt-0.5">
                      {b.departure_date_time ? new Date(b.departure_date_time).toLocaleDateString('en-GB') : '—'}
                    </div>
                  </div>
                  <button
                    onClick={() => navigate(`/my-bookings/${b.booking_id}`)}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg transition-all"
                    style={{
                      background:'rgba(0,229,255,0.10)',
                      border:'1px solid rgba(0,229,255,0.25)',
                      color:'#00e5ff',
                    }}>
                    View Ticket
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Email verification (OTP) + account deletion */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.25 }}
            className="glass glass-hover rounded-2xl p-5" style={{ border:'1px solid rgba(0,229,255,0.10)' }}>
            <h2 className="text-[#00e5ff] font-bold text-xs uppercase tracking-widest mb-3">Email Verification</h2>
            {user?.is_verified ? (
              <p className="text-[#4ade80] text-sm font-semibold">✓ Your email is verified</p>
            ) : (
              <>
                <p className="text-slate-400 text-sm mb-4">Enter the 6-digit code sent to your email. Verification is optional — you can book without it.</p>
                <div className="flex gap-2">
                  <input value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                    placeholder="6-digit code" inputMode="numeric" maxLength={6}
                    className="input-glass flex-1 text-center tracking-[0.3em] font-mono" />
                  <button onClick={handleVerifyOtp} disabled={verifying} className="btn-gold px-4 py-2 text-xs rounded-xl font-bold">
                    {verifying ? 'Verifying…' : 'VERIFY'}
                  </button>
                </div>
                <button onClick={handleResendOtp} disabled={resending} className="text-[#00e5ff] text-xs font-semibold mt-3 hover:underline disabled:opacity-50">
                  {resending ? 'Sending…' : 'Resend code'}
                </button>
              </>
            )}
          </motion.div>

          <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.3 }}
            className="glass glass-hover rounded-2xl p-5" style={{ border:'1px solid rgba(239,68,68,0.25)' }}>
            <h2 className="text-red-400 font-bold text-xs uppercase tracking-widest mb-3">Delete Account</h2>
            <p className="text-slate-400 text-sm mb-4">Permanently deletes your account and personal data. This cannot be undone.</p>
            {!confirmDelete ? (
              <button onClick={() => setConfirmDelete(true)} className="px-4 py-2 rounded-xl text-xs font-bold border border-red-500/40 text-red-400 hover:bg-red-500/10 transition-all">
                Delete my account
              </button>
            ) : (
              <div className="flex gap-2">
                <button onClick={handleDeleteAccount} className="px-4 py-2 rounded-xl text-xs font-bold bg-red-500 text-white hover:bg-red-600 transition-all">
                  Yes, delete permanently
                </button>
                <button onClick={() => setConfirmDelete(false)} className="px-4 py-2 rounded-xl text-xs font-bold border border-white/15 text-slate-300 hover:bg-white/5 transition-all">
                  Cancel
                </button>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
