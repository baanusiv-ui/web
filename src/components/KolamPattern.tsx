import React from 'react';
import type { KolamType } from '../types';

interface KolamPatternProps {
  patternType?: KolamType;
  color?: string;
  opacity?: number;
  size?: number;
  className?: string;
}

/**
 * Reusable lightweight SVG Kolam motif component.
 * Renders authentic Tamil pulli, sikku, kambi, geometric, floral, or festival kolam patterns
 * with zero external image dependencies.
 */
export const KolamPattern: React.FC<KolamPatternProps> = ({
  patternType = 'pulli',
  color = '#792509',
  opacity = 0.12,
  size = 96,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const patternId = `kolam-${patternType}-${uid}`;

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      width="100%"
      height="100%"
      style={{ opacity }}
    >
      <defs>
        <pattern
          id={patternId}
          width={size}
          height={size}
          patternUnits="userSpaceOnUse"
        >
          {patternType === 'pulli' && (
            <g fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round">
              <circle cx={size * 0.25} cy={size * 0.25} r="2" fill={color} stroke="none" />
              <circle cx={size * 0.75} cy={size * 0.25} r="2" fill={color} stroke="none" />
              <circle cx={size * 0.25} cy={size * 0.75} r="2" fill={color} stroke="none" />
              <circle cx={size * 0.75} cy={size * 0.75} r="2" fill={color} stroke="none" />
              <circle cx={size * 0.5} cy={size * 0.5} r="2.2" fill={color} stroke="none" />
              <path
                d={`M ${size * 0.5} ${size * 0.1} Q ${size * 0.9} ${size * 0.25} ${size * 0.5} ${size * 0.5} Q ${size * 0.1} ${size * 0.75} ${size * 0.5} ${size * 0.9}`}
              />
              <path
                d={`M ${size * 0.1} ${size * 0.5} Q ${size * 0.25} ${size * 0.1} ${size * 0.5} ${size * 0.5} Q ${size * 0.75} ${size * 0.9} ${size * 0.9} ${size * 0.5}`}
              />
            </g>
          )}

          {patternType === 'sikku' && (
            <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path
                d={`M ${size * 0.5} ${size * 0.5} L ${size * 0.32} ${size * 0.32} C ${size * 0.22} ${size * 0.22} ${size * 0.34} ${size * 0.1} ${size * 0.5} ${size * 0.1} C ${size * 0.66} ${size * 0.1} ${size * 0.78} ${size * 0.22} ${size * 0.68} ${size * 0.32} L ${size * 0.32} ${size * 0.68} C ${size * 0.22} ${size * 0.78} ${size * 0.34} ${size * 0.9} ${size * 0.5} ${size * 0.9} C ${size * 0.66} ${size * 0.9} ${size * 0.78} ${size * 0.78} ${size * 0.68} ${size * 0.68} Z`}
              />
              <path
                d={`M ${size * 0.5} ${size * 0.5} L ${size * 0.32} ${size * 0.68} C ${size * 0.22} ${size * 0.78} ${size * 0.1} ${size * 0.66} ${size * 0.1} ${size * 0.5} C ${size * 0.1} ${size * 0.34} ${size * 0.22} ${size * 0.22} ${size * 0.32} ${size * 0.32} L ${size * 0.68} ${size * 0.68} C ${size * 0.78} ${size * 0.78} ${size * 0.9} ${size * 0.66} ${size * 0.9} ${size * 0.5} C ${size * 0.9} ${size * 0.34} ${size * 0.78} ${size * 0.22} ${size * 0.68} ${size * 0.32} Z`}
              />
            </g>
          )}

          {patternType === 'kambi' && (
            <g fill="none" stroke={color} strokeWidth="1.35">
              <rect
                x={size * 0.18}
                y={size * 0.18}
                width={size * 0.64}
                height={size * 0.64}
                rx={size * 0.08}
              />
              <rect
                x={size * 0.18}
                y={size * 0.18}
                width={size * 0.64}
                height={size * 0.64}
                rx={size * 0.08}
                transform={`rotate(45 ${size / 2} ${size / 2})`}
              />
              <circle cx={size / 2} cy={size / 2} r={size * 0.08} />
            </g>
          )}

          {patternType === 'geometric' && (
            <g fill="none" stroke={color} strokeWidth="1.2">
              <polygon
                points={`${size * 0.5},${size * 0.08} ${size * 0.92},${size * 0.5} ${size * 0.5},${size * 0.92} ${size * 0.08},${size * 0.5}`}
              />
              <polygon
                points={`${size * 0.5},${size * 0.22} ${size * 0.78},${size * 0.5} ${size * 0.5},${size * 0.78} ${size * 0.22},${size * 0.5}`}
              />
              <circle cx={size * 0.5} cy={size * 0.5} r="2.2" fill={color} stroke="none" />
            </g>
          )}

          {patternType === 'floral' && (
            <g fill="none" stroke={color} strokeWidth="1.3">
              <circle cx={size / 2} cy={size / 2} r={size * 0.09} />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <path
                  key={deg}
                  d={`M ${size * 0.5} ${size * 0.41} C ${size * 0.42} ${size * 0.22}, ${size * 0.58} ${size * 0.22}, ${size * 0.5} ${size * 0.41}`}
                  transform={`rotate(${deg} ${size / 2} ${size / 2})`}
                />
              ))}
              <circle cx={size * 0.5} cy={size * 0.12} r="1.8" fill={color} stroke="none" />
            </g>
          )}

          {patternType === 'festival' && (
            <g fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round">
              <circle cx={size / 2} cy={size / 2} r={size * 0.34} strokeDasharray="3 4" />
              <polygon
                points={`${size * 0.5},${size * 0.14} ${size * 0.8},${size * 0.68} ${size * 0.2},${size * 0.68}`}
              />
              <polygon
                points={`${size * 0.5},${size * 0.86} ${size * 0.8},${size * 0.32} ${size * 0.2},${size * 0.32}`}
              />
              <circle cx={size / 2} cy={size / 2} r="2.5" fill={color} stroke="none" />
            </g>
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
};

export const KolamDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center justify-center gap-4 my-6 ${className}`} aria-hidden="true">
    <div className="h-px flex-1 bg-[#792509]/15" />
    <svg width="48" height="20" viewBox="0 0 48 20" fill="none" className="text-[#C3440C]/75 shrink-0">
      <circle cx="8" cy="10" r="1.8" fill="currentColor" />
      <circle cx="40" cy="10" r="1.8" fill="currentColor" />
      <path
        d="M24 10 L19 5 C16 2 19 0 24 0 C29 0 32 2 29 5 L19 15 C16 18 19 20 24 20 C29 20 32 18 29 15 Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M24 10 L19 15 C16 18 14 15 14 10 C14 5 16 2 19 5 L29 15 C32 18 34 15 34 10 C34 5 32 2 29 5 Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
    <div className="h-px flex-1 bg-[#792509]/15" />
  </div>
);

export const KolamCornerAccent: React.FC<{
  position?: 'top-right' | 'bottom-left';
  color?: string;
}> = ({ position = 'top-right', color = '#C3440C' }) => (
  <svg
    aria-hidden="true"
    width="36"
    height="36"
    viewBox="0 0 36 36"
    fill="none"
    className={`pointer-events-none absolute ${
      position === 'top-right' ? 'top-2 right-2' : 'bottom-2 left-2 rotate-180'
    } opacity-35`}
  >
    <circle cx="28" cy="8" r="1.6" fill={color} />
    <circle cx="20" cy="8" r="1.4" fill={color} />
    <circle cx="28" cy="16" r="1.4" fill={color} />
    <path
      d="M14 4 C24 4, 32 12, 32 22"
      stroke={color}
      strokeWidth="1.2"
      strokeDasharray="2 3"
    />
  </svg>
);
