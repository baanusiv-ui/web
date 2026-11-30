import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const QRCodeBox: React.FC<{ value: string; size?: number; label?: string }> = ({
  value,
  size = 120,
  label,
}) => {
  const [svgDataUrl, setSvgDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#302019',
        light: '#FFF8EB',
      },
    })
      .then((url) => {
        if (!cancelled) setSvgDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!svgDataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg border border-[#792509]/15 bg-[#FFF8EB] flex items-center justify-center text-[10px] font-mono text-[#792509]/60"
      >
        QR
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <img
        src={svgDataUrl}
        alt={label || `QR code for ${value}`}
        width={size}
        height={size}
        className="rounded-lg border border-[#792509]/20 bg-[#FFF8EB] p-1"
      />
      {label && <span className="text-[11px] font-mono text-[#302019]/75">{label}</span>}
    </div>
  );
};
