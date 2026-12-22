import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { Apps } from '@/features/apps/components/Apps';

export default function AppsPage() {
  return (
    <ProtectedRoute requireApproved>
      <Apps />
    </ProtectedRoute>
  );
}
