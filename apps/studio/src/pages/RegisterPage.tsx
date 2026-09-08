import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout, Button, FileInput, Input, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { authApi } from '../api/resources';
import { uploadFile } from '../api/client';

const GENDERS = ['female', 'male', 'trans', 'non-binary'];
const SEXUALITIES = ['straight', 'gay', 'bisexual', 'pansexual', 'other'];
const BODY_TYPES = ['Slim', 'Average', 'Athletic', 'Curvy', 'Muscular', 'Plus-size'];

interface FormState {
  displayName: string;
  email: string;
  password: string;
  phone: string;
  whatsapp: string;
  age: string;
  gender: string;
  sexuality: string;
  weightKg: string;
  bodyType: string;
}

const INITIAL: FormState = {
  displayName: '',
  email: '',
  password: '',
  phone: '',
  whatsapp: '',
  age: '',
  gender: '',
  sexuality: '',
  weightKg: '',
  bodyType: '',
};

export function RegisterPage() {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [idUrl, setIdUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [otpStage, setOtpStage] = useState(false);
  const [otp, setOtp] = useState('');

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  async function onIdFile(files: FileList) {
    const file = files[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadFile(file);
      setIdUrl(url);
      toast('Government ID uploaded.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ID upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (otpStage) {
        await authApi.verifyOtp({ identifier: form.email, otp, purpose: 'register' });
        toast('Account verified. Welcome to Creator Studio!', 'success');
        // Full reload so AuthProvider picks up the new session.
        window.location.href = '/';
        return;
      }
      await authApi.register({
        email: form.email,
        password: form.password,
        role: 'creator',
        creator: {
          displayName: form.displayName || undefined,
          phone: form.phone || undefined,
          whatsapp: form.whatsapp || undefined,
          age: form.age ? Number(form.age) : undefined,
          gender: form.gender || undefined,
          sexuality: form.sexuality || undefined,
          weightKg: form.weightKg ? Number(form.weightKg) : undefined,
          bodyType: form.bodyType || undefined,
          idDocumentUrl: idUrl ?? undefined,
        },
      });
      toast('Account created. Check your email for the OTP code.', 'success');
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
      title={otpStage ? 'Verify your email' : 'Become a model'}
      subtitle={
        otpStage
          ? 'Enter the 6-digit code we emailed you to activate your creator account.'
          : 'Register with your details and a government ID. Our team verifies every model.'
      }
    >
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        {otpStage ? (
          <>
            <Input
              label="One-time code"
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
              label="Display name"
              type="text"
              required
              value={form.displayName}
              onChange={(e) => set({ displayName: e.target.value })}
            />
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
            <Input
              label="Phone number"
              type="tel"
              required
              autoComplete="tel"
              value={form.phone}
              onChange={(e) => set({ phone: e.target.value })}
            />
            <Input
              label="WhatsApp number"
              type="tel"
              required
              value={form.whatsapp}
              onChange={(e) => set({ whatsapp: e.target.value })}
            />
            <div className="fl-form-grid">
              <Input
                label="Age"
                type="number"
                required
                min={18}
                max={99}
                value={form.age}
                onChange={(e) => set({ age: e.target.value })}
              />
              <div className="fl-field">
                <label className="fl-label" htmlFor="reg-gender">
                  Gender
                </label>
                <select
                  id="reg-gender"
                  className="fl-input"
                  required
                  value={form.gender}
                  onChange={(e) => set({ gender: e.target.value })}
                >
                  <option value="" disabled>
                    Select…
                  </option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="fl-form-grid">
              <div className="fl-field">
                <label className="fl-label" htmlFor="reg-sexuality">
                  Sexuality
                </label>
                <select
                  id="reg-sexuality"
                  className="fl-input"
                  required
                  value={form.sexuality}
                  onChange={(e) => set({ sexuality: e.target.value })}
                >
                  <option value="" disabled>
                    Select…
                  </option>
                  {SEXUALITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fl-field">
                <label className="fl-label" htmlFor="reg-bodytype">
                  Body type
                </label>
                <select
                  id="reg-bodytype"
                  className="fl-input"
                  required
                  value={form.bodyType}
                  onChange={(e) => set({ bodyType: e.target.value })}
                >
                  <option value="" disabled>
                    Select…
                  </option>
                  {BODY_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <Input
              label="Weight (kg)"
              type="number"
              required
              min={30}
              max={300}
              value={form.weightKg}
              onChange={(e) => set({ weightKg: e.target.value })}
            />
            <FileInput
              label="Government ID"
              hint="Photo or PDF of a government-issued ID. Reviewed manually by our team."
              error={idUrl ? undefined : error ?? undefined}
              accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
              disabled={uploading}
              onFiles={onIdFile}
            />
            {idUrl ? <p className="fl-hint">✓ ID document uploaded</p> : null}
            <Button type="submit" block loading={loading || uploading} disabled={uploading}>
              {uploading ? 'Uploading ID…' : 'Create creator account'}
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
