import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Input, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { authApi } from '../../api/auth';
import { AuthLayout } from './AuthLayout';

export function SignUpPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [form, setForm] = useState({ email: '', password: '', role: 'viewer' as 'viewer' | 'creator' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authApi.register(form);
      toast('Account created. Verify your email to continue.', 'success');
      navigate('/verify', { state: { identifier: form.email, purpose: 'register' } });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Sign up failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Join Friend Live to watch and chat with creators.">
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <Input
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
        />
        <Input
          label="Password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
        />
        <div className="fl-field">
          <label className="fl-label" htmlFor="role">I want to</label>
          <select
            id="role"
            className="fl-input"
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as 'viewer' | 'creator' }))}
          >
            <option value="viewer">Watch streams</option>
            <option value="creator">Create content</option>
          </select>
        </div>
        <Button type="submit" block loading={loading}>
          Sign up
        </Button>
        <p style={{ textAlign: 'center', fontSize: 'var(--fl-font-sm)' }}>
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
