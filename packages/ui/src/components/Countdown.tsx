import { useEffect, useRef, useState } from 'react';

export interface CountdownProps {
  targetAt: string;
  onComplete?: () => void;
}

function format(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function Countdown({ targetAt, onComplete }: CountdownProps) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.ceil((new Date(targetAt).getTime() - Date.now()) / 1000)),
  );
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  useEffect(() => {
    setRemaining(Math.max(0, Math.ceil((new Date(targetAt).getTime() - Date.now()) / 1000)));
    const id = setInterval(() => {
      const next = Math.max(0, Math.ceil((new Date(targetAt).getTime() - Date.now()) / 1000));
      setRemaining(next);
      if (next <= 0) {
        clearInterval(id);
        completeRef.current?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [targetAt]);

  return <span className="fl-num" style={{ fontWeight: 600 }}>{format(remaining)}</span>;
}
