// frontend/src/pages/SelectPortal.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import { Layers, Compass, Shield, ArrowRight, LogOut } from 'lucide-react';

const SelectPortal = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handlePortalSelect = (path) => {
    navigate(path);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 px-4 relative overflow-hidden">
      {/* Dynamic Background Glowing Circles */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-indigo-600/10 rounded-full blur-3xl animate-pulseGlow" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl animate-pulseGlow" style={{ animationDelay: '-4s' }} />

      {/* Grid Pattern Background Layer */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-25 pointer-events-none" />

      {/* Top Header */}
      <div className="text-center mb-10 z-10 max-w-md">
        <div className="inline-flex items-center justify-center p-3 bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-2xl text-indigo-400 mb-3 shadow-inner">
          <Shield className="h-8 w-8 text-indigo-400" />
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight bg-clip-text bg-gradient-to-r from-white via-slate-100 to-slate-300">
          Operational Terminal
        </h1>
        <p className="text-slate-400 mt-2 text-xs font-medium uppercase tracking-wider">
          Dual-Node Account Detected: Choose Portal Access
        </p>
      </div>

      {/* Selection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-2xl z-10 mb-8 px-2">
        
        {/* Student Option Card */}
        <button
          onClick={() => handlePortalSelect('/dashboard')}
          className="group text-left p-6 bg-slate-900/40 hover:bg-slate-900/60 border border-slate-900 hover:border-indigo-500/30 rounded-3xl transition-all duration-300 relative overflow-hidden cursor-pointer shadow-xl flex flex-col justify-between min-h-[180px]"
        >
          {/* Subtle card glow on hover */}
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          
          <div className="space-y-4">
            <div className="p-3 bg-indigo-600/15 text-indigo-400 border border-indigo-500/20 rounded-2xl w-fit shadow-inner group-hover:scale-105 transition-transform duration-300">
              <Compass className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white group-hover:text-indigo-300 transition-colors">
                Student Terminal
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Explore active campus clubs, apply to recruitment drives, check in to fests/workshops, and claim certificates.
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5 text-xs text-indigo-400 font-bold uppercase tracking-wider mt-4">
            Initialize Connection <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </button>

        {/* Leader Option Card */}
        <button
          onClick={() => handlePortalSelect('/leader-dashboard')}
          className="group text-left p-6 bg-slate-900/40 hover:bg-slate-900/60 border border-slate-900 hover:border-purple-500/30 rounded-3xl transition-all duration-300 relative overflow-hidden cursor-pointer shadow-xl flex flex-col justify-between min-h-[180px]"
        >
          {/* Subtle card glow on hover */}
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
          
          <div className="space-y-4">
            <div className="p-3 bg-purple-600/15 text-purple-400 border border-purple-500/20 rounded-2xl w-fit shadow-inner group-hover:scale-105 transition-transform duration-300">
              <Layers className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white group-hover:text-purple-300 transition-colors">
                Executive Portal
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Manage club roster operations, propose events with AI suggestions, structure forms, and clear applicant queues.
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5 text-xs text-purple-400 font-bold uppercase tracking-wider mt-4">
            Initialize Connection <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </button>

      </div>

      {/* Logout Action */}
      <div className="z-10">
        <button
          onClick={logout}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900/50 border border-slate-900 hover:bg-red-500/10 hover:border-red-500/20 text-slate-400 hover:text-red-400 text-xs font-bold transition-all"
        >
          <LogOut className="h-4 w-4" /> Terminate Session
        </button>
      </div>
    </div>
  );
};

export default SelectPortal;
