import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, CameraSnapshot, FileInput, useToast, WizardHeader } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { onboardingApi, type OnboardingDraft } from '../api/resources';
import { mediaUrl, uploadFile } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const STEPS = ['Email Verification', 'Profile Settings', 'Identification'];

const INTERESTED_IN = ['men', 'women', 'everyone'];
const BODY_TYPES = ['Skinny', 'Slim', 'Average', 'Athletic', 'Curvy', 'Muscular', 'Plus-size'];
const ETHNICITIES = ['Asian', 'Black', 'Caucasian', 'Latino/Hispanic', 'Middle-eastern', 'Mixed', 'Other'];
const HAIR_COLORS = ['Black', 'Brown', 'Blonde', 'Red', 'Gray', 'Dyed', 'Bald'];
const EYE_COLORS = ['Brown', 'Hazel', 'Blue', 'Green', 'Gray', 'Other'];
const SUBCULTURES = ['Alternative', 'Goth', 'Punk', 'Emo', 'Hipster', 'Other'];
const LANGUAGES = ['English', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Russian', 'Hindi', 'Bengali', 'Other'];
const SPECIFICS = ['Tattoo', 'Piercing', 'Glasses', 'Curly hair', 'Long hair', 'Pubic hair', 'Hairy', 'Shaved'];
const SOCIAL_PLATFORMS = ['Twitter/X', 'Instagram', 'TikTok', 'Snapchat', 'Telegram', 'OnlyFans', 'YouTube', 'Facebook'];
const RATE_OPTIONS = [6, 8, 12, 16, 24, 32, 48, 64, 96, 120];
const TICKET_OPTIONS = [30, 40, 50, 60, 80, 100, 150, 200];

interface WizardForm {
  interestedIn: string[];
  birthDate: string;
  languages: string[];
  bodyType: string;
  ethnicity: string;
  specifics: string[];
  hairColor: string;
  eyeColor: string;
  subculture: string;
  aboutMe: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  rates: { private: string; exclusive: string; spying: string; group: string; ticket: string };
  socialLinks: Array<{ platform: string; url: string }>;
  idDocUrl: string | null;
  selfieUrl: string | null;
}

function fromDraft(draft: OnboardingDraft): WizardForm {
  return {
    interestedIn: draft.interestedIn ?? [],
    birthDate: draft.birthDate ? draft.birthDate.slice(0, 10) : '',
    languages: draft.languages ?? [],
    bodyType: draft.bodyType ?? '',
    ethnicity: draft.ethnicity ?? '',
    specifics: draft.specifics ?? [],
    hairColor: draft.hairColor ?? '',
    eyeColor: draft.eyeColor ?? '',
    subculture: draft.subculture ?? '',
    aboutMe: draft.bio ?? '',
    avatarUrl: draft.avatarUrl ?? null,
    bannerUrl: draft.bannerUrl ?? null,
    rates: {
      private: String(draft.rates?.privateRatePerMinTokens ?? 24),
      exclusive: String(draft.rates?.exclusivePrivateRatePerMinTokens ?? 32),
      spying: String(draft.rates?.spyingRatePerMinTokens ?? 8),
      group: String(draft.rates?.groupShowRatePerMinTokens ?? 8),
      ticket: String(draft.rates?.ticketShowPriceTokens ?? 60),
    },
    socialLinks: draft.socialLinks ?? [],
    idDocUrl: draft.idDocumentUrl ?? null,
    selfieUrl: draft.selfieUrl ?? null,
  };
}

export function OnboardingPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<WizardForm | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const draft = await onboardingApi.draft();
        if (cancelled) return;
        setForm(fromDraft(draft));
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiClientError ? err.message : 'Failed to load your draft.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const patch = (update: Partial<WizardForm>) => setForm((f) => (f ? { ...f, ...update } : f));

  const profileValid = useMemo(() => {
    if (!form) return false;
    return Boolean(form.birthDate && form.languages.length > 0);
  }, [form]);

  const photosPricingValid = useMemo(() => Boolean(form?.avatarUrl), [form]);
  const identificationValid = useMemo(() => Boolean(form?.idDocUrl && form?.selfieUrl), [form]);

  async function saveProfile() {
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await onboardingApi.saveProfile({
        bio: form.aboutMe,
        birthDate: form.birthDate ? new Date(form.birthDate).toISOString() : undefined,
        interestedIn: form.interestedIn.length ? form.interestedIn : undefined,
        bodyType: form.bodyType || undefined,
        ethnicity: form.ethnicity || undefined,
        hairColor: form.hairColor || undefined,
        eyeColor: form.eyeColor || undefined,
        subculture: form.subculture || undefined,
        specifics: form.specifics.length ? form.specifics : undefined,
        languages: form.languages.length ? form.languages : undefined,
        avatarUrl: form.avatarUrl ?? undefined,
        bannerUrl: form.bannerUrl ?? undefined,
        socialLinks: form.socialLinks.filter((s) => s.platform && s.url),
      });
      await onboardingApi.saveRates({
        privateRatePerMinTokens: Number(form.rates.private) || 0,
        exclusivePrivateRatePerMinTokens: Number(form.rates.exclusive) || 0,
        spyingRatePerMinTokens: Number(form.rates.spying) || 0,
        groupShowRatePerMinTokens: Number(form.rates.group) || 0,
        ticketShowPriceTokens: Number(form.rates.ticket) || 0,
      });
    } finally {
      setSaving(false);
    }
  }

  async function onNext(e: FormEvent, nextStep: number, valid: boolean, orSubmit = false) {
    e.preventDefault();
    if (step !== 3 && !valid) {
      setError('Please complete the required fields before continuing.');
      return;
    }
    try {
      await saveProfile();
      if (orSubmit) {
        await onboardingApi.submit({
          documentUrl: form?.idDocUrl ?? undefined,
          selfieUrl: form?.selfieUrl ?? undefined,
        });
        toast('Application submitted for review.', 'success');
        await refresh();
        navigate('/pending-approval', { replace: true });
        return;
      }
      setStep(Math.max(1, nextStep));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save. Please try again.');
    }
  }

  function captionFor(kind: 'avatar' | 'banner' | 'id' | 'selfie'): string {
    if (kind === 'avatar') return 'Profile photo uploaded.';
    if (kind === 'banner') return 'Cover image uploaded.';
    if (kind === 'id') return 'ID document uploaded.';
    return 'Verification snapshot uploaded.';
  }

  async function onUpload(kind: 'avatar' | 'banner' | 'id' | 'selfie', files: FileList) {
    const file = files[0];
    if (!file) return;
    setSaving(true);
    setError(null);
    try {
      const url = await uploadFile(file);
      if (kind === 'avatar') patch({ avatarUrl: url });
      if (kind === 'banner') patch({ bannerUrl: url });
      if (kind === 'id') patch({ idDocUrl: url });
      if (kind === 'selfie') patch({ selfieUrl: url });
      toast(captionFor(kind), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSaving(false);
    }
  }

  async function onCameraCapture(kind: 'avatar' | 'selfie', file: File) {
    setSaving(true);
    setError(null);
    try {
      const url = await uploadFile(file);
      if (kind === 'avatar') patch({ avatarUrl: url });
      if (kind === 'selfie') patch({ selfieUrl: url });
      toast(captionFor(kind), 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSaving(false);
    }
  }

  if (loading || !form) {
    return <div className="onboarding-state">{loading ? <p>Loading your details…</p> : <p className="fl-error">{error ?? 'Something went wrong.'}</p>}</div>;
  }

  return (
    <div className="onboarding-page">
      <WizardHeader steps={STEPS} current={step + 1} checkmark />
      <div className="onboarding-banner">
        <span className="onboarding-banner__icon">✓</span> Your email has been verified.
      </div>

      {step === 1 ? (
        <>
          <h2 className="onboarding-title">Complete Your Profile Details</h2>
          <p className="onboarding-sub">Let your fans get to know you better. Complete the required information shown on your profile.</p>
          <form onSubmit={(e) => onNext(e, 2, profileValid)} className="fl-stack">
            {error ? <p className="fl-error" role="alert">{error}</p> : null}
            <div className="onboarding-row">
              <p className="onboarding-label">Interested in:</p>
              <select className="fl-input" required value={form.interestedIn[0] ?? ''} onChange={(e) => patch({ interestedIn: [e.target.value] })}>
                <option value="" disabled>Please, select…</option>
                {INTERESTED_IN.map((v) => <option key={v} value={v}>{cap(v)}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Birth date:</p>
              <input type="date" className="fl-input" required value={form.birthDate} onChange={(e) => patch({ birthDate: e.target.value })} />
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Languages:</p>
              <select className="fl-input" required value={form.languages[0] ?? ''} onChange={(e) => patch({ languages: [e.target.value] })}>
                <option value="" disabled>Please, select…</option>
                {LANGUAGES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Body type:</p>
              <select className="fl-input" required value={form.bodyType} onChange={(e) => patch({ bodyType: e.target.value })}>
                <option value="" disabled>Please, select…</option>
                {BODY_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Ethnicity:</p>
              <select className="fl-input" required value={form.ethnicity} onChange={(e) => patch({ ethnicity: e.target.value })}>
                <option value="" disabled>Please, select…</option>
                {ETHNICITIES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Specifics <em>(Optional)</em>:</p>
              <select className="fl-input" value={form.specifics[0] ?? ''} onChange={(e) => patch({ specifics: e.target.value ? [e.target.value] : [] })}>
                <option value="">Please, select…</option>
                {SPECIFICS.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Hair color <em>(Optional)</em>:</p>
              <select className="fl-input" value={form.hairColor} onChange={(e) => patch({ hairColor: e.target.value })}>
                <option value="">Please, select…</option>
                {HAIR_COLORS.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Eye color <em>(Optional)</em>:</p>
              <select className="fl-input" value={form.eyeColor} onChange={(e) => patch({ eyeColor: e.target.value })}>
                <option value="">Please, select…</option>
                {EYE_COLORS.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row">
              <p className="onboarding-label">Subculture <em>(Optional)</em>:</p>
              <select className="fl-input" value={form.subculture} onChange={(e) => patch({ subculture: e.target.value })}>
                <option value="">Please, select…</option>
                {SUBCULTURES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="onboarding-row onboarding-row--top">
              <p className="onboarding-label">About me <em>(Optional)</em>:</p>
              <textarea
                className="fl-input"
                rows={4}
                placeholder="Write about yourself…"
                value={form.aboutMe}
                onChange={(e) => patch({ aboutMe: e.target.value })}
              />
            </div>
            <div className="onboarding-actions">
              <Button type="submit" loading={saving}>Next</Button>
            </div>
          </form>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <form onSubmit={(e) => onNext(e, 3, photosPricingValid)} className="fl-stack">
            {error ? <p className="fl-error" role="alert">{error}</p> : null}
            <div className="onboarding-row onboarding-row--top">
              <p className="onboarding-label">Your Profile Photo <em>*</em></p>
              <div className="fl-stack" style={{ gap: 'var(--fl-space-2)' }}>
                <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                  <Button type="button" variant="secondary" size="md" disabled={saving}>
                    <label style={{ cursor: 'pointer' }}>
                      Upload Image
                      <input type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files) onUpload('avatar', e.target.files); }} />
                    </label>
                  </Button>
                  {form.avatarUrl ? <img src={mediaUrl(form.avatarUrl)} alt="Profile photo preview" className="onboarding-photo-preview" /> : null}
                </div>
                <CameraSnapshot onCapture={(file) => onCameraCapture('avatar', file)} label="Profile photo" disabled={saving} />
              </div>
            </div>
            <div className="onboarding-row onboarding-row--top">
              <p className="onboarding-label">Cover Image <em>*</em></p>
              <div className="fl-stack" style={{ gap: 'var(--fl-space-2)' }}>
                <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
                  <Button type="button" variant="secondary" size="md" disabled={saving}>
                    <label style={{ cursor: 'pointer' }}>
                      Upload Image
                      <input type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files) onUpload('banner', e.target.files); }} />
                    </label>
                  </Button>
                  {form.bannerUrl ? <img src={mediaUrl(form.bannerUrl)} alt="Cover image preview" className="onboarding-photo-preview" /> : null}
                </div>
              </div>
            </div>

            <hr className="onboarding-divider" />
            <h3 className="onboarding-title" style={{ fontSize: 'var(--fl-font-md)' }}>Pricing</h3>
            {([
              ['private', 'Private', 'tokens/min'],
              ['exclusive', 'Exclusive Private', 'tokens/min'],
              ['spying', 'Spying', 'tokens/min'],
              ['group', 'Group Show', 'tokens/min'],
            ] as const).map(([key, label, unit]) => (
              <div className="onboarding-row" key={key}>
                <p className="onboarding-label">{label}</p>
                <div className="onboarding-pricing">
                  <select
                    className="fl-input"
                    value={form.rates[key]}
                    onChange={(e) => patch({ rates: { ...form.rates, [key]: e.target.value } })}
                  >
                    {RATE_OPTIONS.map((n) => <option key={n} value={String(n)}>{n}</option>)}
                  </select>
                  <span className="fl-muted">{unit}</span>
                </div>
              </div>
            ))}
            <div className="onboarding-row">
              <p className="onboarding-label">Ticket Show</p>
              <div className="onboarding-pricing">
                <select
                  className="fl-input"
                  value={form.rates.ticket}
                  onChange={(e) => patch({ rates: { ...form.rates, ticket: e.target.value } })}
                >
                  {TICKET_OPTIONS.map((n) => <option key={n} value={String(n)}>{n}</option>)}
                </select>
                <span className="fl-muted">per ticket</span>
              </div>
            </div>

            <hr className="onboarding-divider" />
            <h3 className="onboarding-title" style={{ fontSize: 'var(--fl-font-md)' }}>Add Your Social Profiles to Simplify Verification</h3>
            <p className="onboarding-sub">Adding social profiles helps our team get to know you better. These links won't be shown anywhere.</p>
            {form.socialLinks.map((link, i) => (
              <div className="onboarding-social" key={i}>
                <select
                  className="fl-input"
                  value={link.platform}
                  onChange={(e) => {
                    const links = form.socialLinks.slice();
                    links[i] = { platform: e.target.value, url: links[i]?.url ?? '' };
                    patch({ socialLinks: links });
                  }}
                >
                  <option value="" disabled>Please, select…</option>
                  {SOCIAL_PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input
                  className="fl-input"
                  type="text"
                  placeholder="Link to your social media account"
                  value={link.url}
                  onChange={(e) => {
                    const links = form.socialLinks.slice();
                    links[i] = { platform: links[i]?.platform ?? '', url: e.target.value };
                    patch({ socialLinks: links });
                  }}
                />
                <button
                  type="button"
                  className="onboarding-social__remove"
                  aria-label="Remove link"
                  onClick={() => patch({ socialLinks: form.socialLinks.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="onboarding-add-link"
              onClick={() => patch({ socialLinks: [...form.socialLinks, { platform: '', url: '' }] })}
            >
              + Add link
            </button>

            <div className="onboarding-actions">
              <Button type="submit" loading={saving}>Next</Button>
            </div>
          </form>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <h2 className="onboarding-title">Identification</h2>
          <p className="onboarding-sub">
            We need two photos to verify your identity: one uploaded document photo and one live snapshot taken from your
            camera. These are reviewed manually — never shown publicly.
          </p>
          <form onSubmit={(e) => onNext(e, 3, identificationValid, true)} className="fl-stack">
            {error ? <p className="fl-error" role="alert">{error}</p> : null}
            <div className="onboarding-photos">
              <div className="onboarding-photo-slot">
                <p className="onboarding-photo-slot__title">Your uploaded photo</p>
                {form.idDocUrl && form.idDocUrl.match(/\.(jpe?g|png|webp)$/i) ? (
                  <img src={mediaUrl(form.idDocUrl)} alt="Uploaded ID photo" className="onboarding-photo-big" />
                ) : null}
                <FileInput
                  label={form.idDocUrl ? 'Replace uploaded photo' : 'Upload photo'}
                  hint="Photo or PDF of a government-issued ID (passport, driver's license, ID card)."
                  accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                  onFiles={(files) => onUpload('id', files)}
                />
                {form.idDocUrl && !form.idDocUrl.match(/\.(jpe?g|png|webp)$/i) ? (
                  <p className="fl-hint">✓ Document uploaded</p>
                ) : null}
              </div>
              <div className="onboarding-photo-slot">
                <p className="onboarding-photo-slot__title">Verification snapshot</p>
                <p className="onboarding-sub">Take a live selfie from your camera holding your ID next to your face.</p>
                {form.selfieUrl && form.selfieUrl.match(/\.(jpe?g|png|webp)$/i) ? (
                  <img src={mediaUrl(form.selfieUrl)} alt="Verification snapshot" className="onboarding-photo-big" />
                ) : null}
                <CameraSnapshot
                  onCapture={(file) => onCameraCapture('selfie', file)}
                  label="Verification snapshot"
                  disabled={saving}
                  hint="Enable camera access when prompted."
                />
              </div>
            </div>
            <div className="onboarding-actions">
              <Button type="submit" loading={saving} disabled={!identificationValid}>
                Submit for review
              </Button>
            </div>
            <p className="fl-muted" style={{ textAlign: 'center', fontSize: 'var(--fl-font-sm)' }}>
              Our team reviews your application. Once approved you can go live. If you have any difficulties, don't hesitate to contact support.
            </p>
          </form>
        </>
      ) : null}
    </div>
  );
}

function cap(v: string): string {
  return v.charAt(0).toUpperCase() + v.slice(1);
}
