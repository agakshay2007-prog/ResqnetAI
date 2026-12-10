import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/client';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);
const USER_PROFILE_KEY = 'resqnet_user_profile';

function readCachedUserProfile() {
  try {
    const raw = localStorage.getItem(USER_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedUserProfile(user) {
  try {
    if (!user) {
      localStorage.removeItem(USER_PROFILE_KEY);
      return;
    }
    // Store only minimal non-sensitive UI identity (never tokens or passwords)
    const minimal = {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone || '',
      location: user.location || '',
      assignedWarehouse: user.assignedWarehouse || null
    };
    localStorage.setItem(USER_PROFILE_KEY, JSON.stringify(minimal));
  } catch {
    // Ignore storage quota errors
  }
}

export function AuthProvider({ children }) {
  const { addToast } = useToast();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isOfflineSession, setIsOfflineSession] = useState(false);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem('resqnet_token');
    if (!token) {
      writeCachedUserProfile(null);
      setUser(null);
      setIsOfflineSession(false);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      writeCachedUserProfile(data.user);
      setUser(data.user);
      setIsOfflineSession(false);
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        localStorage.removeItem('resqnet_token');
        writeCachedUserProfile(null);
        setUser(null);
        setIsOfflineSession(false);
      } else {
        // Network offline during refresh: keep cached UI identity so user can manage local offline drafts
        const cached = readCachedUserProfile();
        if (cached) {
          setUser(cached);
          setIsOfflineSession(true);
        } else {
          setUser(null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    const handleUnauthorized = () => {
      writeCachedUserProfile(null);
      setIsOfflineSession(false);
      setUser((prev) => {
        if (prev) {
          addToast('Session expired or unauthorized. Please sign in again.', 'warning');
        }
        return null;
      });
    };
    window.addEventListener('resqnet:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('resqnet:unauthorized', handleUnauthorized);
  }, [addToast]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('resqnet_token', data.token);
    writeCachedUserProfile(data.user);
    setUser(data.user);
    setIsOfflineSession(false);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('resqnet_token', data.token);
    writeCachedUserProfile(data.user);
    setUser(data.user);
    setIsOfflineSession(false);
    return data.user;
  };

  const updateProfile = async (payload) => {
    const { data } = await api.patch('/auth/me', payload);
    writeCachedUserProfile(data.user);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('resqnet_token');
    writeCachedUserProfile(null);
    setIsOfflineSession(false);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isOfflineSession,
        login,
        register,
        updateProfile,
        logout,
        refreshUser: loadUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
