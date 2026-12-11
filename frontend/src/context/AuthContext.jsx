import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiService, setAccessToken, getAccessToken, setOnAuthExpired } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  // Register auth expired listener to clear state when refresh fails
  useEffect(() => {
    setOnAuthExpired(() => {
      setCurrentUser(null);
      setAccessToken(null);
    });
  }, []);

  // Restore session upon page load using HttpOnly refresh cookie
  const restoreSession = useCallback(async () => {
    setIsLoadingAuth(true);
    setAuthError(null);
    try {
      const res = await apiService.refreshSession();
      if (res?.data?.user) {
        setCurrentUser(res.data.user);
      } else {
        setCurrentUser(null);
        setAccessToken(null);
      }
    } catch {
      // Refresh cookie absent or expired; user starts unauthenticated
      setCurrentUser(null);
      setAccessToken(null);
    } finally {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = async (username, password) => {
    setAuthError(null);
    const res = await apiService.login(username, password);
    if (res?.data?.user) {
      setCurrentUser(res.data.user);
    }
    return res;
  };

  const logout = async () => {
    try {
      await apiService.logout();
    } finally {
      setCurrentUser(null);
      setAccessToken(null);
      setAuthError(null);
    }
  };

  const changePassword = async (currentPassword, newPassword, confirmPassword) => {
    const res = await apiService.changePassword(currentPassword, newPassword, confirmPassword);
    if (res?.data?.user) {
      setCurrentUser(res.data.user);
    }
    return res;
  };

  const hasRole = useCallback((roleName) => {
    if (!currentUser?.roles) return false;
    return currentUser.roles.includes(roleName);
  }, [currentUser]);

  const isSuperAdmin = useCallback(() => {
    return hasRole('ROLE_ADMIN');
  }, [hasRole]);

  const isDoctor = useCallback(() => {
    return hasRole('ROLE_DOCTOR');
  }, [hasRole]);

  const isHospital = useCallback(() => {
    return hasRole('ROLE_HOSPITAL');
  }, [hasRole]);

  const isDonor = useCallback(() => {
    return hasRole('ROLE_DONOR');
  }, [hasRole]);

  const value = {
    currentUser,
    isLoadingAuth,
    authError,
    setAuthError,
    login,
    logout,
    restoreSession,
    changePassword,
    hasRole,
    isSuperAdmin,
    isDoctor,
    isHospital,
    isDonor,
    isAuthenticated: Boolean(currentUser && getAccessToken()),
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
