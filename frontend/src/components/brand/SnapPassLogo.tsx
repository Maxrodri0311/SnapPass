import React from 'react';

interface SnapPassLogoProps {
  className?: string;
  size?: number;
}

/**
 * Geometric SnapPass Brand Mark:
 * A notched prepaid pass/ticket in Snap Yellow (#FACC15) with a crisp
 * dark obsidian (#09090B) negative-space lightning bolt inside.
 */
export const SnapPassLogo: React.FC<SnapPassLogoProps> = ({
  className = '',
  size = 38,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="SnapPass Logo"
    >
      <path
        d="M14 8H50C53.3137 8 56 10.6863 56 14V24C51.5817 24 48 27.5817 48 32C48 36.4183 51.5817 40 56 40V50C56 53.3137 53.3137 56 50 56H14C10.6863 56 8 53.3137 8 50V40C12.4183 40 16 36.4183 16 32C16 27.5817 12.4183 24 8 24V14C8 10.6863 10.6863 8 14 8Z"
        fill="#FACC15"
        stroke="#09090B"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M35.5 15L21 34H31.5L28.5 49L43 30H32.5L35.5 15Z"
        fill="#09090B"
      />
    </svg>
  );
};
