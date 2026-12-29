import React, { useEffect, useId, useRef } from 'react';

const POPOVER_EVENT = 'fs-popover-open';

interface UseAnchoredPopoverOptions {
  open: boolean;
  onClose: () => void;
  containerRef: React.RefObject<HTMLElement | null>;
}

/**
 * Coordinates single-open popover state across toolbars and handles
 * outside pointerdown and Escape dismissal.
 */
export function useAnchoredPopover({
  open,
  onClose,
  containerRef,
}: UseAnchoredPopoverOptions) {
  const id = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    // Notify other open popovers to close
    window.dispatchEvent(new CustomEvent(POPOVER_EVENT, { detail: id }));

    const handleOtherOpen = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail !== id) onCloseRef.current();
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        onCloseRef.current();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener(POPOVER_EVENT, handleOtherOpen);
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(POPOVER_EVENT, handleOtherOpen);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, id, containerRef]);
}

export interface AnchoredPopoverProps {
  open: boolean;
  onClose: () => void;
  containerRef: React.RefObject<HTMLElement | null>;
  align?: 'left' | 'right' | 'center';
  side?: 'bottom' | 'top';
  role?: 'menu' | 'dialog';
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

export const AnchoredPopover: React.FC<AnchoredPopoverProps> = ({
  open,
  onClose,
  containerRef,
  align = 'left',
  side = 'bottom',
  role = 'menu',
  ariaLabel,
  className = '',
  style,
  children,
}) => {
  useAnchoredPopover({ open, onClose, containerRef });

  if (!open) return null;

  const sideClass = side === 'top' ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top';
  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'left-0';

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      style={style}
      className={`absolute z-50 ${sideClass} ${alignClass} rounded-xl bg-[#1b1d23]/98 backdrop-blur-md border border-[#323642] shadow-2xl shadow-black/65 text-[#eceef2] animate-popover-in ${className}`}
    >
      {children}
    </div>
  );
};
