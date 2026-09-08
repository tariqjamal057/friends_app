import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Input } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { LoginOtpRequiredError, TwoFactorRequiredError, useAuth } from '../../auth/AuthContext';
import { authApi } from '../../api/auth';
import { AuthLayout } from './AuthLayout';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2FA challenge state
  const [challengeToken, setChallengeToken] = useState('');
  const [code, setCode] = useState('');

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (challengeToken) {
        await authApi.challenge2fa(challengeToken, code);
        window.location.href = from;
        return;
      }
      await login(identifier, password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof TwoFactorRequiredError) {
        setChallengeToken(err.challengeToken);
        setError(null);
      } else if (err instanceof LoginOtpRequiredError) {
        // Every login requires an emailed OTP — go verify, then return.
        navigate('/verify', { state: { identifier, purpose: 'login' }, replace: true });
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={challengeToken ? 'Two-factor code' : 'Welcome back'}
      subtitle={
        challengeToken
          ? 'Enter the 6-digit code we emailed you.'
          : 'Log in to continue watching.'
      }
    >
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        {challengeToken ? (
          <>
            <Input
              label="Verification code"
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                setChallengeToken('');
                setCode('');
              }}
            >
              Back to password login
            </Button>
          </>
        ) : (
          <>
            <Input
              label="Email or phone"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div style={{ textAlign: 'right' }}>
              <Link to="/forgot-password">Forgot password?</Link>
            </div>
          </>
        )}
        <Button type="submit" block loading={loading}>
          {challengeToken ? 'Verify & log in' : 'Log in'}
        </Button>
        {!challengeToken ? (
          <p style={{ textAlign: 'center', fontSize: 'var(--fl-font-sm)' }}>
            New here? <Link to="/signup">Create an account</Link>
          </p>
        ) : null}
      </form>
    </AuthLayout>
  );
}
