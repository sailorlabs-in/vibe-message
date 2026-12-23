import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RiLogoutBoxRLine, RiMailSendLine } from '@remixicon/react';
import { Badge, Button } from '@/components/ui';
import { useSystem } from '@/context/SystemContext';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { logoutUser } from '@/store/slices/authSlice';
import { getApiErrorMessage, isCancelledError, useResendVerificationMutation } from '@/store/api';
import { AuthHeader } from '@/features/auth/components/AuthHeader';
import { SuccessMark } from '@/features/auth/components/SuccessMark';
import { useAuthEntrance } from '@/features/auth/hooks/useAuthMotion';
import { SignOutDialog } from '@/components/system/SignOutDialog';

const RESENT_COOLDOWN_MS = 5000;

/**
 * Where signed-in users land when their account cannot use the dashboard yet: waiting for
 * email verification or admin approval, or banned. Also catches users whose stored session
 * predates their approval (status lives in the session token, so they must sign in again).
 */
export const Pending: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const { hideEmailVerification } = useSystem();

  const [resendVerification, { isLoading: resending }] = useResendVerificationMutation();
  const [resent, setResent] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const resentTimer = useRef<number>();

  const isApproved = !!user && (user.status === 'APPROVED' || user.role === 'SUPER_ADMIN');
  const view =
    user?.status === 'BANNED'
      ? 'banned'
      : isApproved
        ? 'approved'
        : hideEmailVerification
          ? 'approval'
          : 'verify';
  const screenRef = useAuthEntrance(view);

  useEffect(() => () => window.clearTimeout(resentTimer.current), []);

  const signOut = async () => {
    await dispatch(logoutUser());
    navigate('/login', { replace: true });
  };

  const handleResend = async () => {
    if (!user?.email) {
      return;
    }
    try {
      await resendVerification({ email: user.email }).unwrap();
      setResent(true);
      toast.success('Verification email sent');
      window.clearTimeout(resentTimer.current);
      resentTimer.current = window.setTimeout(() => setResent(false), RESENT_COOLDOWN_MS);
    } catch (err: unknown) {
      if (!isCancelledError(err)) {
        toast.error(getApiErrorMessage(err, 'Could not send the verification email. Try again.'));
      }
    }
  };

  const signOutButton = (variant: 'secondary' | 'ghost', label = 'Sign out') => (
    <>
      <Button
        variant={variant}
        size="lg"
        icon={<RiLogoutBoxRLine size={18} />}
        onClick={() => setConfirmSignOut(true)}
      >
        {label}
      </Button>
      <SignOutDialog
        open={confirmSignOut}
        onClose={() => setConfirmSignOut(false)}
        onConfirm={signOut}
      />
    </>
  );

  if (view === 'banned') {
    return (
      <div ref={screenRef}>
        <Badge tone="bad" dot className="mb-4">
          Banned
        </Badge>
        <AuthHeader title="This account is suspended">
          An administrator suspended <Email value={user?.email} />. You cannot open the dashboard or
          send notifications. If you think this is a mistake, contact the administrator.
        </AuthHeader>
        {signOutButton('secondary')}
      </div>
    );
  }

  if (view === 'approved') {
    return (
      <div ref={screenRef}>
        <SuccessMark />
        <AuthHeader title="Your account is approved">
          Sign in again to open your dashboard. Your current session was created before the
          approval.
        </AuthHeader>
        <Button size="lg" className="w-full" onClick={signOut}>
          Sign in again
        </Button>
      </div>
    );
  }

  if (view === 'approval') {
    return (
      <div ref={screenRef}>
        <Badge tone="signal" dot className="mb-4">
          Pending approval
        </Badge>
        <AuthHeader title="Waiting for approval">
          An administrator reviews new accounts. We will let you know at{' '}
          <Email value={user?.email} /> once yours is approved. Then sign in again.
        </AuthHeader>
        {signOutButton('secondary')}
      </div>
    );
  }

  return (
    <div ref={screenRef}>
      <Badge tone="signal" dot className="mb-4">
        Pending verification
      </Badge>
      <AuthHeader title="Verify your email">
        We sent a verification link to <Email value={user?.email} />. Open it to activate your
        account.
      </AuthHeader>

      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          className="w-full"
          icon={<RiMailSendLine size={18} />}
          loading={resending}
          disabled={resent}
          onClick={handleResend}
        >
          {resent ? 'Email sent' : 'Resend verification email'}
        </Button>
        {signOutButton('ghost')}
      </div>

      <p className="mt-8 text-sm text-ink-muted">
        Already verified? Sign out, then sign in again to open your dashboard. No email? Check your
        spam folder before resending.
      </p>
    </div>
  );
};

const Email: React.FC<{ value?: string }> = ({ value }) =>
  value ? (
    <strong className="break-all font-semibold text-ink">{value}</strong>
  ) : (
    <>your email address</>
  );
