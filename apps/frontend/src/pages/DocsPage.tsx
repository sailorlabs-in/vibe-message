import { ExternalRedirect } from '@/components/common/ExternalRedirect';
import { ORIGINAL_DOCS_URL } from '@/constants/config';
import { useSystem } from '@/context/SystemContext';
import { Docs } from '@/features/docs/components/Docs';

/** Self-hosted instances redirect to the hosted page instead of rendering it. */
export default function DocsPage() {
  const { isSelfHosted } = useSystem();
  return isSelfHosted ? (
    <ExternalRedirect url={ORIGINAL_DOCS_URL} label="documentation" />
  ) : (
    <Docs />
  );
}
