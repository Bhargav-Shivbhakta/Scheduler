import { useEffect, useRef } from 'react';
import { S } from '../copy';
import { Button } from '../ds';
import { openCamera } from './scan-camera';
import { readScan, SCAN_TIMEOUT_MS, type ScanFallback, type ScanResult } from './scan-text';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (options: { formats: string[] }) => Detector;

const detectorCtor = (): DetectorCtor | undefined =>
  (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

async function scanLoop(
  video: HTMLVideoElement,
  detector: Detector,
  eventId: string,
  stopped: () => boolean,
): Promise<ScanResult | undefined> {
  while (!stopped()) {
    const found = (await detector.detect(video).catch(() => []))[0];
    const result = found === undefined ? undefined : readScan(found.rawValue, eventId);
    if (result !== undefined && result.kind !== 'ignore') return result;
    await new Promise((r) => setTimeout(r, 300));
  }
  return undefined;
}

const denied = (e: unknown): boolean =>
  e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');

interface Props {
  readonly eventId: string;
  readonly onCode: (code: string) => void;
  readonly onFallback: (why: ScanFallback) => void;
}

/** Starts the camera, reports the first code for this exam, and always stops the camera again. */
function useScanner({ eventId, onCode, onFallback }: Props) {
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
      stream = await openCamera(navigator.mediaDevices, () => stop);
      const el = video.current;
      if (stream === undefined || el === null) return;
      el.srcObject = stream;
      await el.play().catch(() => undefined);
      const found = await scanLoop(el, new Ctor({ formats: ['qr_code'] }), eventId, () => stop);
      if (found === undefined || stop) return;
      if (found.kind === 'code') handlers.current.onCode(found.code);
      else handlers.current.onFallback('wrongEvent');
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
