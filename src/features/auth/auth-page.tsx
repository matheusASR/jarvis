import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Brand } from '../../components/layout/brand';
import { Button } from '../../components/ui/button';
import { googleEnabled, supabase } from '../../services/supabase';
import { useAuth } from './session';

const fields = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Use at least eight characters.').max(128),
});
type Fields = z.infer<typeof fields>;
type Mode = 'signin' | 'reset' | 'recover';
const headings = {
  signin: 'Welcome back',
  reset: 'Reset your password',
  recover: 'Choose a new password',
};
export default function AuthPage() {
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const current = auth.recovery ? 'recover' : mode;
  const form = useForm<Fields>({
    resolver: zodResolver(fields),
    defaultValues: { email: '', password: '' },
  });
  function switchTo(value: Mode) {
    setMode(value);
    setNotice('');
    setError('');
    form.clearErrors();
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || submitting) return;
    setNotice('');
    setError('');
    const active =
      current === 'recover'
        ? (['password'] as const)
        : current === 'reset'
          ? (['email'] as const)
          : (['email', 'password'] as const);
    if (!(await form.trigger([...active]))) return;
    setSubmitting(true);
    const { email, password } = form.getValues();
    const redirectTo = window.location.origin + '/auth';
    try {
      if (current === 'reset') {
        const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (result.error) throw result.error;
        setNotice('If an account exists for that address, you’ll receive a password reset link.');
      } else if (current === 'recover') {
        const result = await supabase.auth.updateUser({ password });
        if (result.error) throw result.error;
        auth.finishRecovery();
      } else {
        const result = await supabase.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
      }
    } catch {
      setError(
        current === 'signin'
          ? 'Sign-in failed. Check your email and password and verify your email address.'
          : 'Jarvis couldn’t complete that request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <main className="screen-center auth-screen">
      <section className="auth-panel panel">
        <Brand />
        <h1>{headings[current]}</h1>
        <p className="muted">A little more clarity for your finances, health, and day.</p>
        {error && (
          <p role="alert" className="error-note">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {supabase ? (
          <form className="section-stack" onSubmit={submit} noValidate>
            {current !== 'recover' && (
              <label className="field">
                Email
                <input type="email" autoComplete="email" {...form.register('email')} />
                {form.formState.errors.email && (
                  <small className="warning">{form.formState.errors.email.message}</small>
                )}
              </label>
            )}
            {current !== 'reset' && (
              <label className="field">
                Password
                <input
                  type="password"
                  autoComplete={current === 'signin' ? 'current-password' : 'new-password'}
                  {...form.register('password')}
                />
                {form.formState.errors.password && (
                  <small className="warning">{form.formState.errors.password.message}</small>
                )}
              </label>
            )}
            <Button type="submit" variant="primary" disabled={submitting}>
              {
                {
                  signin: 'Sign in',
                  reset: 'Send reset link',
                  recover: 'Save password',
                }[current]
              }
            </Button>
          </form>
        ) : (
          <p className="notice">Connect Supabase to enable Jarvis accounts.</p>
        )}
        {supabase && current === 'signin' && (
          <div className="wrap">
            <Button variant="ghost" size="small" onClick={() => switchTo('reset')}>
              Forgot password?
            </Button>
          </div>
        )}
        {supabase && current === 'reset' && (
          <Button variant="ghost" onClick={() => switchTo('signin')}>
            Back to sign in
          </Button>
        )}
        {supabase && googleEnabled && current === 'signin' && (
          <Button
            onClick={async () => {
              const result = await supabase?.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: window.location.origin + '/auth' },
              });
              if (result?.error)
                setError('Google sign-in is unavailable. Try again or sign in by email.');
            }}
          >
            Continue with Google
          </Button>
        )}
      </section>
    </main>
  );
}
