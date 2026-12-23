import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { SystemProvider } from '@/context/SystemContext';
import { NotificationProvider } from '@/features/notifications/context/NotificationContext';
import { Header } from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { ScrollToTop } from '@/components/common/ScrollToTop';
import { AnimatedBackground } from '@/components/common/AnimatedBackground';

// Public pages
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

// Protected pages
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
    <AnimatedBackground />
    <div className="min-h-screen transition-colors duration-300 pt-[100px] relative z-0 w-full max-w-full">
      <Header />
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/docs" element={<DocsPage />} />
        <Route path="/doc" element={<DocRedirectPage />} />
        <Route path="/license" element={<LicensePage />} />
        <Route path="/terms-of-service" element={<TermsOfServicePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />

        {/* Protected routes */}
        <Route path="/pending" element={<PendingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/apps/:id" element={<AppDetailsPage />} />
        <Route path="/cron-jobs" element={<CronJobsPage />} />
        <Route path="/profile" element={<ProfilePage />} />

        {/* Super admin routes */}
        <Route path="/super/users" element={<UsersPage />} />

        {/* Catch all */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
    <Footer />
  </BrowserRouter>
);

const App: React.FC = () => {
  return (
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
};

export default App;
