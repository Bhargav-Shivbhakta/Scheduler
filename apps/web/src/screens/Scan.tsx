import { useEffect, useRef, useState } from 'react';
import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button } from '../ds';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (options: { formats: string[] }) => Detector;

const detectorCtor = (): DetectorCtor | undefined =>
  (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;

const SIX_DIGITS = /(?<!\d)\d{6}(?!\d)/;

async function scanLoop(video: HTMLVideoElement, detector: Detector, stopped: () => boolean) {
  while (!stopped()) {
    const found = (await detector.detect(video).catch(() => []))[0];
    const digits = found === undefined ? undefined : SIX_DIGITS.exec(found.rawValue)?.[0];
    if (digits !== undefined) return digits;
    await new Promise((r) => setTimeout(r, 300));
  }
  return undefined;
}

/** Runs the camera while `active`; reports the first 6-digit code and always stops the camera. */
function useScanner(active: boolean, onCode: (c: string) => void, onFail: () => void) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const Ctor = detectorCtor();
    if (!active || Ctor === undefined) return;
    let stop = false;
    let stream: MediaStream | undefined;
    const run = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const el = video.current;
      if (el === null) return;
      el.srcObject = stream;
      await el.play();
      const code = await scanLoop(el, new Ctor({ formats: ['qr_code'] }), () => stop);
      if (code !== undefined) onCode(code);
    };
    run().catch(onFail);
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active, onCode, onFail]);
  return video;
}

/** Optional QR scan. Shown only where the browser can read QR codes; typing always works. */
export function ScanButton({ onCode }: { readonly onCode: (code: string) => void }) {
  const [scanning, setScanning] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useScanner(
    scanning,
    (c) => {
      onCode(c);
      setScanning(false);
    },
    () => {
      setFailed(true);
      setScanning(false);
    },
  );
  if (detectorCtor() === undefined) return null;
  return (
    <>
      {failed ? <Notice kind="error">{S.checkin.scanFailed}</Notice> : null}
      {scanning ? (
        <video ref={video} className="app-video" muted playsInline aria-hidden="true" />
      ) : null}
      <Button variant="secondary" block onClick={() => setScanning((v) => !v)}>
        {S.checkin.scan}
      </Button>
    </>
  );
}
