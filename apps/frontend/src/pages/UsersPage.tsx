import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { Users } from '@/features/admin/components/Users';

export default function UsersPage() {
  return (
    <ProtectedRoute requireApproved>
      <Users />
    </ProtectedRoute>
  );
}
