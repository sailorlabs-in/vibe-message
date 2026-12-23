import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { useGetPublicSettingsQuery, type PublicSystemSettings } from '@/store/api';

interface SystemContextType {
  settings: PublicSystemSettings | null;
  isSelfHosted: boolean;
  hideForgotPassword: boolean;
  hideEmailVerification: boolean;
  loading: boolean;
}

const SystemContext = createContext<SystemContextType>({
  settings: null,
  isSelfHosted: false,
  hideForgotPassword: false,
  hideEmailVerification: false,
  loading: true,
});

const SELF_HOSTED_KEY = 'is_self_hosted';

/**
 * Warm start: the last known `is_self_hosted` flag, so a self-hosted install paints teal
 * and hides cloud-only UI before the settings request answers.
 */
function readWarmStart(): PublicSystemSettings | null {
  const cached = typeof window !== 'undefined' ? localStorage.getItem(SELF_HOSTED_KEY) : null;
  if (cached === null) {
    return null;
  }
  return {
    is_self_hosted: cached === 'true',
    hide_forgot_password: false,
    hide_email_verification: false,
  };
}

/**
 * Public install settings (`GET /system/public-settings`, decrypted, cached 10 minutes by
 * RTK Query). Until they load, the last known self-hosted flag from localStorage is used.
 * Keeps the `self-hosted` class on <html> in sync.
 */
export const SystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data, isError, error } = useGetPublicSettingsQuery();
  // Last settings we trust: the warm start, then every successful response. Survives the
  // API cache reset on login/logout, so the flags never flicker back to their defaults.
  const [known, setKnown] = useState<PublicSystemSettings | null>(readWarmStart);
  // `loading` means "first answer not in yet"; later refetches do not flip it back.
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!data) {
      return;
    }
    setKnown(data);
    setSettled(true);
    localStorage.setItem(SELF_HOSTED_KEY, String(data.is_self_hosted));
  }, [data]);

  useEffect(() => {
    if (isError) {
      setSettled(true);
      console.error('Failed to load public system settings:', error);
    }
  }, [isError, error]);

  const settings = data ?? known;
  const isSelfHosted = settings?.is_self_hosted ?? false;

  // Before paint, so the accent colour never flashes the wrong theme.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('self-hosted', isSelfHosted);
  }, [isSelfHosted]);

  const value = useMemo<SystemContextType>(
    () => ({
      settings,
      isSelfHosted,
      hideForgotPassword: settings?.hide_forgot_password ?? false,
      hideEmailVerification: settings?.hide_email_verification ?? false,
      loading: !settled && !data && !isError,
    }),
    [settings, isSelfHosted, settled, data, isError]
  );

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
};

export const useSystem = () => useContext(SystemContext);
