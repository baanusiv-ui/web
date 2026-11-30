import React from 'react';

interface OfficialLogoProps {
  className?: string;
  heightClass?: string;
  withFrame?: boolean;
}

/**
 * Renders the preserved official Paanagam Café logo (/assets/aistudio/llogo_d890f730.jpg)
 * without altering proportions, lettering, knot, illustrated couple, or tagline.
 */
export const OfficialLogo: React.FC<OfficialLogoProps> = ({
  className = '',
  heightClass = 'h-12',
  withFrame = false,
}) => {
  return (
    <span
      className={`inline-flex items-center overflow-hidden rounded-lg ${
        withFrame ? 'bg-white px-2 py-1 border border-[#792509]/15' : ''
      } ${className}`}
    >
      <img
        src="/assets/aistudio/llogo_d890f730.jpg"
        alt="பானகம் — காபியும் கதையும் | Paanagam Café Official Logo"
        referrerPolicy="no-referrer"
        className={`${heightClass} w-auto object-contain object-left select-none`}
        style={{ clipPath: 'inset(0 3px 0 0)' }}
      />
    </span>
  );
};

export const OfficialKnotMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <img
    src="/favicon.svg"
    alt="Paanagam Kolam Knot Symbol"
    referrerPolicy="no-referrer"
    className={`${className} shrink-0 rounded-md`}
  />
);
