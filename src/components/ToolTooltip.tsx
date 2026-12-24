import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface ToolTooltipProps {
  label: string;
  shortcut?: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'center' | 'start' | 'end';
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const ToolTooltip: React.FC<ToolTooltipProps> = ({
  label,
  shortcut,
  position = 'top',
  align = 'center',
  disabled = false,
  className = '',
  children,
}) => {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; transform: string }>({
    top: 0,
    left: 0,
    transform: 'translate(-50%, -100%)',
  });

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let effectivePos = position;
    if (effectivePos === 'top' && r.top < 42) effectivePos = 'bottom';
    else if (effectivePos === 'bottom' && vh - r.bottom < 42) effectivePos = 'top';
    else if (effectivePos === 'left' && r.left < 160) effectivePos = 'right';
    else if (effectivePos === 'right' && vw - r.right < 160) effectivePos = 'left';

    if (effectivePos === 'right') {
      setCoords({
        top: Math.max(20, Math.min(vh - 20, r.top + r.height / 2)),
        left: Math.min(vw - 12, r.right + gap),
        transform: 'translate(0, -50%)',
      });
    } else if (effectivePos === 'left') {
      setCoords({
        top: Math.max(20, Math.min(vh - 20, r.top + r.height / 2)),
        left: Math.max(12, r.left - gap),
        transform: 'translate(-100%, -50%)',
      });
    } else if (effectivePos === 'bottom') {
      const left =
        align === 'start'
          ? Math.max(12, r.left)
          : align === 'end'
            ? Math.min(vw - 12, r.right)
            : Math.max(80, Math.min(vw - 80, r.left + r.width / 2));
      const tx = align === 'start' ? '0%' : align === 'end' ? '-100%' : '-50%';
      setCoords({
        top: Math.min(vh - 12, r.bottom + gap),
        left,
        transform: `translate(${tx}, 0)`,
      });
    } else {
      const left =
        align === 'start'
          ? Math.max(12, r.left)
          : align === 'end'
            ? Math.min(vw - 12, r.right)
            : Math.max(80, Math.min(vw - 80, r.left + r.width / 2));
      const tx = align === 'start' ? '0%' : align === 'end' ? '-100%' : '-50%';
      setCoords({
        top: Math.max(12, r.top - gap),
        left,
        transform: `translate(${tx}, -100%)`,
      });
    }
  }, [position, align]);

  useEffect(() => {
    if (disabled) setVisible(false);
  }, [disabled]);

  useEffect(() => {
    if (!visible) return;
    updateCoords();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVisible(false);
    };
    const onScroll = () => setVisible(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [visible, updateCoords]);

  const show = () => {
    if (disabled) return;
    updateCoords();
    setVisible(true);
  };

  const hide = () => setVisible(false);

  return (
    <span
      ref={triggerRef}
      aria-describedby={!disabled && visible ? tooltipId : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onPointerDown={hide}
      onFocus={(e) => {
        if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
          show();
        }
      }}
      onBlur={hide}
      className={`inline-flex ${className}`}
    >
      {children}
      {!disabled &&
        visible &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            id={tooltipId}
            role="tooltip"
            style={{ top: coords.top, left: coords.left, transform: coords.transform }}
            className="pointer-events-none select-none fixed z-[9999] whitespace-nowrap rounded-lg bg-[#18191D] text-white border border-white/15 shadow-xl px-2 py-1 text-[11px] font-medium flex items-center gap-1.5"
          >
            <span>{label}</span>
            {shortcut && (
              <kbd className="px-1.5 py-0.5 rounded bg-white/15 border border-white/20 font-mono text-[10px] font-bold text-[#FDE68A] leading-none">
                {shortcut}
              </kbd>
            )}
          </span>,
          document.body,
        )}
    </span>
  );
};
