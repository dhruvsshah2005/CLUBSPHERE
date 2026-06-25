// frontend/src/store/authStore.js
import { create } from 'zustand';
import api from '../api';

const tokenExists = typeof window !== 'undefined' && !!localStorage.getItem('jwt');

const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: tokenExists, // Holds routing execution loops until handshake settles if token exists
  error: null,

  // 1. Unified Action: Login Handler
  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token } = response.data;
      if (token) {
        localStorage.setItem('jwt', token);
      }
      set({ 
        user: response.data.data.user, 
        isAuthenticated: true, 
        isLoading: false 
      });
      return response.data.data.user;
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Login operational failure.';
      set({ error: errMsg, isLoading: false, isAuthenticated: false });
      throw new Error(errMsg);
    }
  },

  // 2. Unified Action: Signup Handler
  signup: async (name, email, password, role) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.post('/auth/signup', { 
        name, 
        email, 
        password, 
        role,
        interests: [],
        skills: []
      });
      const { token } = response.data;
      if (token) {
        localStorage.setItem('jwt', token);
      }
      set({ 
        user: response.data.data.user, 
        isAuthenticated: true, 
        isLoading: false 
      });
      return response.data.data.user;
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Registration operational failure.';
      set({ error: errMsg, isLoading: false, isAuthenticated: false });
      throw new Error(errMsg);
    }
  },

  // 3. Unified Action: Logout Handler
  logout: async () => {
    set({ isLoading: true });
    try {
      await api.get('/auth/logout');
    } catch (err) {
      console.error('Session clearance exception anomaly:', err);
    } finally {
      localStorage.removeItem('jwt');
      set({ user: null, isAuthenticated: false, isLoading: false, error: null });
    }
  },

  // 4. Unified Action: Session Persistence Checker
  checkSession: async () => {
    const token = localStorage.getItem('jwt');
    if (!token) {
      set({ user: null, isAuthenticated: false, isLoading: false });
      return;
    }
    set({ isLoading: true });
    try {
      const response = await api.get('/auth/me'); 
      set({ user: response.data.data.user, isAuthenticated: true, isLoading: false });
    } catch (err) {
      // Only clear token if the server explicitly rejects it with a 401 Unauthorized status.
      // This protects the user session from transient network errors, backend downtime, or 5xx issues.
      if (err.response && err.response.status === 401) {
        localStorage.removeItem('jwt');
      }
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  }
}));

export { useAuthStore };
export default useAuthStore;