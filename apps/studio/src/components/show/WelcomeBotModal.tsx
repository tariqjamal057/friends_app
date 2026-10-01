import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BOT_AUDIENCE_LABELS,
  BOT_EMOJI,
  MAX_BOT_RULES,
  type BotAudience,
  type BotRule,
} from '@friend-live/contracts';
import { Button, Modal, useToast } from '@friend-live/ui';
import { studioBotsApi } from '../../api/resources';

const ALL_AUDIENCES = Object.keys(BOT_AUDIENCE_LABELS) as BotAudience[];

export interface BotToConfigure {
  key: string;
  title: string;
  /** CSS gradient for the modal's icon tile, matching the card. */
  icon: string;
}

interface DraftRule {
  audiences: BotAudience[];
  message: string;
}

function toDraft(rules: BotRule[]): DraftRule[] {
  if (rules.length > 0) {
    return rules.map((r) => ({ audiences: [...r.audiences], message: r.message }));
  }
  // A first-run default: greet guests, which is who a new room actually has.
  return [
    {
      audiences: ['guests', 'no_tokens'],
      message: 'Welcome {username}! Please read the room rules :wave:',
    },
  ];
}

/**
 * Welcome bot configuration. The shape of a rule is "who hears it" plus
 * "what it says", and rules are tried top to bottom — so the order in the
 * tab strip is meaningful, and the copy says so rather than leaving a
 * creator to guess why a VIP got the default greeting.
 */
