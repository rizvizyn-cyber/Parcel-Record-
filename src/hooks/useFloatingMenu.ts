import { RefObject, useCallback, useLayoutEffect, useState } from 'react';

export interface FloatingMenuStyle {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'top' | 'bottom';
  transformOrigin: string;
}

interface UseFloatingMenuOptions {
  isOpen: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  align?: 'left' | 'right';
  minWidth?: number;
  maxWidth?: number;
  estimatedHeight?: number;
  matchTriggerWidth?: boolean;
  onOutOfView?: () => void;
}

export function useFloatingMenu({
  isOpen,
  triggerRef,
  menuRef,
  align = 'left',
  minWidth = 140,
  maxWidth = 480,
  estimatedHeight = 260,
  matchTriggerWidth = false,
  onOutOfView,
}: UseFloatingMenuOptions): FloatingMenuStyle | null {
  const [coords, setCoords] = useState<FloatingMenuStyle | null>(null);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = vv ? vv.width : document.documentElement.clientWidth || window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;

    if (rect.bottom < 0 || rect.top > vh) {
      onOutOfView?.();
      return;
    }

    const viewportPad = 12;
    const gap = 6;
    const maxAllowedWidth = Math.max(120, vw - viewportPad * 2);

    const desiredWidth = matchTriggerWidth
      ? Math.min(Math.max(rect.width, minWidth), maxWidth)
      : Math.min(minWidth, maxWidth);
    const width = Math.min(desiredWidth, maxAllowedWidth);

    const rawLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(viewportPad, Math.min(rawLeft, vw - width - viewportPad));

    const safeTop = 12;
    const safeBottom = vw < 1024 ? 76 : 14;
    const spaceBelow = vh - rect.bottom - gap - safeBottom;
    const spaceAbove = rect.top - gap - safeTop;
    const measuredHeight = menuRef.current?.scrollHeight || estimatedHeight;

    const shouldOpenAbove =
      spaceBelow < Math.min(measuredHeight, 240) && spaceAbove > spaceBelow;

    const horizOrigin = align === 'right' ? 'right' : 'left';

    if (shouldOpenAbove) {
      setCoords({
        bottom: Math.max(safeBottom, vh - rect.top + gap),
        left,
        width,
        maxHeight: Math.max(140, spaceAbove),
        placement: 'top',
        transformOrigin: `bottom ${horizOrigin}`,
      });
    } else {
      setCoords({
        top: Math.max(safeTop, rect.bottom + gap),
        left,
        width,
        maxHeight: Math.max(140, spaceBelow),
        placement: 'bottom',
        transformOrigin: `top ${horizOrigin}`,
      });
    }
  }, [
    align,
    estimatedHeight,
    matchTriggerWidth,
    maxWidth,
    menuRef,
    minWidth,
    onOutOfView,
    triggerRef,
  ]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }

    computePosition();
    const rafId = window.requestAnimationFrame(computePosition);

    window.addEventListener('resize', computePosition);
    window.addEventListener('scroll', computePosition, true);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', computePosition);
    vv?.addEventListener('scroll', computePosition);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', computePosition);
      window.removeEventListener('scroll', computePosition, true);
      vv?.removeEventListener('resize', computePosition);
      vv?.removeEventListener('scroll', computePosition);
    };
  }, [isOpen, computePosition]);

  return coords;
}
