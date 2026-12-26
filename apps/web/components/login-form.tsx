'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { IoLogoGithub, IoLogoGoogle } from 'react-icons/io5';
import { Loader2 } from 'lucide-react';
import { Eye, EyeOff } from 'lucide-react';
import { LogyMascot, type LogyMood } from '@/components/mascot/LogyMascot';

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [socialProviderLoading, setSocialProviderLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallbackURL = searchParams.get('callbackURL');
  const callbackURL = rawCallbackURL || '/workspace';
  const signupHref = rawCallbackURL
    ? `/signup?callbackURL=${encodeURIComponent(rawCallbackURL)}`
    : '/signup';
  const isBusy = loading || socialProviderLoading !== null;

  let mascotMood: LogyMood = 'idle';
  if (error) {
    mascotMood = 'error';
  } else if (loading || socialProviderLoading) {
    mascotMood = 'thinking';
  } else if (focusedField === 'password' || password.length > 0) {
    mascotMood = showPassword ? 'password-peek' : 'password-hidden';
  }

  const emailLookOffset =
    focusedField === 'email'
      ? {
          x: Math.min(1, Math.max(-1, (email.length - 12) / 14)),
          y: 0.35,
        }
      : null;

  const handleSocialLogin = async (provider: 'github' | 'google') => {
    setSocialProviderLoading(provider);
    setError(null);
    try {
      const result = await signIn.social({
        provider,
        callbackURL: typeof window !== 'undefined'
          ? `${window.location.origin}${callbackURL}`
          : `http://localhost:3001${callbackURL}`,
      });
      if (result.error) {
        setError(result.error.message || `Failed to login with ${provider}`);
      }
    } catch (err) {
      console.error(err);
      setError('An unexpected error occurred');
    } finally {
      setSocialProviderLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const result = await signIn.email({
        email,
        password,
      });

      if (result.error) {
        setError(result.error.message || 'Login failed');
      } else {
        router.push(callbackURL);
        router.refresh();
      }
    } catch (err) {
      console.error(err);
      setError('An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card>
        <CardHeader className="items-center text-center">
          <div className="mb-1 pt-2">
            <LogyMascot
              mood={mascotMood}
              size={76}
              lookAtOffset={emailLookOffset}
            />
          </div>
          <CardTitle>Login to your account</CardTitle>
          <CardDescription>
            Enter your email below to login to your account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email" className="font-bold">
                  Email
                </FieldLabel>
                <Input
                  id="email"
                  data-testid="login-email-input"
                  type="email"
                  autoComplete="email"
                  placeholder="m@example.com"
                  value={email}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="border-input rounded-md px-3 py-2"
                />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password" className="font-bold">
                    Password
                  </FieldLabel>
                  <a
                    href="/forgot-password"
                    className="ml-auto inline-block text-sm underline-offset-4 hover:text-primary hover:underline"
                  >
                    Forgot your password?
                  </a>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    data-testid="login-password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="border-input rounded-md px-3 py-2 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-sm"
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </Field>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Field>
                <Button
                  type="submit"
                  data-testid="login-submit-button"
                  disabled={isBusy}
                >
                  {loading ? (
                    <>
                      <Loader2
                        className="mr-2 h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      Logging in...
                    </>
                  ) : (
                    'Login'
                  )}
                </Button>
                <div className="grid grid-cols-2 gap-4">
                  <Button
                    variant="outline"
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSocialLogin('github')}
                  >
                    {socialProviderLoading === 'github' ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <IoLogoGithub aria-hidden="true" />
                    )}
                    GitHub
                    {socialProviderLoading === 'github' && (
                      <span className="sr-only">Logging in with GitHub...</span>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSocialLogin('google')}
                  >
                    {socialProviderLoading === 'google' ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <IoLogoGoogle aria-hidden="true" />
                    )}
                    Google
                    {socialProviderLoading === 'google' && (
                      <span className="sr-only">Logging in with Google...</span>
                    )}
                  </Button>
                </div>
                <FieldDescription className="text-center">
                  Don&apos;t have an account?{' '}
                  <Link
                    href={signupHref}
                    className="underline underline-offset-4 hover:text-primary font-medium"
                  >
                    Sign up
                  </Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
