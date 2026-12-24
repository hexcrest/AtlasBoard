import React from 'react';
import { ConnectorStyle } from '../types';

export const ConnectorLineShapeIcon: React.FC<{
  style: ConnectorStyle;
  className?: string;
}> = ({ style, className = 'w-8 h-5' }) => {
  if (style === 'ORTHOGONAL') {
    return (
      <svg aria-hidden="true" viewBox="0 0 36 20" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 3 16 L 17 16 L 17 4 L 31 4" />
        <polyline points="27,1.5 32,4 27,6.5" />
      </svg>
    );
  }
  if (style === 'STRAIGHT') {
    return (
      <svg aria-hidden="true" viewBox="0 0 36 20" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="3" y1="16" x2="31" y2="4" />
        <polyline points="26,2.5 32,3.8 28.5,8.5" />
      </svg>
    );
  }
  if (style === 'CYCLICAL') {
    return (
      <svg aria-hidden="true" viewBox="0 0 36 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 8 8 A 10 6 0 0 1 27 8" />
        <polyline points="24,5 28,8.5 24,10.5" />
        <path d="M 28 12 A 10 6 0 0 1 9 12" />
        <polyline points="12,15 8,11.5 12,9.5" />
      </svg>
    );
  }
  if (style === 'SKETCH') {
    return (
      <svg aria-hidden="true" viewBox="0 0 36 20" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 3 15 Q 11 4 18 11 T 31 5" />
        <polyline points="26.5,2.5 32,4.5 28.5,9" />
      </svg>
    );
  }
  // BEZIER (curved S-curve)
  return (
    <svg viewBox="0 0 36 20" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M 3 16 C 16 16, 18 4, 31 4" />
      <polyline points="27,1.5 32,4 27,6.5" />
    </svg>
  );
};
