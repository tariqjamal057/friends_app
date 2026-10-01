import { useRef } from 'react';
import { BadgeCheck, Image as ImageIcon, Share2, UserRound } from 'lucide-react';
import { mediaUrl } from '../../api/client';

export interface ProfileHeroProps {
  displayName: string;
  handle: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  verified: boolean;
  ageGroup?: string | null;
  country?: string | null;
  languages?: string[];
  busy: boolean;
  onBannerUpload: (file: File) => void;
  onShare: () => void;
}

/**
 * The creator's own view of the banner viewers see. It is the one place the
 * studio borrows the web hero wholesale — a fixed plum gradient that never
 * flips with the theme, so the white identity type keeps its contrast
 * whichever side of the light/dark toggle the console is sitting on.
 */
export function ProfileHero({
  displayName,
  handle,
  avatarUrl,
  bannerUrl,
  verified,
  ageGroup,
  country,
  languages,
  busy,
  onBannerUpload,
  onShare,
}: ProfileHeroProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  // The design reads "39 · India · English" as one quiet line under the name.
  const meta = [ageGroup, country, (languages ?? []).join(', ')].filter(Boolean);

  return (
    <section className="studio-profile-hero" aria-label={`${displayName} profile preview`}>
      <div
        className="studio-profile-hero__cover"
        style={bannerUrl ? { backgroundImage: `url("${mediaUrl(bannerUrl)}")` } : undefined}
      />
      <div className="studio-profile-hero__scrim" />

      <div className="studio-profile-hero__tools">
        <button
          type="button"
          className="studio-profile-hero__tool"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          <ImageIcon size={14} strokeWidth={1.9} aria-hidden="true" />
          <span>{busy ? 'Uploading…' : 'Edit background'}</span>
        </button>
        <button
          type="button"
          className="studio-profile-hero__tool studio-profile-hero__tool--icon"
          onClick={onShare}
          aria-label="Copy a link to your public profile"
        >
          <Share2 size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="studio-profile-upload-input"
          aria-label="Background image"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onBannerUpload(file);
            event.target.value = '';
          }}
        />
      </div>

      <div className="studio-profile-hero__identity">
        <div className="studio-profile-hero__avatar">
          {avatarUrl ? (
            <img src={mediaUrl(avatarUrl)} alt="" />
          ) : (
            <span className="studio-profile-hero__placeholder" aria-hidden="true">
              <UserRound size={26} strokeWidth={1.6} />
            </span>
          )}
          {/* No presence in the creator-status payload, so the dot stays muted
              rather than claiming a live status the API never sent. */}
          <span
            className="studio-profile-hero__dot studio-profile-hero__dot--muted"
            aria-hidden="true"
          />
        </div>

        <div className="studio-profile-hero__copy">
          <h1 className="studio-profile-hero__name">
            <span>{displayName || handle}</span>
            {verified ? (
              <span className="studio-profile-hero__verified" title="Verified creator">
                <BadgeCheck size={13} strokeWidth={2.2} aria-hidden="true" />
                <span className="studio-profile-sr">Verified</span>
              </span>
            ) : null}
          </h1>
          {meta.length > 0 ? (
            <p className="studio-profile-hero__meta">
              {meta.map((part, index) => (
                <span key={part}>
                  {index > 0 ? <em> · </em> : null}
                  {part}
                </span>
              ))}
            </p>
          ) : (
            <p className="studio-profile-hero__meta">Add your age, country and languages below.</p>
          )}
        </div>

        <div className="studio-profile-hero__actions">
          <button type="button" className="studio-profile-hero__share" onClick={onShare}>
            <Share2 size={14} strokeWidth={2} aria-hidden="true" />
            Share profile
          </button>
        </div>
      </div>
    </section>
  );
}
