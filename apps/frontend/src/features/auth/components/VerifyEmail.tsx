import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ButtonLink, Callout, DispatchLoader } from '@/components/ui';
import { useAppDispatch } from '@/store/store';
import { logoutUser } from '@/store/slices/authSlice';
import { hasSessionHint } from '@/utils/session';
import { getApiErrorMessage, useVerifyEmailMutation } from '@/store/api';
import { AuthHeader } from './AuthHeader';
import { SuccessMark } from './SuccessMark';
import { useAuthEntrance } from '@/features/auth/hooks/useAuthMotion';

type VerifyStatus = 'checking' | 'verified' | 'failed';

export const VerifyEmail: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const dispatch = useAppDispatch();
  const [verifyEmail] = useVerifyEmailMutation();

  const [status, setStatus] = useState<VerifyStatus>(token ? 'checking' : 'failed');
  const [errorMessage, setErrorMessage] = useState(
    token ? '' : 'This link is missing its verification token. Open the full link from the email.'
  );
  const screenRef = useAuthEntrance(status);
  // Verification tokens are single-use: never send the same one twice.
  const sentFor = useRef<string | null>(null);

  useEffect(() => {
    if (!token || sentFor.current === token) {
      return;
    }
    sentFor.current = token;
    setStatus('checking');
    setErrorMessage('');

    verifyEmail({ token })
      .unwrap()
      .then(() => {
        // Account status lives in the session token. Drop any session in this browser so the
        // next sign-in carries the approved status.
        if (hasSessionHint()) {
          dispatch(logoutUser());
        }
        setStatus('verified');
      })
      .catch((err: unknown) => {
        setErrorMessage(getApiErrorMessage(err, 'Verification failed. The link may have expired.'));
        setStatus('failed');
      });
  }, [token, dispatch, verifyEmail]);

  return (
    <div ref={screenRef}>
      {status === 'checking' && (
        <>
          <AuthHeader title="Verifying your email">This takes a second.</AuthHeader>
          <div className="flex flex-col items-start gap-3 text-sm text-ink-muted">
            <DispatchLoader size="sm" label="Verifying your email" />
            <span>Checking your link…</span>
          </div>
        </>
      )}

      {status === 'verified' && (
        <>
          <SuccessMark />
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
