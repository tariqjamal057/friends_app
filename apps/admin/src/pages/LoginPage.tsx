import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout, Button, Input } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { LoginOtpRequiredError, useAuth } from '../auth/AuthContext';
import { authApi } from '../api/resources';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, verifyLoginOtp } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mandatory emailed OTP step — every login.
  const [otpStage, setOtpStage] = useState(false);
  const [otp, setOtp] = useState('');

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (otpStage) {
        await verifyLoginOtp(identifier, otp);
        navigate(from, { replace: true });
        return;
      }
      await login(identifier, password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof LoginOtpRequiredError) {
        setOtpStage(true);
        setError(null);
      } else {
        setError(err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await authApi.resendOtp({ identifier, purpose: 'login' });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to resend code');
    }
  }

  return (
    <AuthLayout
      brand="Friend Live Admin"
      title={otpStage ? 'Verify it is you' : 'Admin login'}
      subtitle={
        otpStage ? 'Enter the 6-digit code we emailed you to finish logging in.' : 'Restricted access.'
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
              Verify & log in
            </Button>
            <Button type="button" variant="ghost" onClick={resend}>
              Resend code
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOtpStage(false);
                setOtp('');
              }}
            >
              Back to password login
            </Button>
          </>
        ) : (
          <>
            <Input label="Email" type="email" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
            <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" block loading={loading}>
              Log in
            </Button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
