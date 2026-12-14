import { cn } from '../cn';

export type AvatarStatus = 'online' | 'live' | 'verified' | 'none';

export interface AvatarProps {
  src?: string | null;
  alt?: string;
  size?: number;
  status?: AvatarStatus;
}

export function Avatar({ src, alt = '', size = 40, status = 'none' }: AvatarProps) {
  return (
    <span className="fl-avatar" style={{ width: size, height: size }}>
      {src ? (
        <img src={src} alt={alt} width={size} height={size} />
      ) : (
        <span
          className="fl-avatar__fallback"
          style={{
            width: size,
            height: size,
            borderRadius: '9999px',
            background: 'var(--fl-neutral-200)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--fl-neutral-500)',
            fontSize: Math.max(10, size * 0.4),
          }}
          aria-hidden="true"
        >
          {alt
            .split(/\s+/)
            .filter(Boolean)
            .map((w) => w.charAt(0).toUpperCase())
            .slice(0, 2)
            .join('') || '?'}
        </span>
      )}
      {status !== 'none' ? (
        <span className={cn('fl-avatar__status', `fl-avatar__status--${status}`)} />
      ) : null}
    </span>
  );
}
