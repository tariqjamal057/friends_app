import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@friend-live/ui';
import { studioApi } from '../api/resources';

/**
 * One-click go live: creates the broadcast (the server fills in every
 * detail from the creator profile) or re-enters the existing live room,
 * then navigates straight to the broadcast desk.
 */
export function useGoLive() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goLive = useCallback(async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      const room = await studioApi.createStream({});
      navigate(`/live/${room.id}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not go live right now.';
      setError(message);
      toast(message, 'error');
      setStarting(false);
    }
  }, [navigate, starting, toast]);

  return { goLive, starting, error };
}
