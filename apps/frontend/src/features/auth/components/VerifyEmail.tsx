import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RiCheckboxCircleLine } from '@remixicon/react';
import { ButtonLink, Callout, Spinner } from '@/components/ui';
import { useAppDispatch } from '@/store/store';
import { logoutUser } from '@/store/slices/authSlice';
import ApiRequest from '@/utils/ApiRequest';
import { AuthHeader } from './AuthHeader';
import { useSwapFade } from '@/features/auth/hooks/useAuthMotion';
import { apiErrorMessage } from '@/features/auth/utils/authForm';

type VerifyStatus = 'checking' | 'verified' | 'failed';

export const VerifyEmail: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const dispatch = useAppDispatch();

  const [status, setStatus] = useState<VerifyStatus>(token ? 'checking' : 'failed');
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This link is missing its verification token. Open the full link from the email.'
  );
  const swapRef = useSwapFade(status);
  // Verification tokens are single-use: never send the same one twice.
  const sentFor = useRef<string | null>(null);

  useEffect(() => {
    if (!token || sentFor.current === token) {
      return;
    }
    sentFor.current = token;
    setStatus('checking');
    setErrorMessage('');

    ApiRequest('/auth/verify-email', 'post', { token }, false)
      .then(() => {
        // Account status lives in the JWT. Drop any session in this browser so the next
        // sign-in carries the approved status.
        if (localStorage.getItem('token')) {
          dispatch(logoutUser());
        }
        setStatus('verified');
      })
      .catch((err: unknown) => {
        setErrorMessage(apiErrorMessage(err, 'Verification failed. The link may have expired.'));
        setStatus('failed');
      });
  }, [token, dispatch]);

  return (
    <div ref={swapRef}>
      {status === 'checking' && (
        <>
          <AuthHeader title="Verifying your email">This takes a second.</AuthHeader>
          <div className="flex items-center gap-3 text-sm text-ink-muted">
            <Spinner size={18} label="Verifying your email" />
            <span>Checking your link…</span>
          </div>
        </>
      )}

      {status === 'verified' && (
        <>
          <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-panel bg-ok-soft text-ok">
            <RiCheckboxCircleLine size={22} aria-hidden />
          </span>
          <AuthHeader title="Email verified">
            Your account is active. Sign in to open your dashboard and create your first app.
          </AuthHeader>
          <ButtonLink to="/login" size="lg" className="w-full">
            Sign in
          </ButtonLink>
        </>
      )}

      {status === 'failed' && (
        <>
          <AuthHeader title="Could not verify your email">
            Sign in to send yourself a new verification link.
          </AuthHeader>
          <Callout tone="bad" className="mb-6">
            {errorMessage}
          </Callout>
          <ButtonLink to="/login" size="lg" className="w-full">
            Sign in
          </ButtonLink>
        </>
      )}
    </div>
  );
};
