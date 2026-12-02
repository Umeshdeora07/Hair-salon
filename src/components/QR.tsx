import qrcode from 'qrcode-generator';

/** Scannable QR code drawn as one SVG path (crisp at any size, no image download). */
export function QR({ text, size = 200, label }: { text: string; size?: number; label?: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n + 8} ${n + 8}`} shapeRendering="crispEdges" role="img" aria-label={label ?? 'QR code'} style={{ background: '#fff', borderRadius: 12, display: 'block', margin: '0 auto' }}>
      <path d={d} fill="#111" />
    </svg>
  );
}

export function upiLink(upiId: string, payee: string, amount: number, note: string) {
  const p = new URLSearchParams({ pa: upiId, pn: payee, am: amount.toFixed(2), cu: 'INR', tn: note });
  return `upi://pay?${p.toString()}`;
}
