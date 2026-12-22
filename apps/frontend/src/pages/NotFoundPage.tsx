import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';

export default function NotFoundPage() {
  const { isSelfHosted } = useSystem();
  const { user } = useAuth();
  return <Navigate to={isSelfHosted ? (user ? '/dashboard' : '/login') : '/'} replace />;
}
