import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../api/auth';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('vietual_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch (e) {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Đồng bộ thông tin profile mới nhất nếu đã có token
    const syncProfile = async () => {
      if (authAPI.isAuthenticated()) {
        try {
          const profile = await authAPI.getProfile();
          if (profile && profile.username) {
            setUser(profile);
            localStorage.setItem('vietual_user', JSON.stringify(profile));
          }
        } catch (err) {
          if (err.response?.status === 401) {
            logout();
          }
        }
      }
    };
    syncProfile();

    // Listen to token expiration / logout events
    const handleAuthChange = () => {
      const savedUser = localStorage.getItem('vietual_user');
      setUser(savedUser ? JSON.parse(savedUser) : null);
    };
    window.addEventListener('auth_state_changed', handleAuthChange);
    return () => window.removeEventListener('auth_state_changed', handleAuthChange);
  }, []);

  const login = async (param1, param2) => {
    // If called directly with user and tokens: login(userObj, tokensObj)
    if (typeof param1 === 'object' && param1 && param1.id && !param1.identifier && !param1.password) {
      setUser(param1);
      localStorage.setItem('vietual_user', JSON.stringify(param1));
      if (param2?.access) {
        localStorage.setItem('vietual_access_token', param2.access);
      }
      if (param2?.refresh) {
        localStorage.setItem('vietual_refresh_token', param2.refresh);
      }
      return param1;
    }

    const res = await authAPI.login(param1, param2);
    if (res.user) {
      setUser(res.user);
      localStorage.setItem('vietual_user', JSON.stringify(res.user));
    }
    return res.user;
  };

  const register = async (userData) => {
    return await authAPI.register(userData);
  };

  const logout = () => {
    authAPI.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
