import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { ImagePlus, Loader2, SendHorizontal, Smile, X } from 'lucide-react';
import { resolveMediaUrl, uploadImage } from '../../api/resources';

export interface MessageComposerProps {
  disabled?: boolean;
  disabledReason?: string;
  onSend: (content: string, attachment?: { url: string; mime?: string; size?: number }) => void;
  onError: (message: string) => void;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const QUICK_EMOJI = ['😀', '😂', '🥰', '😍', '👍', '👏', '🎉', '💜', '🔥', '🙏', '✨', '👀'];

/**
 * Text composer with an inline emoji tray and image attachment.
 *
 * Image picking validates size and type up front so an oversized or
 * unsupported file fails before consuming an upload; the server re-checks
 * both when the message is actually sent.
 */
export function MessageComposer({ disabled, disabledReason, onSend, onError }: MessageComposerProps) {
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<{ url: string; file: File } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const canSend = !disabled && !uploading && (Boolean(draft.trim()) || Boolean(preview));

  function submit() {
    if (!canSend) return;
    if (preview) {
      onSend('', { url: preview.url, mime: preview.file.type, size: preview.file.size });
      setPreview(null);
      setDraft('');
      return;
    }
    onSend(draft.trim());
    setDraft('');
    setEmojiOpen(false);
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError('Only images can be shared here.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      onError('Images must be 10 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadImage(file);
      setPreview({ url: uploaded.url, file });
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  if (disabled) {
    return (
      <div className="fl-dm-composer fl-dm-composer--disabled">
        <p className="fl-hint">{disabledReason ?? 'You cannot send messages in this conversation.'}</p>
      </div>
    );
  }

  return (
    <div className="fl-dm-composer">
      {preview ? (
        <div className="fl-dm-composer__preview">
          <img src={resolveMediaUrl(preview.url)} alt="" />
          <div className="fl-dm-composer__preview-meta">
            <strong>{preview.file.name}</strong>
            <span className="fl-hint">
              {uploading ? 'Uploading…' : `${(preview.file.size / 1024).toFixed(0)} KB ready to send`}
            </span>
          </div>
          <button
            type="button"
            className="fl-dm-composer__preview-x"
            aria-label="Remove attachment"
            onClick={() => setPreview(null)}
          >
            <X size={15} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {emojiOpen ? (
        <div className="fl-dm-emoji" role="group" aria-label="Quick emoji">
          {QUICK_EMOJI.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setDraft((v) => `${v}${emoji}`)}
              aria-label={`Insert ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}

      <div className="fl-dm-composer__row">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="fl-dm-composer__file"
          onChange={(e) => void pick(e)}
          tabIndex={-1}
          aria-hidden="true"
        />
        <button
          type="button"
          className="fl-dm-composer__btn"
          aria-label="Attach an image"
          title="Attach an image"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          <ImagePlus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="fl-dm-composer__btn"
          aria-label="Insert emoji"
          title="Insert emoji"
          aria-expanded={emojiOpen}
          onClick={() => setEmojiOpen((v) => !v)}
        >
          <Smile size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <textarea
          className="fl-dm-composer__input"
          rows={1}
          value={draft}
          placeholder="Write a message…"
          aria-label="Message"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          className="fl-dm-composer__send"
          aria-label="Send message"
          onClick={submit}
          disabled={!canSend}
        >
          {uploading ? (
            <Loader2 size={17} strokeWidth={2.2} aria-hidden="true" className="fl-dm-spin" />
          ) : (
            <SendHorizontal size={17} strokeWidth={2.2} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
