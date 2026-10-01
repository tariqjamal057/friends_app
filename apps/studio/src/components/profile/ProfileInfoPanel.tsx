import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Cake,
  Eye,
  Flag,
  Grid2x2,
  Heart,
  Languages,
  Link2,
  Pencil,
  Scissors,
  Sparkles,
  User,
} from 'lucide-react';

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="studio-profile-info__row">
      <dt className="studio-profile-info__label">
        <Icon size={14} strokeWidth={1.9} aria-hidden="true" />
        {label}
      </dt>
      <dd className="studio-profile-info__value">{children}</dd>
    </div>
  );
}

function Text({ value }: { value?: string | null }) {
  if (!value) return <span className="studio-profile-info__unset">Not set</span>;
  return <>{value}</>;
}

function Chips({ values, accent }: { values: string[]; accent?: boolean }) {
  if (values.length === 0) return <span className="studio-profile-info__unset">None chosen</span>;
  return (
    <>
      {values.map((value) => (
        <span
          key={value}
          className={`studio-profile-chip${accent ? ' studio-profile-chip--accent' : ''}`}
        >
          {value}
        </span>
      ))}
    </>
  );
}

export interface ProfileInfoPanelProps {
  country?: string | null;
  languages: string[];
  ageGroup?: string | null;
  bodyType?: string | null;
  ethnicity?: string | null;
  hairColor?: string | null;
  interestedIn: string[];
  specifics: string[];
  interests: string[];
  completion: { done: number; total: number; percent: number };
  editing: boolean;
  onToggleEdit: () => void;
  onChooseInterests: () => void;
}

/**
 * "My Information" — the facts a viewer reads before deciding whether to stay.
 *
 * Read surface matches the write surface on purpose: `country`, `languages`,
 * `ageGroup`, `bodyType`, `ethnicity` and `hairColor` come from the creator
 * status endpoint, while `interestedIn` and `specifics` ride along on the show
 * settings document (the console names them public/private activities).
 * Eye colour, subculture and social links have no read endpoint at all, so
 * they are shown as unset rather than as a field that silently discards input.
 */
export function ProfileInfoPanel({
  country,
  languages,
  ageGroup,
  bodyType,
  ethnicity,
  hairColor,
  interestedIn,
  specifics,
  interests,
  completion,
  editing,
  onToggleEdit,
  onChooseInterests,
}: ProfileInfoPanelProps) {
  return (
    <article className="studio-profile-panel">
      <div className="studio-profile-panel__head studio-profile-panel__head--bordered">
        <div>
          <h2 className="studio-profile-panel__title">My Information</h2>
          <p className="studio-profile-panel__note">
            {editing
              ? 'Editing now — save to publish your changes.'
              : 'Visible for users. Use the pencil to change any of this.'}
          </p>
        </div>
        <button
          type="button"
          className="studio-profile-panel__edit"
          onClick={onToggleEdit}
          aria-expanded={editing}
          aria-controls="creator-profile-fields"
        >
          <Pencil size={15} strokeWidth={1.8} aria-hidden="true" />
          <span className="studio-profile-sr">
            {editing ? 'Finish editing' : 'Edit my information'}
          </span>
        </button>
      </div>

      <div className="studio-profile-panel__body">
        <div className="studio-profile-completion">
          <div className="studio-profile-completion__track">
            <span
              className="studio-profile-completion__fill"
              style={{ width: `${completion.percent}%` }}
            />
          </div>
          <span className="studio-profile-completion__label">
            {completion.done}/{completion.total} filled in
          </span>
        </div>

        <dl className="studio-profile-info">
          <Row icon={Flag} label="From">
            <Text value={country} />
          </Row>
          <Row icon={Languages} label="Languages">
            <Chips values={languages} />
          </Row>
          <Row icon={Cake} label="Age">
            <Text value={ageGroup ? `${ageGroup} years old` : null} />
          </Row>
          <Row icon={Heart} label="Interested in">
            <Chips values={interestedIn} />
          </Row>
          <Row icon={User} label="Body type">
            <Text value={bodyType} />
          </Row>
          <Row icon={Sparkles} label="Specifics">
            <Chips values={specifics} accent />
          </Row>
          <Row icon={Flag} label="Ethnicity">
            <Text value={ethnicity} />
          </Row>
          <Row icon={Scissors} label="Hair">
            <Text value={hairColor} />
          </Row>
          <Row icon={Eye} label="Eye color">
            <span className="studio-profile-info__unset">Not shown on your profile yet</span>
          </Row>
          <Row icon={User} label="Subculture">
            <span className="studio-profile-info__unset">Not shown on your profile yet</span>
          </Row>
          <Row icon={Grid2x2} label="Interests">
            {interests.length > 0 ? (
              <Chips values={interests} />
            ) : (
              <button
                type="button"
                className="studio-profile-chip studio-profile-chip--add"
                onClick={onChooseInterests}
              >
                + Choose
              </button>
            )}
          </Row>
          <Row icon={Link2} label="Social links">
            <span className="studio-profile-info__empty">No links added yet</span>
          </Row>
        </dl>
      </div>
    </article>
  );
}
