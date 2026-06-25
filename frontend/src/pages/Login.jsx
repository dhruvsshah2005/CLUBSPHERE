// frontend/src/pages/Login.jsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import { Shield, Mail, Lock, ArrowRight, User, UserCheck } from 'lucide-react';

const Login = () => {
  const [isLogin, setIsLogin] = useState(true); // Toggles between Login and Signup modes
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [localError, setLocalError] = useState('');
  
  const { login, signup, isLoading, error: storeError } = useAuthStore();
  const navigate = useNavigate();

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');

    // Field validations based on auth mode state
    if (!email || !password || (!isLogin && !name)) {
      return setLocalError('Please fill in all security parameters.');
    }

    try {
      let targetUser;
      if (isLogin) {
        targetUser = await login(email, password);
      } else {
        targetUser = await signup(name, email, password, role);
      }
      
      // Dynamic Role-Based Landing Traversal Dispatcher
      if (targetUser && targetUser.role === 'faculty') {
        navigate('/faculty-dashboard');
      } else if (targetUser && targetUser.role === 'club_leader') {
        navigate('/leader-dashboard');
      } else {
        navigate('/dashboard'); // Standard student view
      }
    } catch (err) {
      // Managed within the Zustand store layout
    }
  };

  const handleTabChange = (mode) => {
    setIsLogin(mode);
    setLocalError('');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4 relative overflow-hidden">
      {/* Dynamic Background Glowing Circles */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl animate-pulseGlow" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl animate-pulseGlow" style={{ animationDelay: '-4s' }} />

      {/* Grid Pattern Background Layer */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-25 pointer-events-none" />

      <div className="max-w-md w-full glass-card rounded-3xl p-8 shadow-2xl relative overflow-hidden z-10">
        {/* Decorative Top Accent Banner Line */}
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-2xl text-indigo-400 mb-3 shadow-inner">
            <Shield className="h-8 w-8 text-indigo-400" />
          </div>
          <h2 className="text-3xl font-extrabold text-white tracking-tight bg-clip-text bg-gradient-to-r from-white via-slate-100 to-slate-300">ClubOS Core</h2>
          <p className="text-slate-400 mt-1.5 text-xs font-medium uppercase tracking-wider">Campus Operations Gateway</p>
        </div>

        {/* Sliding Mode Selection Tabs */}
        <div className="grid grid-cols-2 p-1 bg-slate-950/80 rounded-2xl border border-slate-900/80 mb-6">
          <button
            type="button"
            onClick={() => handleTabChange(true)}
            className={`py-2.5 text-[11px] font-bold uppercase tracking-wider rounded-xl transition-all duration-300 ${
              isLogin ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25' : 'text-slate-400 hover:text-white'
            }`}
          >
            System Login
          </button>
          <button
            type="button"
            onClick={() => handleTabChange(false)}
            className={`py-2.5 text-[11px] font-bold uppercase tracking-wider rounded-xl transition-all duration-300 ${
              !isLogin ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25' : 'text-slate-400 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Unified Display Window for System Integrity Errors */}
        {(localError || storeError) && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 text-red-400 text-xs rounded-xl flex flex-col gap-0.5 animate-fadeIn">
            <span className="font-bold uppercase tracking-wider text-[10px]">Anomaly Detected:</span> 
            <span className="text-slate-300 font-medium">{localError || storeError}</span>
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {/* Conditional Input Field: Name (Only shows up during Signup Mode) */}
          {!isLogin && (
            <div className="animate-fadeIn space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dhruv Shah"
                  className="w-full bg-slate-950/40 border border-slate-900 rounded-xl py-3 pl-11 pr-4 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-xs font-medium"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              University Email Address
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="netid@university.edu"
                className="w-full bg-slate-950/40 border border-slate-900 rounded-xl py-3 pl-11 pr-4 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-xs font-medium"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Access Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-slate-950/40 border border-slate-900 rounded-xl py-3 pl-11 pr-4 text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-xs font-medium"
              />
            </div>
          </div>

          {/* Conditional Dropdown Selector: Role Assignment Matrix */}
          {!isLogin && (
            <div className="animate-fadeIn space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Operational Node Role
              </label>
              <div className="relative">
                <UserCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-slate-950/50 border border-slate-900 rounded-xl py-3 pl-11 pr-10 text-white appearance-none focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all text-xs font-bold cursor-pointer"
                >
                  <option value="student">Student Terminal</option>
                  <option value="club_leader">Club Executive Officer</option>
                  <option value="faculty">Faculty Dean Oversight</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-500">
                  <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                    <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/>
                  </svg>
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 disabled:cursor-not-allowed text-white font-bold text-xs uppercase tracking-wider py-3.5 px-4 rounded-xl transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 mt-6"
          >
            {isLoading ? (
              <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                {isLogin ? 'Initialize Handshake' : 'Provision Account'}{' '}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;