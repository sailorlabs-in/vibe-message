import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { Dashboard } from '@/features/dashboard/components/Dashboard';

export default function DashboardPage() {
  return (
    <ProtectedRoute requireApproved>
      <Dashboard />
    </ProtectedRoute>
  );
}
