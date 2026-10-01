import { CalendarPlus, ChevronDown, DoorOpen, PhoneIncoming, UsersRound, X } from 'lucide-react';
import { Button, CurrencyInput } from '@friend-live/ui';

export interface GroupChip {
  id: string;
  status: string;
  priceTokens: number;
  currentParticipants: number;
  participantLimit: number;
}

export interface StudioDockProps {
  /** Group scheduling is only offered on the public room. */
  inGroup: boolean;
  groupPrice: number;
  priceOpen: boolean;
  creating: boolean;
  onStartGroup: (schedule: boolean) => void;
  onTogglePrice: () => void;
  onPriceChange: (price: number) => void;
  onClosePrice: () => void;
  groups: GroupChip[];
  onEnterGroup: (groupId: string) => void;
  onCancelGroup: (groupId: string) => void;
  error: string | null;
  /** Ending a group returns the creator to the public stream, so it is a
   *  different intent from "end stream" and gets its own control here. */
  endingGroup: boolean;
  onEndGroup: () => void;
}

/**
 * Group control, kept on a slim bar under the stage. The design has no dock
 * here, but starting a group is something a creator does mid-show, so it
 * stays one click away rather than moving into a settings tab.
 */
export function StudioDock({
  inGroup,
  groupPrice,
  priceOpen,
  creating,
  onStartGroup,
  onTogglePrice,
  onPriceChange,
  onClosePrice,
  groups,
  onEnterGroup,
  onCancelGroup,
  error,
  endingGroup,
  onEndGroup,
}: StudioDockProps) {
  if (inGroup) {
    return (
      <div className="studio-deck__dock" role="toolbar" aria-label="Group controls">
        <span className="studio-deck__group-chip is-live">
          <UsersRound strokeWidth={1.8} aria-hidden="true" />
          You are in a private group
        </span>
        <Button size="sm" onClick={onEndGroup} loading={endingGroup}>
          End group &amp; return to stream
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="studio-deck__dock" role="toolbar" aria-label="Broadcast controls">
        <Button size="sm" variant="ghost" onClick={() => onStartGroup(true)} loading={creating}>
          <CalendarPlus size={14} strokeWidth={1.8} aria-hidden="true" /> Schedule group
        </Button>
        <div className="studio-dock__split">
          <Button
            size="sm"
            className="studio-dock__group-btn"
            onClick={() => onStartGroup(false)}
            loading={creating}
          >
            <UsersRound size={14} strokeWidth={1.8} aria-hidden="true" /> Private group ·{' '}
            {groupPrice.toLocaleString()} tokens
          </Button>
          <button
            type="button"
            className="studio-dock__caret"
            aria-expanded={priceOpen}
            aria-label="Adjust group price"
            onClick={onTogglePrice}
          >
            <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {priceOpen ? (
        <div className="studio-deck__price">
          <CurrencyInput
            label="Entry price for the next group"
            currency="tokens"
            value={groupPrice}
            min={1}
            onChange={onPriceChange}
          />
          <Button size="sm" variant="secondary" onClick={onClosePrice}>
            Done
          </Button>
        </div>
      ) : null}

      {error ? (
        <p className="studio-deck__error" role="alert">
          {error}
        </p>
      ) : null}

      {groups.length > 0 ? (
        <div className="studio-deck__groups" aria-label="Private group rooms">
          {groups.map((group) => (
            <div
              key={group.id}
              className={`studio-deck__group-chip${group.status === 'live' ? ' is-live' : ''}`}
              title={group.status}
            >
              <DoorOpen strokeWidth={1.8} aria-hidden="true" />
              <span>{group.priceTokens.toLocaleString()} tokens</span>
              <span>
                {group.participantLimit > 0
                  ? `${group.currentParticipants}/${group.participantLimit}`
                  : `${group.currentParticipants} joined`}
              </span>
              {group.status === 'live' ? (
                <button type="button" onClick={() => onEnterGroup(group.id)}>
                  Enter
                  <PhoneIncoming size={12} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null}
              {group.status === 'scheduled' ? (
                <button
                  type="button"
                  className="studio-deck__group-cancel"
                  aria-label="Cancel scheduled group"
                  onClick={() => onCancelGroup(group.id)}
                >
                  <X size={13} strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
