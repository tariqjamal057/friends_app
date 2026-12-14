import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@friend-live/ui';
import { studioApi } from '../api/resources';

/**
 * One-click go live: creates the broadcast (the server fills in every
 * detail from the creator profile) or re-enters the existing live room,
 * then navigates straight to the broadcast desk.
 *
 * `overrides` is the pre-flight modal's contribution — a title, category and
 * language. Every other caller passes nothing, and nothing changes for them:
 * the server still derives the room from the profile.
 */
export function useGoLive(onStarted?: () => void) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goLive = useCallback(
    async (overrides: { title?: string; categoryId?: string; language?: string } = {}) => {
      if (starting) return;
      setStarting(true);
      setError(null);
      try {
        const room = await studioApi.createStream(overrides);
        onStarted?.();
        navigate(`/live/${room.id}`);
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not go live right now.';
        setError(message);
        toast(message, 'error');
      } finally {
        setStarting(false);
      }
    },
    [navigate, starting, toast, onStarted],
  );

  return { goLive, starting, error };
}
