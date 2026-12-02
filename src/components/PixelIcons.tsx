import React from 'react';

export const PixelHeart: React.FC<{ filled: boolean }> = ({ filled }) => {
  const color = filled ? '#ff4f69' : '#333c57';
  const hi = filled ? '#ffd1d9' : '#4a5462';
  return (
    <svg
      className="w-4 h-4 inline-block shrink-0"
      viewBox="0 0 9 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path
        fill="#0f0e17"
        d="M1,0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"
      />
      <path
        fill={color}
        d="M1,1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1V1z"
      />
      <rect x="2" y="2" width="1" height="1" fill={hi} />
    </svg>
  );
};

export const PixelCompass: React.FC = () => (
  <svg
    className="w-10 h-10 shrink-0 pointer-events-none"
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <rect x="7" y="1" width="2" height="14" fill="#0f0e17" />
    <rect x="1" y="7" width="14" height="2" fill="#0f0e17" />
    <rect x="7" y="2" width="2" height="5" fill="#ff4f69" />
    <rect x="7" y="9" width="2" height="5" fill="#c0cbdc" />
    <rect x="2" y="7" width="5" height="2" fill="#c0cbdc" />
    <rect x="9" y="7" width="5" height="2" fill="#c0cbdc" />
    <rect x="6" y="6" width="4" height="4" fill="#ffcd75" />
    <rect x="7" y="7" width="2" height="2" fill="#0f0e17" />
  </svg>
);

export const PixelSunMark: React.FC = () => (
  <svg
    className="w-5 h-5"
    viewBox="0 0 10 10"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <rect x="4" y="0" width="2" height="2" fill="#0f0e17" />
    <rect x="4" y="8" width="2" height="2" fill="#0f0e17" />
    <rect x="0" y="4" width="2" height="2" fill="#0f0e17" />
    <rect x="8" y="4" width="2" height="2" fill="#0f0e17" />
    <rect x="3" y="3" width="4" height="4" fill="#0f0e17" />
    <rect x="4" y="4" width="2" height="2" fill="#fff3b0" />
  </svg>
);
