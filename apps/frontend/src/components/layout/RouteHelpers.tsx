import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Scrolls to the top on route change (keeps #hash links working). */
export const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
};

/** Replaces the current location with an external URL (used by self-hosted instances). */
export const ExternalRedirect: React.FC<{ url: string; label: string }> = ({ url, label }) => {
  useEffect(() => {
    window.location.replace(url);
  }, [url]);
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-sm text-ink-muted">
      Opening the hosted {label}…
    </div>
  );
};
