import React from 'react';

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
  const posClass =
    position === 'right'
      ? 'left-full ml-2 top-1/2 -translate-y-1/2'
      : position === 'left'
        ? 'right-full mr-2 top-1/2 -translate-y-1/2'
        : position === 'bottom'
          ? `top-full mt-2 ${
              align === 'start'
                ? 'left-0'
                : align === 'end'
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2'
            }`
          : `bottom-full mb-2 ${
              align === 'start'
                ? 'left-0'
                : align === 'end'
                  ? 'right-0'
                  : 'left-1/2 -translate-x-1/2'
            }`;

  return (
    <span className={`relative inline-flex group/tip ${className}`}>
      {children}
      {!disabled && (
        <span
          role="tooltip"
          className={`pointer-events-none select-none opacity-0 scale-95 group-hover/tip:opacity-100 group-hover/tip:scale-100 group-focus-within/tip:opacity-100 group-focus-within/tip:scale-100 transition-all duration-100 delay-75 absolute z-[90] whitespace-nowrap rounded-lg bg-[#18191D] text-white border border-white/15 shadow-xl px-2 py-1 text-[11px] font-medium flex items-center gap-1.5 ${posClass}`}
        >
          <span>{label}</span>
          {shortcut && (
            <kbd className="px-1.5 py-0.5 rounded bg-white/15 border border-white/20 font-mono text-[10px] font-bold text-[#FDE68A] leading-none">
              {shortcut}
            </kbd>
          )}
        </span>
      )}
    </span>
  );
};
