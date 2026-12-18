import qrcode from 'qrcode-generator';

/**
 * The check-in QR, drawn from the server's payload. Decoration for the camera only: it is
 * hidden from screen readers, because the 6 digits beside it say the same thing (R-UX-062). It is
 * drawn dark on light whatever the theme, so a scanner can read it.
 */
export function QrCode({ value }: { readonly value: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  const cells: string[] = [];
  for (let y = 0; y < n; y += 1)
    for (let x = 0; x < n; x += 1) if (qr.isDark(y, x)) cells.push(`M${x + 2} ${y + 2}h1v1h-1z`);
  return (
    <svg className="app-qr" viewBox={`0 0 ${n + 4} ${n + 4}`} aria-hidden="true" focusable="false">
      <rect width={n + 4} height={n + 4} fill="#fff" />
      <path d={cells.join('')} fill="#000" />
    </svg>
  );
}
