import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { AppDetails } from '@/features/apps/components/AppDetails';

export default function AppDetailsPage() {
  return (
    <ProtectedRoute requireApproved>
      <AppDetails />
    </ProtectedRoute>
  );
}
