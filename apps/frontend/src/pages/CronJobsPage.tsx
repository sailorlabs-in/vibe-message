import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute';
import { CronJobs } from '@/features/cron-jobs/components/CronJobs';

export default function CronJobsPage() {
  return (
    <ProtectedRoute requireApproved>
      <CronJobs />
    </ProtectedRoute>
  );
}
