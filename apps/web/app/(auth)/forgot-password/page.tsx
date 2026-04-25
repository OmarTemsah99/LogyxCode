'use client';

import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import Link from 'next/link';

const FORGOT_PASSWORD_MUTATION = graphql(`
  mutation ForgotPassword($email: String!) {
    forgotPassword(email: $email)
  }
`);

export default function ForgotPasswordPage() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [forgotPassword, { loading }] = useMutation(FORGOT_PASSWORD_MUTATION);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || loading) return;

    try {
      await forgotPassword({ variables: { email } });
      setIsSubmitted(true);
      toast.success(
        "If an account exists for this email, you'll receive a reset link shortly.",
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to request password reset. Try again later.';
      toast.error(message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md space-y-8 bg-card p-8 rounded-xl border shadow-sm">
        <div className="text-center">
          <h2 className="mt-6 text-3xl font-bold tracking-tight">
            Forgot Password
          </h2>
          <p className="mt-4 text-muted-foreground">
            {error === 'expired'
              ? 'Your reset link has expired. Enter your email to request a new one.'
              : "Enter your email address and we&apos;ll send you a link to reset your password."}
          </p>
        </div>

        {isSubmitted ? (
          <div className="text-center space-y-4">
            <p className="text-sm font-medium">
              If an account exists for {email}, you&apos;ll receive a reset link
              shortly.
            </p>
            <p className="text-sm text-muted-foreground">
              Didn&apos;t receive it? Check your spam folder or{' '}
              <button
                onClick={() => setIsSubmitted(false)}
                className="text-primary hover:underline"
              >
                try again
              </button>
              .
            </p>
          </div>
        ) : (
          <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="sr-only">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="relative block w-full appearance-none rounded-md border px-3 py-2 text-foreground placeholder-muted-foreground focus:z-10 focus:border-primary focus:outline-none focus:ring-primary sm:text-sm bg-background"
                placeholder="Email address"
              />
            </div>

            <div>
              <button
                type="submit"
                disabled={loading || !email}
                className="group relative flex w-full justify-center rounded-md border border-transparent bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Sending...' : 'Send reset link'}
              </button>
            </div>
            <div className="text-center">
              <Link
                href="/login"
                className="text-sm font-medium text-primary hover:underline"
              >
                Back to login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
