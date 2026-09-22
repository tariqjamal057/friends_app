import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout, Button, Input, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { authApi } from '../api/resources';

interface FormState {
  email: string;
  password: string;
}

const INITIAL: FormState = {
  email: '',
  password: '',
};

export function RegisterPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otpStage, setOtpStage] = useState(false);
  const [otp, setOtp] = useState('');

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (otpStage) {
        await authApi.verifyOtp({ identifier: form.email, otp, purpose: 'register' });
        toast('Your email has been verified.', 'success');
        navigate('/onboarding', { replace: true });
        return;
      }
      await authApi.register({
        email: form.email,
        password: form.password,
        role: 'creator',
      });
      toast('Account created. Check your email for the verification code.', 'success');
      setOtpStage(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await authApi.resendOtp({ identifier: form.email, purpose: 'register' });
      toast('A new code has been sent.', 'success');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to resend code');
    }
  }

  return (
    <AuthLayout
      brand="Creator Studio"
      title={otpStage ? 'Verify your email' : 'Create Model Account'}
      subtitle={
        otpStage
          ? `Enter the 6-digit code we sent to ${form.email} to activate your model account.`
          : 'Sign up with your email and password — we will verify your email next.'
      }
    >
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        {otpStage ? (
          <>
            <Input
              label="Verification code"
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              autoComplete="one-time-code"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            />
            <Button type="submit" block loading={loading}>
              Verify & continue
            </Button>
            <Button type="button" variant="ghost" onClick={resend}>
              Resend code
            </Button>
          </>
        ) : (
          <>
            <Input
              label="Email"
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(e) => set({ email: e.target.value })}
            />
            <Input
              label="Password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => set({ password: e.target.value })}
            />
            <Button type="submit" block loading={loading}>
              Create model account
            </Button>
            <p style={{ textAlign: 'center', fontSize: 'var(--fl-font-sm)' }}>
              Already have an account? <Link to="/login">Log in</Link>
            </p>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
