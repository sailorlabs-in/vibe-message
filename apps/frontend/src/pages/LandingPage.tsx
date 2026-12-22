import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import { Landing } from '@/features/landing/components/Landing';

/** Self-hosted instances have no marketing page: send visitors to the dashboard or login. */
export default function LandingPage() {
  const { isSelfHosted } = useSystem();
  const { user } = useAuth();
  if (isSelfHosted) {
    return <Navigate to={user ? '/dashboard' : '/login'} replace />;
  }
  return <Landing />;
}
