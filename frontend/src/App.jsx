// frontend/src/App.jsx
import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import StudentDashboard from './pages/StudentDashboard';
import FacultyDashboard from './pages/FacultyDashboard'; 
import LeaderDashboard from './pages/LeaderDashboard';
import SelectPortal from './pages/SelectPortal';
import ProtectedRoute from './components/ProtectedRoute';
import useAuthStore from './store/authStore';

// Smart redirect for already-authenticated users arriving at /login
const AuthGate = ({ children }) => {
  const { user, isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  if (isAuthenticated && user) {
    const userRole = user.role ? String(user.role).trim().toLowerCase() : '';
    if (userRole === 'faculty') return <Navigate to="/faculty-dashboard" replace />;
    if (userRole === 'club_leader') return <Navigate to="/select-portal" replace />;
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

function App() {
  const checkSession = useAuthStore((state) => state.checkSession);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  return (
    <BrowserRouter>
      <Routes>
        {/* Login page — redirects to correct dashboard if already authenticated */}
        <Route path="/login" element={<AuthGate><Login /></AuthGate>} />

        {/* Secure Multi-Tier Access Matrix Guardrails Routing Map */}
        <Route 
          path="/dashboard" 
          element={
            <ProtectedRoute allowedRoles={['student', 'club_leader']}>
              <StudentDashboard />
            </ProtectedRoute>
          } 
        />
        
        <Route 
          path="/leader-dashboard" 
          element={
            <ProtectedRoute allowedRoles={['club_leader']}>
              <LeaderDashboard />
            </ProtectedRoute>
          } 
        />

        <Route 
          path="/select-portal" 
          element={
            <ProtectedRoute allowedRoles={['club_leader']}>
              <SelectPortal />
            </ProtectedRoute>
          } 
        />

        <Route 
          path="/faculty-dashboard" 
          element={
            <ProtectedRoute allowedRoles={['faculty']}>
              <FacultyDashboard />
            </ProtectedRoute>
          } 
        />

        {/* Fallback Catch-All: Redirect unknown paths to login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;