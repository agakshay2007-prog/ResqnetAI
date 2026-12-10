import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, LogIn, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { HOME_BY_ROLE } from '../components/ProtectedRoute';

const DEMO_ACCOUNTS = [
  { role: 'Admin Command', email: 'admin@resqnet.ai', pass: 'Admin@123' },
  { role: 'Citizen', email: 'citizen@resqnet.ai', pass: 'Citizen@123' },
  { role: 'Warehouse Mgr', email: 'warehouse@resqnet.ai', pass: 'Warehouse@123' }
];

export default function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      addToast(`Welcome back, ${user.name}`, 'success');
      navigate(HOME_BY_ROLE[user.role] || '/citizen');
    } catch (err) {
      setError(err.message);
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demo) => {
    setEmail(demo.email);
    setPassword(demo.pass);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#070B14] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2 text-white font-bold text-xl">
            <ShieldAlert className="w-6 h-6 text-blue-400" />
            RESQNET AI
          </Link>
          <p className="text-xs text-slate-400">
            Autonomous Emergency Response &amp; Supply Chain Logistics Swarm
          </p>
        </div>

        <div className="bg-[#0B1120] border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
          <div>
            <h1 className="text-lg font-bold text-white">Sign in to Command Portal</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Access your Citizen, Warehouse Manager, or Admin dashboard.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@resqnet.ai"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          {/* Demo Account Quick-Fill */}
          <div className="pt-4 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-cyan-300 uppercase tracking-wider">
              <UserCheck className="w-3.5 h-3.5" />
              Hackathon Demo Credentials (Click to Fill)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  onClick={() => fillDemo(d)}
                  className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-left transition-colors"
                >
                  <div className="text-[11px] font-semibold text-white truncate">{d.role}</div>
                  <div className="text-[10px] text-slate-400 truncate">{d.email}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="text-center text-xs text-slate-400">
            New citizen in affected zone?{' '}
            <Link to="/register" className="text-blue-400 hover:text-blue-300 font-medium">
              Create Citizen Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
