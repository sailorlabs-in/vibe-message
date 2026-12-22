import { ExternalRedirect } from '@/components/common/ExternalRedirect';
import { ORIGINAL_DOCS_URL } from '@/constants/config';

export default function DocRedirectPage() {
  return <ExternalRedirect url={ORIGINAL_DOCS_URL} label="documentation" />;
}
