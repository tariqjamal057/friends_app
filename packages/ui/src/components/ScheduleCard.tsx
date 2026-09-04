import type { ScheduledStreamDto } from '@friend-live/contracts';
import { Badge } from './Badge';
import { Button } from './Button';
import { Countdown } from './Countdown';

export interface ScheduleCardProps {
  item: ScheduledStreamDto;
  onCancel?: (item: ScheduledStreamDto) => void;
  onEdit?: (item: ScheduledStreamDto) => void;
}

export function ScheduleCard({ item, onCancel, onEdit }: ScheduleCardProps) {
  const when = new Date(item.scheduledAt);
  const isFuture = when.getTime() > Date.now() && item.status === 'scheduled';
  return (
    <article className="fl-schedule-card">
      <div className="fl-schedule-card__main">
        <div className="fl-row fl-row--between">
          <h4 className="fl-schedule-card__title">{item.title}</h4>
          <Badge variant={item.status === 'scheduled' ? 'live' : 'neutral'}>{item.status}</Badge>
        </div>
        {item.description ? <p className="fl-schedule-card__desc">{item.description}</p> : null}
        <p className="fl-schedule-card__when">
          {when.toLocaleString()}
          {isFuture ? <span className="fl-schedule-card__countdown"> · starts in <Countdown targetAt={item.scheduledAt} /></span> : null}
        </p>
      </div>
      {onCancel || onEdit ? (
        <div className="fl-row fl-row--end fl-schedule-card__actions">
          {onEdit ? (
            <Button variant="ghost" size="sm" onClick={() => onEdit(item)}>
              Edit
            </Button>
          ) : null}
          {onCancel && item.status === 'scheduled' ? (
            <Button variant="danger" size="sm" onClick={() => onCancel(item)}>
              Cancel
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
