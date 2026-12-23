import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import type { User } from '@/types';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { getCurrentUser, logoutUser, sessionEnded } from '@/store/slices/authSlice';
import { hasSessionHint, onSessionExpired } from '@/utils/session';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const dispatch = useAppDispatch();
  const { user, loading } = useAppSelector((state) => state.auth);
  const restored = useRef(false);

  // Restore the session on boot. The cookies are httpOnly, so only ask /auth/me when the
  // session hint says this browser signed in (anonymous visitors make no auth calls).
  useEffect(() => {
    if (restored.current) {
      return;
    }
    restored.current = true;
    if (hasSessionHint() && !user) {
      dispatch(getCurrentUser());
    }
  }, [dispatch, user]);

  // The axios instance announces a session the gateway refused to refresh. Clearing the user
  // lets ProtectedRoute send the user to /login; public pages stay where they are.
  useEffect(() => onSessionExpired(() => dispatch(sessionEnded())), [dispatch]);

  const logout = useCallback(async () => {
    await dispatch(logoutUser());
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