export function WelcomeBotModal({
  bot,
  rules = [],
  onClose,
  onSaved,
}: {
  bot: BotToConfigure | null;
  rules?: BotRule[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<DraftRule[]>([]);
  const [active, setActive] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!bot) return;
    setDrafts(toDraft(rules));
    setActive(0);
  }, [bot, rules]);

  if (!bot) return null;
  const rule = drafts[active] ?? { audiences: [], message: '' };

  function patchRule(next: Partial<DraftRule>) {
    setDrafts((prev) => prev.map((d, i) => (i === active ? { ...d, ...next } : d)));
  }

  function addRule() {
    if (drafts.length >= MAX_BOT_RULES) return;
    setDrafts((prev) => [...prev, { audiences: ['guests'], message: 'Hello {username}!' }]);
    setActive(drafts.length);
  }

  function removeRule(index: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
    setActive((a) => Math.min(a, Math.max(drafts.length - 2, 0)));
  }

  async function save() {
    setSaving(true);
    try {
      await studioBotsApi.setRules('welcome', drafts);
      toast('Welcome bot saved.', 'success');
      onSaved();
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save the welcome bot.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const available = ALL_AUDIENCES.filter((a) => !rule.audiences.includes(a));

  return (
    <Modal open onClose={onClose} title={bot.title}>
      <div className="fl-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span
            className="studio-bot__icon"
            style={{ background: bot.icon, width: 56, height: 56 }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M11 11.5V6a1.5 1.5 0 1 1 3 0v5.5" />
              <path d="M14 11.5V8.5a1.5 1.5 0 1 1 3 0V13" />
              <path d="M17 12.5a1.5 1.5 0 1 1 3 0V15a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-2.5a1.5 1.5 0 1 1 3 0V14" />
            </svg>
          </span>
          <div>
            <h2 style={{ margin: 0, fontFamily: 'var(--fl-font-display)', fontSize: 20, fontWeight: 700 }}>
              {bot.title}
            </h2>
            <p className="studio-panel__note" style={{ margin: 0 }}>
              by Friend Live
            </p>
          </div>
        </div>

        <p className="studio-panel__note">
          Sends your message to every user who enters your room — a greeting, an announcement,
          or the room rules. Add up to {MAX_BOT_RULES} rules to say different things to different
          kinds of viewer. Rules are tried from the first tab onwards, so put your most specific
          message first. Viewers who are only watching in invisible mode are never messaged.
        </p>

        <div className="studio-panel__note" style={{ padding: 12, borderRadius: 12, background: 'var(--fl-brand-wash)', color: 'var(--fl-brand-800)' }}>
          <b>Tags:</b>{' '}
          <code className="studio-inline-code">{'{username}'}</code> mentions the person who just
          entered ·{' '}
          {BOT_EMOJI.slice(0, 3).map((e) => (
            <code key={e.code} className="studio-inline-code">
              {e.code.trim()}
            </code>
          ))}{' '}
          add an emoji.
        </div>

        <div className="studio-rule-tabs">
          {drafts.map((_, i) => (
            <div key={i} className={i === active ? 'is-active' : undefined}>
              <button type="button" onClick={() => setActive(i)}>
                Rule {i + 1}
              </button>
              {drafts.length > 1 ? (
                <button
                  type="button"
                  className="studio-rule-delete"
                  aria-label={`Delete rule ${i + 1}`}
                  onClick={() => removeRule(i)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
          {drafts.length < MAX_BOT_RULES ? (
            <button type="button" className="studio-rule-add" onClick={addRule}>
              Add +
            </button>
          ) : null}
        </div>

        <div>
          <p className="studio-panel__label">Send to</p>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 6,
              marginTop: 6,
              padding: 10,
              border: '1px solid var(--studio-line)',
              borderRadius: 12,
              background: 'var(--studio-panel-raised)',
            }}
          >
            {rule.audiences.length === 0 ? (
              <span className="studio-panel__note">Pick at least one audience below.</span>
            ) : (
              rule.audiences.map((a) => (
                <span key={a} className="studio-chip">
                  {BOT_AUDIENCE_LABELS[a]}
                  <button
                    type="button"
                    aria-label={`Remove ${BOT_AUDIENCE_LABELS[a]}`}
                    onClick={() => patchRule({ audiences: rule.audiences.filter((x) => x !== a) })}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {available.map((a) => (
              <button
                key={a}
                type="button"
                className="studio-chip studio-chip--add"
                onClick={() => patchRule({ audiences: [...rule.audiences, a] })}
              >
                + {BOT_AUDIENCE_LABELS[a]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <p className="studio-panel__label">Message</p>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                type="button"
                className="studio-chip"
                onClick={() => patchRule({ message: rule.message + '{username}' })}
              >
                + {'{username}'}
              </button>
              {BOT_EMOJI.map((e) => (
                <button
                  key={e.code}
                  type="button"
                  className="studio-chip"
                  aria-label={`Insert ${e.emoji}`}
                  onClick={() => patchRule({ message: rule.message + e.code })}
                >
                  {e.emoji}
                </button>
              ))}
            </div>
          </div>
          <textarea
            className="studio-field"
            rows={3}
            maxLength={300}
            value={rule.message}
            onChange={(e) => patchRule({ message: e.target.value })}
            aria-label="Welcome message"
          />
        </div>

        <div>
          <p className="studio-panel__label">Preview</p>
          <div className="studio-bot-preview">
            <b>You</b>
            <span>{previewText(rule.message)}</span>
          </div>
        </div>

        <div className="fl-row" style={{ justifyContent: 'space-between' }}>
          <span className="studio-panel__note">
            {drafts.length} of {MAX_BOT_RULES} rules
          </span>
          <div className="fl-row" style={{ gap: 'var(--fl-space-2)' }}>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              Save
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** The same substitution the server performs, so the preview cannot lie. */
function previewText(template: string): string {
  let out = template.replace(/\{username\}/g, '@viewer');
  const emoji: Record<string, string> = {
    ':inlove:': '😍',
    ':wave:': '👋',
    ':heart:': '💜',
    ':fire:': '🔥',
    ':sparkles:': '✨',
  };
  for (const [code, glyph] of Object.entries(emoji)) out = out.split(code).join(glyph);
  return out;
}
