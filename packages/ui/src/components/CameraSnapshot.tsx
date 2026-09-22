import { useEffect, useRef, useState } from 'react';
import { Button } from './Button';
import { cn } from '../cn';

export interface CameraSnapshotProps {
  /** Called with a JPEG file captured from the camera. */
  onCapture: (file: File) => void;
  /** Label describing what to capture. */
  label?: string;
  hint?: string;
  disabled?: boolean;
}

/**
 * Webcam capture widget: live preview from the user's camera with a
 * snapshot button that emits the captured frame as a file.
 */
export function CameraSnapshot({ onCapture, label = 'Camera snapshot', hint, disabled }: CameraSnapshotProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [shotUrl, setShotUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLive(false);
  };

  useEffect(() => stopStream, []);

  async function startCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setLive(true);
    } catch {
      setError('Camera access was denied or is unavailable. Allow camera permission and try again.');
    }
  }

  function startCameraClick() {
    setShotUrl(null);
    void startCamera();
  }

  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg');
    setShotUrl(dataUrl);
    canvas.toBlob((blob) => {
      if (!blob) {
        setError('Could not capture the photo. Please try again.');
        return;
      }
      stopStream();
      onCapture(new File([blob], 'camera-snapshot.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  }

  return (
    <div className="fl-camera">
      <div className="fl-row" style={{ gap: 'var(--fl-space-3)', alignItems: 'center' }}>
        {shotUrl ? (
          <>
            <Button type="button" variant="secondary" onClick={startCameraClick} disabled={disabled}>
              📷 Retake
            </Button>
            <span className="fl-muted" style={{ alignSelf: 'center' }}>✓ Snapshot ready</span>
          </>
        ) : (
          <Button type="button" variant="secondary" onClick={live ? capture : startCameraClick} disabled={disabled}>
            {live ? '📸 Capture' : '📷 Take Snapshot'}
          </Button>
        )}
      </div>
      {hint && !shotUrl ? <p className="fl-hint">{hint}</p> : null}
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn('fl-camera__preview', !live && 'fl-hidden')}
        aria-label={label}
      />
      {shotUrl ? <img src={shotUrl} alt="Captured snapshot" className="fl-camera__preview" width={320} /> : null}
      {error ? <p className="fl-error" role="alert">{error}</p> : null}
    </div>
  );
}
