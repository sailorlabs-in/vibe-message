import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import type { User } from '@/types';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { getCurrentUser, logoutUser } from '@/store/slices/authSlice';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const dispatch = useAppDispatch();
  const { user, loading, token } = useAppSelector((state) => state.auth);

  // Check for existing token on mount and fetch user data
  useEffect(() => {
    if (token && !user) {
      dispatch(getCurrentUser());
    }
  }, [dispatch, token, user]);

  const logout = useCallback(() => {
    dispatch(logoutUser());
    window.location.href = '/';
  }, [dispatch]);

  const refreshUser = useCallback(async () => {
    await dispatch(getCurrentUser());
  }, [dispatch]);

  const value = useMemo(
    () => ({ user, loading, logout, refreshUser }),
    [user, loading, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
