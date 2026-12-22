import { ExternalRedirect } from '@/components/common/ExternalRedirect';
import { ORIGINAL_LICENSE_URL } from '@/constants/config';
import { useSystem } from '@/context/SystemContext';
import { License } from '@/features/legal/components/License';

/** Self-hosted instances redirect to the hosted page instead of rendering it. */
export default function LicensePage() {
  const { isSelfHosted } = useSystem();
  return isSelfHosted ? (
    <ExternalRedirect url={ORIGINAL_LICENSE_URL} label="License Agreement" />
  ) : (
    <License />
  );
}
