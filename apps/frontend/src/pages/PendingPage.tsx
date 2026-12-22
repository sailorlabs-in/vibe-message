import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { Pending } from '@/features/admin/components/Pending';

export default function PendingPage() {
  return (
    <ProtectedRoute>
      <Pending />
    </ProtectedRoute>
  );
}
