import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SignIn, ShieldCheck } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault(); setError(''); setLoading(true);
    try { await login(email, password); nav(loc.state?.from?.pathname || '/dashboard', { replace: true }); }
    catch (err) { setError(err.response?.data?.message || 'Login failed'); }
    finally { setLoading(false); }
  };

  return (
    <div className="max-w-md mx-auto py-12">
      <div className="sc-surface rounded-2xl p-8 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[rgba(56,189,248,0.4)] to-transparent"></div>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-[rgba(56,189,248,0.1)] border border-[rgba(56,189,248,0.2)] flex items-center justify-center text-[#38bdf8]"><ShieldCheck size={24} weight="duotone" /></div>
          <div><h1 className="text-3xl font-semibold font-['Geist']">Sign in</h1><p className="text-[#94a3b8] text-sm">Access your SafeClick workspace</p></div>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block"><span className="text-sm text-[#94a3b8]">Email</span><input className="mt-2 w-full px-4 py-3 rounded-xl sc-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" /></label>
          <label className="block"><span className="text-sm text-[#94a3b8]">Password</span><input className="mt-2 w-full px-4 py-3 rounded-xl sc-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password" /></label>
          {error && <p className="text-sm text-[#f87171]" role="alert">{error}</p>}
          <button disabled={loading} className="w-full px-4 py-3 rounded-xl sc-btn-primary">{loading ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="mt-6 text-sm text-[#94a3b8]">No account? <Link to="/register" className="text-[#38bdf8] hover:text-[#7dd3fc]">Create one</Link></p>
      </div>
    </div>
  );
}
