'use client';

import { useState, useEffect } from 'react';
import { useMutation } from '@apollo/client/react';
import { graphql } from '@/src/gql';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

const RESEND_VERIFICATION_MUTATION = graphql(`
  mutation ResendVerificationEmailInNotice {
    resendVerificationEmail
  }
`);

export function VerificationNotice({ email }: { email: string }) {
  const [countdown, setCountdown] = useState(0);
  const [resendVerification, { loading }] = useMutation(
    RESEND_VERIFICATION_MUTATION,
  );

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleResend = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (countdown > 0 || loading) return;

    try {
      await resendVerification();
      toast.success(`Verification email sent to ${email}`);
      setCountdown(60);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to send verification email. Try again later.';
      toast.error(message);
    }
  };

  return (
    <div className="flex flex-col gap-2 p-2 bg-yellow-500/10 border border-yellow-500/20 rounded-md">
      <div className="flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 text-yellow-600 dark:text-yellow-400 mt-0.5 shrink-0" />
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-yellow-800 dark:text-yellow-200 leading-tight">
            Email not verified
          </p>
          <p className="text-[10px] text-yellow-700/80 dark:text-yellow-300/80 leading-tight">
            Please verify your email to unlock all features.
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={handleResend}
        disabled={countdown > 0 || loading}
        className="h-7 text-[10px] bg-yellow-500/10 border-yellow-500/20 hover:bg-yellow-500/20 text-yellow-800 dark:text-yellow-200"
      >
        {loading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : null}
        {countdown > 0
          ? `Resend in ${countdown}s`
          : 'Resend Verification Email'}
      </Button>
    </div>
  );
}
