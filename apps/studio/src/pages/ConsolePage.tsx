import { Navigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, IndianRupee, Radio, Users, Wifi } from 'lucide-react';
import { useGoLive } from '../lib/useGoLive';
import { useApi } from '../lib/useApi';
import { studioApi } from '../api/resources';
import { ConsolePanels, ConsoleTabs, normalizeTab, type ConsoleTab } from '../components/ConsoleTabs';

export function ConsolePage() {
  const { goLive, starting, error: goLiveError } = useGoLive();
  const { data: overview } = useApi(() => studioApi.overview());
  const { data: rates } = useApi(() => studioApi.rates());
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = normalizeTab(searchParams.get('tab'));

  const liveRoom = overview?.liveRoom ?? null;
  const setTab = (next: ConsoleTab) => setSearchParams({ tab: next }, { replace: true });

  if (searchParams.get('tab') === 'details') {
    return <Navigate to="/settings/profile" replace />;
  }

  // The Broadcast Center brings its own launcher in a sticky footer, so the
  // strip's launchpad would put two go-live heroes on one page. The strip
  // still heads every other tab, where it is the point of the view.
  const showStrip = tab !== 'broadcast';

  return (
    <div className="studio-page studio-console">
      {showStrip ? (
        <div className="studio-broadcast">
          <section className="studio-broadcast__panel" aria-label="Broadcast">
            <div className="studio-panel-heading">
              <div><span className="studio-live-dot" /> <span>{liveRoom ? 'On air' : 'Broadcast'}</span></div>
              <span className="studio-panel-heading__meta">{liveRoom ? 'LIVE' : 'OFFLINE'}</span>
            </div>
            <div className="studio-broadcast__cam">
              <div className="studio-launchpad">
                <div className="studio-launchpad__scrim" aria-hidden="true" />
                <div className="studio-launchpad__content">
                  {liveRoom ? (
                    <>
                      <p className="studio-launchpad__kicker">You're on air</p>
                      <h1>{liveRoom.title}</h1>
                      <button type="button" className="studio-launchpad__resume" onClick={() => void goLive()} disabled={starting}>
                        <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{starting ? 'Returning…' : 'Return to your room'}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="studio-launchpad__go"
                        onClick={() => void goLive()}
                        disabled={starting}
                        aria-busy={starting || undefined}
                        aria-label="Go live now"
                      >
                        <Radio size={44} strokeWidth={1.6} aria-hidden="true" />
                      </button>
                      <span className="studio-launchpad__label" aria-hidden="true">
                        {starting ? 'GOING LIVE…' : 'GO LIVE'}
                      </span>
                      <p className="studio-launchpad__sub">One click and you're on air — your room, pricing and audience are handled for you.</p>
                      {goLiveError ? (
                        <p className="fl-error" role="alert">{goLiveError}</p>
                      ) : null}
                      <div className="studio-launchpad__status">
                        <span><Wifi size={13} strokeWidth={1.8} aria-hidden="true" /> Studio online</span>
                        <span>
                          <IndianRupee size={13} strokeWidth={1.8} aria-hidden="true" />
                          {rates && rates.groupRoomPriceTokens > 0 ? `Pricing saved · ${rates.groupRoomPriceTokens} tokens` : 'Default pricing set'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="studio-audience-panel" aria-label="Public room">
            <div className="studio-panel-heading">
              <div><span className="studio-panel-icon"><Users size={16} strokeWidth={1.8} aria-hidden="true" /></span> Public room</div>
              <span className="studio-panel-heading__meta">{liveRoom ? 'LIVE' : 'IDLE'}</span>
            </div>
            <div className="studio-chat-empty">
              <span className="studio-chat-empty__icon">✦</span>
              <strong>Your audience will appear here</strong>
              <span>Chat, tips, and requests stay close while you broadcast.</span>
            </div>
            <div className="studio-chat-composer"><span>Public message...</span><button type="button" aria-label="Send message">↗</button></div>
          </section>

          <aside className="studio-users-panel" aria-label="Viewers">
            <div className="studio-panel-heading"><div><span className="studio-panel-icon"><Users size={16} strokeWidth={1.8} aria-hidden="true" /></span> Users <strong>{liveRoom?.currentParticipants ?? 0}</strong></div></div>
            <div className="studio-users-empty"><span className="studio-users-empty__number">{liveRoom?.currentParticipants ?? 0}</span><span>viewers in your room</span></div>
            <div className="studio-users-footer"><span>Top tippers</span><span aria-hidden="true">⌄</span></div>
          </aside>
        </div>
      ) : null}

      <ConsoleTabs value={tab} onChange={setTab} />
      <ConsolePanels tab={tab} overview={overview} rates={rates} />
    </div>
  );
}
