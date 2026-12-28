/**
 * Opens the camera. If the person (or the 15 second timer) has already left the scanner by the
 * time the permission prompt is answered, the stream is stopped at once and nothing is returned,
 * so a camera never stays on behind a closed scanner (T-57).
 */
export async function openCamera(
  media: Pick<MediaDevices, 'getUserMedia'>,
  stopped: () => boolean,
): Promise<MediaStream | undefined> {
  const stream = await media.getUserMedia({ video: { facingMode: 'environment' } });
  if (!stopped()) return stream;
  stream.getTracks().forEach((t) => t.stop());
  return undefined;
}
