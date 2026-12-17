import { useEffect, useRef } from 'react';
import { S } from '../copy';
import { Button } from '../ds';
import { digitsOf, SCAN_TIMEOUT_MS, type ScanFallback } from './scan-text';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (options: { formats: string[] }) => Detector;

const detectorCtor = (): DetectorCtor | undefined =>
  (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

async function scanLoop(video: HTMLVideoElement, detector: Detector, stopped: () => boolean) {
  while (!stopped()) {
    const found = (await detector.detect(video).catch(() => []))[0];
    const digits = found === undefined ? undefined : digitsOf(found.rawValue);
    if (digits !== undefined) return digits;
    await new Promise((r) => setTimeout(r, 300));
  }
  return undefined;
}

const denied = (e: unknown): boolean =>
  e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');

interface Props {
  readonly onCode: (code: string) => void;
  readonly onFallback: (why: ScanFallback) => void;
}

/** Starts the camera, reports the first 6-digit code, and always stops the camera again. */
function useScanner({ onCode, onFallback }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onCode, onFallback });
  handlers.current = { onCode, onFallback };
  useEffect(() => {
    const Ctor = detectorCtor();
    if (Ctor === undefined || navigator.mediaDevices?.getUserMedia === undefined) {
      handlers.current.onFallback('unsupported');
      return;
    }
    let stop = false;
    let stream: MediaStream | undefined;
    const timer = setTimeout(() => {
      stop = true;
      handlers.current.onFallback('timeout');
    }, SCAN_TIMEOUT_MS);
    const run = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const el = video.current;
      if (el === null || stop) return;
      el.srcObject = stream;
      await el.play().catch(() => undefined);
      const code = await scanLoop(el, new Ctor({ formats: ['qr_code'] }), () => stop);
      if (code !== undefined && !stop) handlers.current.onCode(code);
    };
    run().catch((e: unknown) => {
      if (!stop) handlers.current.onFallback(denied(e) ? 'denied' : 'error');
    });
    return () => {
      stop = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return video;
}

/**
 * The in-app QR scanner. The picture is decoration; the words say what is happening, and
 * "Enter code instead" is always one tap away.
 */
export function Scanner(props: Props) {
  const video = useScanner(props);
  return (
    <div className="app-stack">
      <video ref={video} className="app-video" muted playsInline aria-hidden="true" />
      <p className="app-text" role="status">
        {S.checkin.scanning}
      </p>
      <Button variant="secondary" block onClick={() => props.onFallback('manual')}>
        {S.checkin.enterInstead}
      </Button>
    </div>
  );
}
