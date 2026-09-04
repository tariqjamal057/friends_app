import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, FileInput, PageHeader, SecurityCard, Skeleton, useToast } from '@friend-live/ui';
import type { VerificationStatus } from '@friend-live/contracts';
import { ApiClientError } from '@friend-live/contracts/client';
import { studioApi } from '../api/resources';
import { useApi } from '../lib/useApi';

const STATUS_COPY: Record<VerificationStatus, { label: string; variant: 'verified' | 'live' | 'neutral'; body: string }> = {
  unverified: {
    label: 'Not verified',
    variant: 'neutral',
    body: 'Verified creators get a badge, better discovery placement and payout eligibility.',
  },
  pending: {
    label: 'Under review',
    variant: 'live',
    body: 'Our team is reviewing your request. This usually takes 1–2 business days.',
  },
  verified: {
    label: 'Verified',
    variant: 'verified',
    body: 'Your account is verified. The badge is live across the platform.',
  },
  rejected: {
    label: 'Rejected',
    variant: 'neutral',
    body: 'Your last request was not approved. Update your profile and try again.',
  },
};

export function OnboardingPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const status = useApi(() => studioApi.creatorStatus());
  const [documentUrl, setDocumentUrl] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function apply() {
    setBusy(true);
    try {
      await studioApi.applyVerification(documentUrl);
      toast('Verification request submitted.', 'success');
      status.refetch();
    } catch (err) {
      toast(err instanceof ApiClientError ? err.message : 'Request failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (status.loading) return <Skeleton height={260} />;
  if (status.error) return <SecurityCard title="Could not load onboarding"><Button onClick={status.refetch}>Retry</Button></SecurityCard>;
  if (!status.data) return null;

  const copy = STATUS_COPY[status.data.verificationStatus];

  return (
    <div className="fl-page fl-page--sm">
      <PageHeader title="Creator onboarding" subtitle="Set up and verify your creator account." />
      <div className="fl-stack">
        <SecurityCard
          title="Step 1 — Complete your profile"
          description="Display name, bio, categories and rates."
          action={
            <Button variant="secondary" size="sm" onClick={() => navigate('/settings/profile')}>
              Open profile
            </Button>
          }
        />

        <SecurityCard
          title="Step 2 — Request verification"
          description={copy.body}
          action={<Badge variant={copy.variant}>{copy.label}</Badge>}
        >
          {status.data.verificationStatus === 'unverified' || status.data.verificationStatus === 'rejected' ? (
            <div className="fl-stack">
              <FileInput
                label="ID document (optional)"
                accept="image/*,.pdf"
                hint="Attach a photo ID or link to speed up review."
                onFiles={(files) => {
                  // MVP: no document store yet — record the file name for review.
                  setDocumentUrl(`upload://${files[0]?.name}`);
                }}
              />
              <Button onClick={() => void apply()} loading={busy}>
                Submit verification request
              </Button>
            </div>
          ) : (
            <span className="fl-hint">
              {status.data.verificationStatus === 'pending'
                ? 'We will notify you when review completes.'
                : 'Nothing to do here — you are all set.'}
            </span>
          )}
        </SecurityCard>

        <SecurityCard
          title="Next steps"
          description="Plan streams and keep chat friendly."
          action={
            <div className="fl-row fl-row--end">
              <Button variant="ghost" size="sm" onClick={() => navigate('/schedule')}>
                Schedule
              </Button>
              <Button variant="ghost" size="sm" onClick={() => navigate('/moderation')}>
                Moderation
              </Button>
            </div>
          }
        />
      </div>
    </div>
  );
}
