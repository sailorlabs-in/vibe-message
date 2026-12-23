import { ExternalRedirect } from '@/components/common/ExternalRedirect';
import { ORIGINAL_TERMS_URL } from '@/constants/config';
import { useSystem } from '@/context/SystemContext';
import { TermsOfService } from '@/features/legal/components/TermsOfService';

/** Self-hosted instances redirect to the hosted page instead of rendering it. */
export default function TermsOfServicePage() {
  const { isSelfHosted } = useSystem();
  return isSelfHosted ? (
    <ExternalRedirect url={ORIGINAL_TERMS_URL} label="Terms of Service" />
  ) : (
    <TermsOfService />
  );
}
