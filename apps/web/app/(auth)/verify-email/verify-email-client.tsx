'use client';

import { useSession } from '@/lib/auth-client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';
import { Suspense } from 'react';

const RESEND_VERIFICATION_MUTATION = graphql(`
  mutation ResendVerificationEmailPage {
    resendVerificationEmail
  }
`);

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Loader2, Mail } from 'lucide-react';

function VerifyEmailContent() {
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
      const callbackURL = searchParams.get('callbackURL') || '/workspace';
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
          const callbackURL = searchParams.get('callbackURL') || '/workspace';
          router.replace(
            `${callbackURL}${callbackURL.includes('?') ? '&' : '?'}verified=true`,
          );
        } catch (err: unknown) {
          const message =
            err instanceof Error
              ? err.message
              : 'Verification failed. The link may have expired.';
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
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to send verification email. Try again later.';
      toast.error(message);
    }
  };

  if (isPending || verifying)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2
            className="h-8 w-8 animate-spin text-primary"
            aria-hidden="true"
          />
          <p className="text-muted-foreground">
            {verifying ? 'Verifying your email...' : 'Loading...'}
          </p>
        </div>
      </div>
    );
  if (!session?.user) return null; // Let middleware handle redirect to login

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Mail className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-3xl font-bold tracking-tight">
            Verify your email
          </CardTitle>
          <CardDescription className="mt-4 text-muted-foreground">
            {error === 'expired'
              ? 'This link has expired. Request a new one.'
              : `Check your inbox — we sent a verification link to ${session.user.email}.`}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button
            onClick={handleResend}
            disabled={countdown > 0 || loading}
            className="w-full"
          >
            {loading ? (
              <>
                <Loader2
                  className="mr-2 h-4 w-4 animate-spin"
                  aria-hidden="true"
                />
                Sending...
              </>
            ) : countdown > 0 ? (
              `Resend in ${countdown}s`
            ) : (
              'Resend email'
            )}
          </Button>
          <div className="text-center">
            <Button
              variant="link"
              onClick={() => router.push('/login')}
              className="text-sm font-medium text-primary hover:underline"
            >
              Back to login
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function VerifyEmailPageClient() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
