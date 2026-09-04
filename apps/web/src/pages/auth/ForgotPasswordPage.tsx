import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { authApi } from '../../api/auth';
import { AuthLayout } from './AuthLayout';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.forgotPassword({ identifier });
      toast('If that account exists, a reset code has been sent.', 'success');
      navigate('/verify', { state: { identifier, purpose: 'reset' } });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We'll send a code to your email or phone.">
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <Input
          label="Email or phone"
          type="text"
          required
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />
        <Button type="submit" block loading={loading}>
          Send reset code
        </Button>
      </form>
    </AuthLayout>
  );
}
