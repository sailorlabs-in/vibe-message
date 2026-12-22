import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import Profile from '@/features/profile/components/Profile';

export default function ProfilePage() {
  return (
    <ProtectedRoute requireApproved>
      <Profile />
    </ProtectedRoute>
  );
}
