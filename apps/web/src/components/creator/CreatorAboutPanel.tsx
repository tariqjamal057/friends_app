import type { CreatorProfile } from '@friend-live/contracts';

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="fl-creator-info__row">
      <dt className="fl-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function RowList({ label, values }: { label: string; values?: string[] }) {
  if (!values || values.length === 0) return null;
  return (
    <div className="fl-creator-info__row">
      <dt className="fl-muted">{label}</dt>
      <dd>
        <div className="fl-row fl-row--wrap">
          {values.map((value) => (
            <span key={value} className="fl-creator-info__chip">
              {value}
            </span>
          ))}
        </div>
      </dd>
    </div>
  );
}

function RowUrl({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="fl-creator-info__row">
      <dt className="fl-muted">{label}</dt>
      <dd>
        <a href={value}>{value}</a>
      </dd>
    </div>
  );
}

/**
 * CRE-01 "My Information" panel — viewer-facing facts about the creator.
 * Only fields present on the public creator contract are shown.
 */
export function CreatorAboutPanel({ profile }: { profile: CreatorProfile }) {
  const links = Array.isArray(profile.socialLinks) ? profile.socialLinks : [];
  return (
    <article className="fl-card">
      <div className="fl-card__body">
        <h2 className="fl-card__title">My Information</h2>
        <dl className="fl-creator-info">
          <Row label="From" value={profile.country} />
          <Row label="Languages" value={(profile.languages ?? []).join(', ') || null} />
          <Row
            label="Age"
            value={
              profile.age != null
                ? `${profile.age} years old`
                : profile.ageGroup
                  ? `${profile.ageGroup} years old`
                  : null
            }
          />
          <RowList label="Interested in" values={profile.interestedIn} />
          <Row label="Body type" value={profile.bodyType} />
          <Row label="Ethnicity" value={profile.ethnicity} />
          <Row label="Hair" value={profile.hairColor} />
          <Row label="Eye color" value={profile.eyeColor} />
          <Row label="Subculture" value={profile.subculture} />
          <RowList label="Interests" values={profile.subcategories} />
          {links
            .filter((link) => typeof link?.url === 'string' && link.url)
            .map((link, index) => (
              <RowUrl key={`${link.platform}-${index}`} label={link.platform || 'Social link'} value={link.url} />
            ))}
        </dl>
      </div>
    </article>
  );
}
