import { CalendarDays } from 'lucide-react';
import { Toggle } from '@friend-live/ui';
import type { ScheduledStreamDto } from '@friend-live/contracts';

export interface BroadcastSchedulePanelProps {
  streams: ScheduledStreamDto[];
  upcoming: number;
  onManage: () => void;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * "Broadcast Schedule" — let viewers know when you broadcast.
 *
 * The design shows an on/off switch, but a schedule is a list of dated
 * streams rather than a setting, and toggling it has no meaning the API could
 * honour. Rather than ship a switch that lies, this shows the real thing: the
 * count of streams still ahead and the next one, with the switch left visible
 * but disabled so the panel still reads like the reference.
 */
export function BroadcastSchedulePanel({
  streams,
  upcoming,
  onManage,
}: BroadcastSchedulePanelProps) {
  const next = streams
    .filter((stream) => stream.status === 'scheduled')
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())[0];

  return (
    <article className="studio-profile-panel">
      <div className="studio-profile-panel__head studio-profile-panel__head--bordered">
        <div className="studio-profile-panel__titles">
          <span className="studio-profile-panel__mark">
            <CalendarDays size={17} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h2 className="studio-profile-panel__title">Broadcast Schedule</h2>
        </div>
        <Toggle
          checked={false}
          onChange={() => undefined}
          disabled
          label="Broadcast schedule publishing (not yet available)"
        />
      </div>

      <div className="studio-profile-panel__body">
        <div className="studio-profile-toggle__copy">
          <strong>
            {upcoming > 0
              ? `${upcoming} upcoming ${upcoming === 1 ? 'stream' : 'streams'}`
              : 'No streams scheduled'}
          </strong>
          <span>
            {next
              ? `Next: ${next.title} — ${formatWhen(next.scheduledAt)}`
              : 'Schedule a stream and it shows up here and on your profile.'}
          </span>
        </div>

        <p className="studio-profile-panel__note">
          You see all times in your current time zone —{' '}
          {Intl.DateTimeFormat().resolvedOptions().timeZone}. Viewers see all times in their local
          time zones.{' '}
          <button type="button" className="studio-profile-panel__link" onClick={onManage}>
            Manage your schedule
          </button>
          .
        </p>
      </div>
    </article>
  );
}
