import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR code that opens the learner join page. Click to show it full screen for a projector. */
export function JoinQr({ url, code }: { url: string; code: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [big, setBig] = useState(false);

  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: 640, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then((d) => live && setSrc(d))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [url]);

  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);

  if (!src) return null;
  return (
    <>
      <button className="qr-thumb" onClick={() => setBig(true)} title="Show QR code full screen" aria-label="Show join QR code full screen">
        <img src={src} alt={`QR code to join room ${code}`} />
        <span>Scan to join</span>
      </button>
      {big && (
        <div className="qr-overlay" onClick={() => setBig(false)} role="dialog" aria-label="Join QR code">
          <div className="qr-card" onClick={(e) => e.stopPropagation()}>
            <h2>Scan to join</h2>
            <img src={src} alt={`QR code to join room ${code}`} />
            <div className="qr-code">{code}</div>
            <div className="qr-url">{url}</div>
            <button onClick={() => setBig(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}
