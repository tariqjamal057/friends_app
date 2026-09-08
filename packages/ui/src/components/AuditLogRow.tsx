import type { AuditLogDto } from '@friend-live/contracts';

export interface AuditLogRowProps {
  log: AuditLogDto;
}

export function AuditLogRow({ log }: AuditLogRowProps) {
  return (
    <tr>
      <td data-label="When">{new Date(log.createdAt).toLocaleString()}</td>
      <td data-label="Actor">{log.actorName ?? log.actorId?.slice(0, 8) ?? 'system'}</td>
      <td data-label="Action">
        <code className="fl-audit-row__action">{log.action}</code>
      </td>
      <td data-label="Entity">
        {log.entityType}
        {log.entityId ? <span className="fl-audit-row__entity-id"> · {log.entityId.slice(0, 8)}</span> : null}
      </td>
      <td data-label="Details" className="fl-audit-row__meta">
        {log.metaJson ? JSON.stringify(log.metaJson) : '—'}
      </td>
    </tr>
  );
}
