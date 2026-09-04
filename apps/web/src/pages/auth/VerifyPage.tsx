import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Input, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { authApi } from '../../api/auth';
import { useAuth } from '../../auth/AuthContext';
import { AuthLayout } from './AuthLayout';

export function VerifyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { refresh } = useAuth();

  const state = location.state as { identifier?: string; purpose?: 'register' | 'login' | 'reset' } | null;
  const [identifier, setIdentifier] = useState(state?.identifier ?? '');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const purpose = state?.purpose ?? 'login';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await authApi.verifyOtp({ identifier, otp, purpose });
      if (purpose === 'reset') {
        toast('Email verified. Set a new password.', 'success');
        navigate('/reset-password', { state: { token: otp } });
      } else {
        if (res.user) await refresh();
        toast('Verified successfully.', 'success');
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await authApi.resendOtp({ identifier, purpose });
      toast('A new code has been sent.', 'success');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to resend code');
    }
  }

  return (
    <AuthLayout title="Verify your account" subtitle="Enter the one-time code we sent you.">
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <Input
          label="Email or phone"
          type="text"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          required
        />
        <Input
          label="One-time code"
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          required
        />
        <Button type="submit" block loading={loading}>
          Verify
        </Button>
        <Button type="button" variant="ghost" onClick={resend}>
          Resend code
        </Button>
      </form>
    </AuthLayout>
  );
}
