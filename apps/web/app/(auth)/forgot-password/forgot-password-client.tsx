'use client';

import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';
import { LogyMascot, type LogyMood } from '@/components/mascot/LogyMascot';

const FORGOT_PASSWORD_MUTATION = graphql(`
  mutation ForgotPassword($email: String!) {
    forgotPassword(email: $email)
  }
`);

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [hasError, setHasError] = useState(error === 'expired');
  const [forgotPassword, { loading }] = useMutation(FORGOT_PASSWORD_MUTATION);

  let mascotMood: LogyMood = 'idle';
  if (hasError) {
    mascotMood = 'error';
  } else if (loading) {
    mascotMood = 'thinking';
  } else if (isSubmitted) {
    mascotMood = 'happy';
  }

  const emailLookOffset = emailFocused
    ? {
        x: Math.min(1, Math.max(-1, (email.length - 12) / 14)),
        y: 0.35,
      }
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || loading) return;
    setHasError(false);

    try {
      await forgotPassword({ variables: { email } });
      setIsSubmitted(true);
      toast.success(
        "If an account exists for this email, you'll receive a reset link shortly.",
      );
    } catch (err: unknown) {
      setHasError(true);
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to request password reset. Try again later.';
      toast.error(message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="items-center text-center">
          <div className="mb-1 pt-2">
            <LogyMascot
              mood={mascotMood}
              size={76}
              lookAtOffset={emailLookOffset}
            />
          </div>
          <CardTitle className="text-3xl font-bold tracking-tight">
            Forgot Password
          </CardTitle>
          <CardDescription className="mt-4 text-muted-foreground">
            {error === 'expired'
              ? 'Your reset link has expired. Enter your email to request a new one.'
              : 'Enter your email address and we&apos;ll send you a link to reset your password.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isSubmitted ? (
            <div className="text-center space-y-4">
              <p className="text-sm font-medium">
                If an account exists for {email}, you&apos;ll receive a reset
                link shortly.
              </p>
              <p className="text-sm text-muted-foreground">
                Didn&apos;t receive it? Check your spam folder or{' '}
                <Button
                  variant="link"
                  onClick={() => setIsSubmitted(false)}
                  className="p-0 h-auto font-normal text-primary hover:underline"
                >
                  try again
                </Button>
                .
              </p>
            </div>
          ) : (
            <form className="space-y-6" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <Label htmlFor="email" className="sr-only">
                  Email address
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (hasError) setHasError(false);
                  }}
                  placeholder="Email address"
                  className="bg-background"
                />
              </div>

              <div className="space-y-4">
                <Button
                  type="submit"
                  disabled={loading || !email}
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
                  ) : (
                    'Send reset link'
                  )}
                </Button>
                <div className="text-center">
                  <Link
                    href="/login"
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Back to login
                  </Link>
                </div>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ForgotPasswordPageClient() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordContent />
    </Suspense>
  );
}
