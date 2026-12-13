import React, {useMemo} from 'react';
import QRCode from 'qrcode';

interface OfflineQrCodeProps {
  value: string;
  size?: number;
  label?: string;
}

/**
 * Pure offline SVG QR code component rendered directly from the `qrcode` matrix
 * so units without Internet access can scan LAN URLs instantly from iPhone Camera.
 */
export const OfflineQrCode: React.FC<OfflineQrCodeProps> = ({value, size = 160, label}) => {
  const matrix = useMemo(() => {
    try {
      const qr = QRCode.create(value, {errorCorrectionLevel: 'M'});
      const count = qr.modules.size;
      const cells: Array<{x: number; y: number}> = [];
      for (let y = 0; y < count; y++) {
        for (let x = 0; x < count; x++) {
          if (qr.modules.get(x, y)) {
            cells.push({x, y});
          }
        }
      }
      return {count, cells};
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return (
      <div
        className="keep-light bg-white border border-[#DDD0B1] rounded-lg flex items-center justify-center text-xs text-[#6B4E3D] p-3"
        style={{width: size, height: size}}
      >
        Không thể tạo mã QR
      </div>
    );
  }

  const quietZone = 3;
  const viewBoxSize = matrix.count + quietZone * 2;

  return (
    <div className="keep-light bg-white p-2.5 rounded-lg border border-[#DDD0B1] shadow-xs inline-flex flex-col items-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        role="img"
        aria-label={label || `Mã QR kết nối ${value}`}
        shapeRendering="crispEdges"
        className="block"
      >
        <rect x="0" y="0" width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
        <path
          d={matrix.cells.map((c) => `M${c.x + quietZone},${c.y + quietZone}h1v1h-1z`).join('')}
          fill="#1B1310"
        />
      </svg>
    </div>
  );
};
