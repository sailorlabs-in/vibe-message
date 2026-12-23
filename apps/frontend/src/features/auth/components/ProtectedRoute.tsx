import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { LoadingBlock } from '@/components/ui';

interface ProtectedRouteProps {
  children: React.ReactNode;
  /** Send users who are not APPROVED (and not super admins) to /pending. */
  requireApproved?: boolean;
  /** Only super admins; everyone else goes to /dashboard. */
  requireSuperAdmin?: boolean;
}

/** Route guard. Keep this API stable: App.tsx and the layouts depend on it. */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireApproved = false,
  requireSuperAdmin = false,
}) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const hasToken = typeof window !== 'undefined' && !!localStorage.getItem('token');

  if (!user && (loading || hasToken)) {
    return <LoadingBlock label="Checking your session" className="min-h-screen" size="lg" />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requireApproved && user.status !== 'APPROVED' && user.role !== 'SUPER_ADMIN') {
    return <Navigate to="/pending" replace />;
  }

  if (requireSuperAdmin && user.role !== 'SUPER_ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};
