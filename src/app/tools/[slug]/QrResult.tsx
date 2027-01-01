'use client';

import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';

export default function QrResult({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [notice, setNotice] = useState('');

  function download() {
    try {
      if (!canvas.current) return;
      const link = document.createElement('a');
      link.href = canvas.current.toDataURL('image/png');
      link.download = 'wedding-invitation-qr.png';
      link.click();
      setNotice('Scan a printed sample before sending your invitations.');
    } catch {
      setNotice('Unable to download the image. Try a different browser or save the code directly from the preview.');
    }
  }

  return (
    <div className="text-center">
      <QRCodeCanvas
        ref={canvas}
        value={url}
        marginSize={4}
        size={1024}
        level="M"
        title="Wedding invitation QR code"
        role="img"
        aria-label="Wedding invitation QR code"
        className="mx-auto"
        style={{ width: '100%', maxWidth: 240, height: 'auto' }}
      />
      <p className="mt-4 select-text break-all text-sm">{url}</p>
      <button type="button" onClick={download} className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#933f56] px-5 py-3 text-sm font-semibold text-white hover:bg-[#783347]">
        <Download className="size-4" aria-hidden /> Download PNG
      </button>
      {notice && <p className="mt-2 text-sm text-text-secondary">{notice}</p>}
    </div>
  );
}
