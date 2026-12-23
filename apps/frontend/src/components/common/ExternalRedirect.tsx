import React from 'react';

interface ExternalRedirectProps {
  url: string;
  label: string;
}

/** Replaces the current location with an external URL (used by self-hosted instances). */
export const ExternalRedirect: React.FC<ExternalRedirectProps> = ({ url, label }) => {
  React.useEffect(() => {
    window.location.replace(url);
  }, [url]);
  return (
    <div className="min-h-[50vh] flex items-center justify-center text-sm text-theme-text-muted">
      Redirecting to {label}...
    </div>
  );
};
