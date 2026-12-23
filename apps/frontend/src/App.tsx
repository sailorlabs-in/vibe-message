import React, { Suspense, lazy } from 'react';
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
import { LoadingBlock } from '@/components/ui';

const LandingPage = lazy(() => import('@/pages/LandingPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const SignupPage = lazy(() => import('@/pages/SignupPage'));
const DocsPage = lazy(() => import('@/pages/DocsPage'));
const DocRedirectPage = lazy(() => import('@/pages/DocRedirectPage'));
const LicensePage = lazy(() => import('@/pages/LicensePage'));
const TermsOfServicePage = lazy(() => import('@/pages/TermsOfServicePage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/pages/VerifyEmailPage'));
const PendingPage = lazy(() => import('@/pages/PendingPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const AppsPage = lazy(() => import('@/pages/AppsPage'));
const AppDetailsPage = lazy(() => import('@/pages/AppDetailsPage'));
const CronJobsPage = lazy(() => import('@/pages/CronJobsPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const UsersPage = lazy(() => import('@/pages/UsersPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

const AppRoutes: React.FC = () => (
  <BrowserRouter>
    <ScrollToTop />
    <Suspense
      fallback={<LoadingBlock className="min-h-screen" size="lg" label="Loading Vibe Message" />}
    >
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
    </Suspense>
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
