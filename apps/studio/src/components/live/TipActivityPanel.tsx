import type { Tipper } from '../../pages/BroadcasterRoomPage';

export interface TipActivityProps {
  tippers: Tipper[];
  totalTokens: number;
  giftsEnabled: boolean;
  onOpenTipSettings: () => void;
}

/**
 * The Tips tab: a running ledger of this session's tips rather than chat
 * lines. Chat scrolls past, this does not — a creator checking in halfway
 * through a set wants the running total and the names on it.
 */
export function TipActivityPanel({ tippers, totalTokens, giftsEnabled, onOpenTipSettings }: TipActivityProps) {
  return (
    <>
      <div className="studio-deck__stats">
        <div className="studio-deck__stat studio-deck__stat--brand">
          <dt>Tipped this session</dt>
          <dd>{totalTokens.toLocaleString()}</dd>
        </div>
        <div className="studio-deck__stat">
          <dt>Top tippers</dt>
          <dd>{tippers.length}</dd>
        </div>
      </div>

      {giftsEnabled ? null : (
        <div className="studio-deck__card">
          <p>
            <b>Tipping is off.</b> Viewers cannot send tips in this room right now.
          </p>
        </div>
      )}

      {tippers.length === 0 ? (
        <p className="studio-deck__chat-empty">
          No tips yet this session. They show up here the moment the first one lands.
        </p>
      ) : (
        tippers.map((t, i) => (
          <div key={t.senderId} className="studio-deck__gift studio-deck__gift--orchid">
            <span aria-hidden="true">{['🥇', '🥈', '🥉'][i] ?? '💠'}</span>
            <span>
              <b>{t.senderName}</b> · {t.totalTokens.toLocaleString()} tokens
            </span>
          </div>
        ))
      )}

      <button type="button" className="studio-add-row" onClick={onOpenTipSettings}>
        Tip settings
      </button>
    </>
  );
}
