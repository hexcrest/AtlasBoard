import React from 'react';
import { ConnectorArrowEnd, ConnectorDashStyle, ConnectorStyle } from '../types';

export const CONNECTOR_LINE_TYPE_OPTIONS: Array<{ style: ConnectorStyle; label: string }> = [
  { style: 'STRAIGHT', label: 'Straight' },
  { style: 'ORTHOGONAL', label: 'Elbow' },
  { style: 'BEZIER', label: 'Bendy' },
  { style: 'CYCLICAL', label: 'Cyclical' },
  { style: 'SKETCH', label: 'Sketch' },
];

export const CONNECTOR_ARROW_OPTIONS: Array<{ kind: ConnectorArrowEnd; label: string }> = [
  { kind: 'NONE', label: 'None' },
  { kind: 'ARROW', label: 'Arrow' },
  { kind: 'TRIANGLE_FILLED', label: 'Solid Triangle' },
  { kind: 'TRIANGLE_HOLLOW', label: 'Hollow Triangle' },
  { kind: 'OPEN_V', label: 'Open V' },
  { kind: 'BAR', label: 'Bar / Tee' },
  { kind: 'DIAMOND_FILLED', label: 'Solid Diamond' },
  { kind: 'DIAMOND_HOLLOW', label: 'Hollow Diamond' },
  { kind: 'CIRCLE_FILLED', label: 'Dot' },
];

export const CONNECTOR_DASH_OPTIONS: Array<{ style: ConnectorDashStyle; label: string; dashArray?: string }> = [
  { style: 'solid', label: 'Solid' },
  { style: 'dashed', label: 'Dashed', dashArray: '6 4' },
  { style: 'long-dash', label: 'Long Dash', dashArray: '11 5' },
  { style: 'dash-dot', label: 'Dash Dot', dashArray: '8 3 2 3' },
  { style: 'dotted', label: 'Dotted', dashArray: '2 4' },
  { style: 'tight-dot', label: 'Fine Dots', dashArray: '1.5 2.5' },
];

export const ENDPOINT_SCALES = [0.5, 1, 1.5, 2] as const;

export function connectorDashArray(style?: ConnectorDashStyle, legacyDashed?: boolean): string | undefined {
  const effective = style || (legacyDashed ? 'dashed' : 'solid');
  return CONNECTOR_DASH_OPTIONS.find((d) => d.style === effective)?.dashArray;
}

export function connectorMarkerId(end: ConnectorArrowEnd | undefined, scale = 1): string | undefined {
  if (!end || end === 'NONE') return undefined;
  const s = ENDPOINT_SCALES.includes(scale as (typeof ENDPOINT_SCALES)[number]) ? scale : 1;
  return `url(#conn-mk-${end}-${String(s).replace('.', '_')})`;
}

export const ConnectorSvgDefs: React.FC = () => (
  <defs>
    {ENDPOINT_SCALES.map((scale) => {
      const sKey = String(scale).replace('.', '_');
      const size = Math.max(4, 6.5 * scale);
      return (
        <React.Fragment key={sKey}>
          <marker id={`conn-mk-ARROW-${sKey}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth={size} markerHeight={size} orient="auto-start-reverse">
            <path d="M 0.5 1.5 L 9.5 5 L 0.5 8.5 L 2.8 5 z" fill="context-stroke" />
          </marker>
          <marker id={`conn-mk-TRIANGLE_FILLED-${sKey}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth={size} markerHeight={size} orient="auto-start-reverse">
            <path d="M 0.5 1 L 9.5 5 L 0.5 9 z" fill="context-stroke" />
          </marker>
          <marker id={`conn-mk-TRIANGLE_HOLLOW-${sKey}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth={size} markerHeight={size} orient="auto-start-reverse">
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#FFFFFF" stroke="context-stroke" strokeWidth="1.5" />
          </marker>
          <marker id={`conn-mk-OPEN_V-${sKey}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth={size} markerHeight={size} orient="auto-start-reverse">
            <path d="M 1.5 1.5 L 8.8 5 L 1.5 8.5" fill="none" stroke="context-stroke" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
          <marker id={`conn-mk-BAR-${sKey}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth={size} markerHeight={size} orient="auto-start-reverse">
            <line x1="8" y1="1" x2="8" y2="9" stroke="context-stroke" strokeWidth="2.1" strokeLinecap="round" />
          </marker>
          <marker id={`conn-mk-DIAMOND_FILLED-${sKey}`} viewBox="0 0 12 10" refX="10" refY="5" markerWidth={size * 1.15} markerHeight={size} orient="auto-start-reverse">
            <path d="M 1 5 L 6 1.5 L 11 5 L 6 8.5 z" fill="context-stroke" />
          </marker>
          <marker id={`conn-mk-DIAMOND_HOLLOW-${sKey}`} viewBox="0 0 12 10" refX="10" refY="5" markerWidth={size * 1.15} markerHeight={size} orient="auto-start-reverse">
            <path d="M 1.5 5 L 6 1.5 L 10.5 5 L 6 8.5 z" fill="#FFFFFF" stroke="context-stroke" strokeWidth="1.5" />
          </marker>
          <marker id={`conn-mk-CIRCLE_FILLED-${sKey}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth={size * 0.85} markerHeight={size * 0.85} orient="auto-start-reverse">
            <circle cx="5" cy="5" r="3.4" fill="context-stroke" />
          </marker>
        </React.Fragment>
      );
    })}
  </defs>
);

export const ConnectorArrowEndIcon: React.FC<{
  kind: ConnectorArrowEnd;
  flip?: boolean;
  className?: string;
}> = ({ kind, flip = false, className = 'w-7 h-3.5' }) => {
  if (kind === 'NONE') {
    return <span className="text-[11px] font-medium">None</span>;
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 30 12"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      fill="none"
    >
      <line x1="2" y1="6" x2="21" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      {kind === 'ARROW' && <path d="M18 2 L27 6 L18 10 L20.5 6 Z" fill="currentColor" />}
      {kind === 'TRIANGLE_FILLED' && <path d="M18 2 L27 6 L18 10 Z" fill="currentColor" />}
      {kind === 'TRIANGLE_HOLLOW' && <path d="M18 2 L27 6 L18 10 Z" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.6" />}
      {kind === 'OPEN_V' && <path d="M19 2 L27 6 L19 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
      {kind === 'BAR' && <line x1="24" y1="1.5" x2="24" y2="10.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />}
      {kind === 'DIAMOND_FILLED' && <path d="M17 6 L22.5 2 L28 6 L22.5 10 Z" fill="currentColor" />}
      {kind === 'DIAMOND_HOLLOW' && <path d="M17 6 L22.5 2 L28 6 L22.5 10 Z" fill="#FFFFFF" stroke="currentColor" strokeWidth="1.5" />}
      {kind === 'CIRCLE_FILLED' && <circle cx="24" cy="6" r="3.2" fill="currentColor" />}
    </svg>
  );
};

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
