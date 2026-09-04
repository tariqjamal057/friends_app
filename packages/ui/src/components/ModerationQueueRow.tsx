import type { AdminReportView, ReportStatus } from '@friend-live/contracts';
import { Badge } from './Badge';
import { Button } from './Button';

export interface ModerationQueueRowProps {
  report: AdminReportView;
  onOpen?: (report: AdminReportView) => void;
  onAction?: (report: AdminReportView) => void;
}

const STATUS_VARIANT: Record<ReportStatus, 'live' | 'neutral' | 'verified'> = {
  open: 'live',
  in_review: 'neutral',
  actioned: 'verified',
  dismissed: 'neutral',
};

export function ModerationQueueRow({ report, onOpen, onAction }: ModerationQueueRowProps) {
  const target = report.targetPreview;
  return (
    <tr>
      <td data-label="Filed">{new Date(report.createdAt).toLocaleDateString()}</td>
      <td data-label="Reporter">{report.reporter?.displayName ?? report.reporterId.slice(0, 8)}</td>
      <td data-label="Target">
        <span className="fl-mod-queue__target">
          <strong>{target?.title ?? report.targetId.slice(0, 10)}</strong>
          <span className="fl-mod-queue__kind">{target?.kind ?? report.targetType}</span>
        </span>
      </td>
      <td data-label="Reason">
        <code>{report.reason}</code>
        {report.description ? <p className="fl-mod-queue__desc">{report.description}</p> : null}
      </td>
      <td data-label="Status">
        <Badge variant={STATUS_VARIANT[report.status]}>{report.status.replace('_', ' ')}</Badge>
      </td>
      <td data-label="Actions">
        <div className="fl-row fl-row--end">
          {onOpen ? (
            <Button variant="ghost" size="sm" onClick={() => onOpen(report)}>
              Review
            </Button>
          ) : null}
          {onAction && (report.status === 'open' || report.status === 'in_review') ? (
            <Button size="sm" onClick={() => onAction(report)}>
              Take action
            </Button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}
