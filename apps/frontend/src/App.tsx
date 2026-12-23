import React from 'react';
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { SystemProvider } from '@/context/SystemContext';
import { NotificationProvider } from '@/features/notifications/context/NotificationContext';
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { MarketingLayout } from '@/components/layout/MarketingLayout';
import { AppLayout } from '@/components/layout/AppLayout';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { ScrollToTop } from '@/components/layout/RouteHelpers';

import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/LoginPage';
import SignupPage from '@/pages/SignupPage';
import DocsPage from '@/pages/DocsPage';
import DocRedirectPage from '@/pages/DocRedirectPage';
import LicensePage from '@/pages/LicensePage';
import TermsOfServicePage from '@/pages/TermsOfServicePage';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/ResetPasswordPage';
import VerifyEmailPage from '@/pages/VerifyEmailPage';
import PendingPage from '@/pages/PendingPage';
import DashboardPage from '@/pages/DashboardPage';
import AppsPage from '@/pages/AppsPage';
import AppDetailsPage from '@/pages/AppDetailsPage';
import CronJobsPage from '@/pages/CronJobsPage';
import ProfilePage from '@/pages/ProfilePage';
import UsersPage from '@/pages/UsersPage';
import NotFoundPage from '@/pages/NotFoundPage';

const AppRoutes: React.FC = () => (
  <BrowserRouter>
    <ScrollToTop />
    <Routes>
      {/* Public marketing pages */}
      <Route element={<MarketingLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="/license" element={<LicensePage />} />
        <Route path="/terms-of-service" element={<TermsOfServicePage />} />
      </Route>
      <Route path="/doc" element={<DocRedirectPage />} />

      {/* Auth screens */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route
          path="/pending"
          element={
            <ProtectedRoute>
              <PendingPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Signed-in, approved users */}
      <Route
        element={
          <ProtectedRoute requireApproved>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/apps/:id" element={<AppDetailsPage />} />
        <Route path="/cron-jobs" element={<CronJobsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route
          path="/super/users"
          element={
            <ProtectedRoute requireSuperAdmin>
              <Outlet />
            </ProtectedRoute>
          }
        >
          <Route index element={<UsersPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  </BrowserRouter>
);

const App: React.FC = () => (
  <ThemeProvider>
    <SystemProvider>
      <AuthProvider>
        <NotificationProvider>
          <AppRoutes />
        </NotificationProvider>
      </AuthProvider>
    </SystemProvider>
  </ThemeProvider>
);

export default App;
