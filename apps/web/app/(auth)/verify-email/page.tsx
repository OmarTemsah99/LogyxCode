'use client';

import { useSession } from '@/lib/auth-client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';

const RESEND_VERIFICATION_MUTATION = graphql(`
  mutation ResendVerificationEmailPage {
    resendVerificationEmail
  }
`);

export default function VerifyEmailPage() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  const [countdown, setCountdown] = useState(error === 'expired' ? 0 : 60);
  const [resendVerification, { loading }] = useMutation(
    RESEND_VERIFICATION_MUTATION,
  );
  const [verifying, setVerifying] = useState(!!searchParams.get('token'));
  const token = searchParams.get('token');

  useEffect(() => {
    if (!isPending && session?.user?.emailVerified) {
      const callbackURL = searchParams.get('callbackURL') || '/dashboard';
      router.replace(callbackURL);
    }
  }, [isPending, session, router, searchParams]);

  useEffect(() => {
    async function verify() {
      if (token) {
        try {
          await authClient.verifyEmail({
            query: {
              token: token,
            },
          });
          toast.success('Email verified successfully!');
          const callbackURL = searchParams.get('callbackURL') || '/dashboard';
          router.replace(
            `${callbackURL}${callbackURL.includes('?') ? '&' : '?'}verified=true`,
          );
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Verification failed. The link may have expired.';
          toast.error(message);
          setVerifying(false);
        }
      }
    }
    verify();
  }, [token, router, searchParams]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleResend = async () => {
    if (countdown > 0 || loading) return;

    try {
      await resendVerification();
      toast.success('Verification email sent!');
      setCountdown(60);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send verification email. Try again later.';
      toast.error(message);
    }
  };

  if (isPending || verifying)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          <p className="text-muted-foreground">
            {verifying ? 'Verifying your email...' : 'Loading...'}
          </p>
        </div>
      </div>
    );
  if (!session?.user) return null; // Let middleware handle redirect to login

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-8 text-center bg-card p-8 rounded-xl border shadow-sm">
        <div>
          <h2 className="mt-6 text-3xl font-bold tracking-tight">
            Verify your email
          </h2>
          <p className="mt-4 text-muted-foreground">
            {error === 'expired'
              ? 'This link has expired. Request a new one.'
              : `Check your inbox — we sent a verification link to ${session.user.email}.`}
          </p>
        </div>

        <div className="pt-4">
          <button
            onClick={handleResend}
            disabled={countdown > 0 || loading}
            className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-primary-foreground bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading
              ? 'Sending...'
              : countdown > 0
                ? `Resend in ${countdown}s`
                : 'Resend email'}
          </button>
        </div>
      </div>
    </div>
  );
}
