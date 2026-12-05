'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff, MailCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/shared/form-field';
import {
  forgotPasswordAction,
  resendVerificationAction,
  resetPasswordAction,
  signInAction,
  signUpAction,
} from '@/modules/auth/actions';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/modules/auth/schema';

type LoginValues = z.infer<typeof signInSchema>;
type RegisterValues = z.infer<typeof signUpSchema>;
type ForgotValues = z.infer<typeof forgotPasswordSchema>;
type ResetValues = z.infer<typeof resetPasswordSchema>;

export function LoginFormCard({
  nextPath,
  initialError,
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(
    initialError ?? null,
  );
  const [isPending, startTransition] = useTransition();

  const form = useForm<LoginValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '', next: nextPath },
  });

  function onSubmit(values: LoginValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await signInAction({ ...values, next: nextPath });
      if (result && !result.success) {
        setServerError(result.error.message);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-2xl">Sign in</CardTitle>
        <CardDescription>
          Enter your email and password to access your account and orders.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <FormField
            id="login-email"
            label="Email address"
            required
            error={form.formState.errors.email?.message}
          >
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.in"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
          </FormField>

          <FormField
            id="login-password"
            label="Password"
            required
            error={form.formState.errors.password?.message}
          >
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                aria-invalid={Boolean(form.formState.errors.password)}
                className="pr-10"
                {...form.register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </FormField>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          {serverError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">
                {serverError}
              </AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isPending}
          >
            {isPending ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-between text-xs text-muted-foreground">
        <span>New to Thuljaiah Stores?</span>
        <Link
          href={nextPath ? `/register?next=${encodeURIComponent(nextPath)}` : '/register'}
          className="font-medium text-primary hover:underline"
        >
          Create an account
        </Link>
      </CardFooter>
    </Card>
  );
}

export function RegisterFormCard({ nextPath }: { nextPath?: string }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<RegisterValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      next: nextPath,
    },
  });

  function onSubmit(values: RegisterValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await signUpAction({ ...values, next: nextPath });
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }
      if (result.data.needsVerification) {
        router.push(
          `/verify-email?email=${encodeURIComponent(result.data.email)}`,
        );
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-2xl">Create account</CardTitle>
        <CardDescription>
          Register with email and password for saved addresses and order
          tracking.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <FormField
            id="register-name"
            label="Full name"
            required
            error={form.formState.errors.fullName?.message}
          >
            <Input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="Ananya Deshmukh"
              aria-invalid={Boolean(form.formState.errors.fullName)}
              {...form.register('fullName')}
            />
          </FormField>

          <FormField
            id="register-email"
            label="Email address"
            required
            error={form.formState.errors.email?.message}
          >
            <Input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.in"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
          </FormField>

          <FormField
            id="register-phone"
            label="Mobile number (Optional)"
            hint="Used for delivery coordination"
            error={form.formState.errors.phone?.message}
          >
            <Input
              id="register-phone"
              type="tel"
              autoComplete="tel"
              placeholder="9845012345"
              aria-invalid={Boolean(form.formState.errors.phone)}
              {...form.register('phone')}
            />
          </FormField>

          <FormField
            id="register-password"
            label="Password"
            required
            hint="At least 8 characters with letters and numbers"
            error={form.formState.errors.password?.message}
          >
            <div className="relative">
              <Input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                aria-invalid={Boolean(form.formState.errors.password)}
                className="pr-10"
                {...form.register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </FormField>

          <FormField
            id="register-confirm"
            label="Confirm password"
            required
            error={form.formState.errors.confirmPassword?.message}
          >
            <Input
              id="register-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter password"
              aria-invalid={Boolean(form.formState.errors.confirmPassword)}
              {...form.register('confirmPassword')}
            />
          </FormField>

          {serverError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">
                {serverError}
              </AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isPending}
          >
            {isPending ? 'Creating account...' : 'Create account'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-between text-xs text-muted-foreground">
        <span>Already have an account?</span>
        <Link
          href={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login'}
          className="font-medium text-primary hover:underline"
        >
          Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}

export function ForgotPasswordFormCard() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  function onSubmit(values: ForgotValues) {
    setServerError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await forgotPasswordAction(values);
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }
      setSuccessMsg(
        result.message ??
          'If an account exists for that email, a password reset link has been sent.',
      );
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-2xl">Forgot password</CardTitle>
        <CardDescription>
          Enter your registered email address and we will send a password reset
          link.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <FormField
            id="forgot-email"
            label="Email address"
            required
            error={form.formState.errors.email?.message}
          >
            <Input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.in"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
          </FormField>

          {serverError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">
                {serverError}
              </AlertDescription>
            </Alert>
          )}

          {successMsg && (
            <Alert>
              <CheckCircle2 className="size-4 text-emerald-700" />
              <AlertDescription className="text-xs">
                {successMsg}
              </AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isPending}
          >
            {isPending ? 'Sending reset link...' : 'Send reset link'}
          </Button>
        </form>
      </CardContent>
      <CardFooter className="justify-between text-xs text-muted-foreground">
        <span>Remembered your password?</span>
        <Link href="/login" className="font-medium text-primary hover:underline">
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  );
}

export function ResetPasswordFormCard() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  function onSubmit(values: ResetValues) {
    setServerError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await resetPasswordAction(values);
      if (!result.success) {
        setServerError(result.error.message);
        return;
      }
      setSuccessMsg('Password updated. Redirecting to your account...');
      router.push('/account');
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-serif text-2xl">Reset password</CardTitle>
        <CardDescription>
          Choose a strong new password for your Thuljaiah Stores account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <FormField
            id="reset-password"
            label="New password"
            required
            hint="At least 8 characters with letters and numbers"
            error={form.formState.errors.password?.message}
          >
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                aria-invalid={Boolean(form.formState.errors.password)}
                className="pr-10"
                {...form.register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </FormField>

          <FormField
            id="reset-confirm"
            label="Confirm new password"
            required
            error={form.formState.errors.confirmPassword?.message}
          >
            <Input
              id="reset-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              aria-invalid={Boolean(form.formState.errors.confirmPassword)}
              {...form.register('confirmPassword')}
            />
          </FormField>

          {serverError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertDescription className="text-xs">
                {serverError}
              </AlertDescription>
            </Alert>
          )}

          {successMsg && (
            <Alert>
              <CheckCircle2 className="size-4 text-emerald-700" />
              <AlertDescription className="text-xs">
                {successMsg}
              </AlertDescription>
            </Alert>
          )}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={isPending}
          >
            {isPending ? 'Updating password...' : 'Update password'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function VerifyEmailCard({ email }: { email?: string }) {
  const [targetEmail, setTargetEmail] = useState(email ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleResend() {
    setNotice(null);
    setErrorMsg(null);
    startTransition(async () => {
      const result = await resendVerificationAction({ email: targetEmail });
      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }
      setNotice(
        result.message ?? 'Verification email sent. Check your inbox and spam folder.',
      );
    });
  }

  return (
    <Card>
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <MailCheck className="size-6" />
        </div>
        <CardTitle className="font-serif text-2xl">Verify your email</CardTitle>
        <CardDescription>
          We sent a verification link{email ? ` to ${email}` : ''}. Click the
          link in your inbox to activate your account.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField id="verify-email-input" label="Email address">
          <Input
            id="verify-email-input"
            type="email"
            value={targetEmail}
            onChange={(e) => setTargetEmail(e.target.value)}
            placeholder="you@example.in"
          />
        </FormField>

        {errorMsg && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
          </Alert>
        )}

        {notice && (
          <Alert>
            <CheckCircle2 className="size-4 text-emerald-700" />
            <AlertDescription className="text-xs">{notice}</AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isPending || !targetEmail}
          onClick={handleResend}
        >
          {isPending ? 'Sending...' : 'Resend verification email'}
        </Button>
      </CardContent>
      <CardFooter className="justify-center text-xs">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Return to Sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
