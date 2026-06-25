// frontend/src/components/ProtectedRoute.jsx
import React from 'react';
import { Navigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';

/**
 * Higher-Order Protection Component Guardrail
 * Blocks route entry based on session status and authorization permissions.
 * On role mismatch, it intelligently redirects to the user's correct dashboard
 * instead of showing a dead-end unauthorized page.
 */
const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, isLoading } = useAuthStore();

  // Freeze routing while session check (/auth/me) is in flight
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
          <p className="text-slate-500 text-xs font-mono tracking-widest uppercase">Authenticating...</p>
        </div>
      </div>
    );
  }

  // Not logged in → send to login page
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  // Role mismatch → smart redirect to the correct dashboard for this user
  if (allowedRoles) {
    const userRole = user.role ? String(user.role).trim().toLowerCase() : '';
    const normalizedAllowedRoles = allowedRoles.map(role => String(role).trim().toLowerCase());

    if (!normalizedAllowedRoles.includes(userRole)) {
      if (userRole === 'faculty') return <Navigate to="/faculty-dashboard" replace />;
      if (userRole === 'club_leader') return <Navigate to="/leader-dashboard" replace />;
      return <Navigate to="/dashboard" replace />;
    }
  }

  return children;
};

export default ProtectedRoute;