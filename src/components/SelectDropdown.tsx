import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFloatingMenu } from '../hooks/useFloatingMenu';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
}

interface SelectDropdownProps<T extends string = string> {
  id?: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  icon?: React.ReactNode;
  compact?: boolean;
  align?: 'left' | 'right';
  ariaLabel?: string;
}

export function SelectDropdown<T extends string = string>({
  id,
  value,
  options,
  onChange,
  icon,
  compact = false,
  align = 'left',
  ariaLabel,
}: SelectDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(() =>
    Math.max(0, options.findIndex((o) => o.value === value)),
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const closeMenu = useCallback(() => setIsOpen(false), []);

  const floatingStyle = useFloatingMenu({
    isOpen,
    triggerRef,
    menuRef,
    align,
    matchTriggerWidth: true,
    minWidth: compact ? 120 : 160,
    maxWidth: 520,
    estimatedHeight: Math.min(260, options.length * 36 + 16),
    onOutOfView: closeMenu,
  });

  useEffect(() => {
    if (isOpen) {
      const idx = options.findIndex((o) => o.value === value);
      setHighlightedIdx(idx >= 0 ? idx : 0);
    }
  }, [isOpen, options, value]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (options.length === 0) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx((prev) => (prev - 1 + options.length) % options.length);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHighlightedIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHighlightedIdx(options.length - 1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const chosen = options[highlightedIdx];
        if (chosen) {
          onChange(chosen.value);
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      } else if (e.key === 'Tab') {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, options, highlightedIdx, onChange]);

  const current = options.find((opt) => opt.value === value) || options[0];

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        className={`flex w-full items-center justify-between gap-1.5 rounded-lg border font-semibold transition-all duration-150 active:scale-[0.98] whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2.5 text-base sm:text-sm'
        } ${
          isOpen
            ? 'border-sky-500 bg-white text-slate-900 ring-2 ring-sky-500/20 dark:bg-slate-900 dark:text-slate-100'
            : 'border-slate-200 bg-slate-50/90 text-slate-800 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-900'
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {icon && <span className="shrink-0 text-sky-600 dark:text-sky-400">{icon}</span>}
          <span className="truncate">{current?.label}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && floatingStyle && (
              <motion.ul
                ref={menuRef}
                role="listbox"
                initial={{
                  opacity: 0,
                  y: floatingStyle.placement === 'top' ? -6 : 6,
                  scale: 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: floatingStyle.placement === 'top' ? -4 : 4,
                  scale: 0.98,
                }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: floatingStyle.top,
                  bottom: floatingStyle.bottom,
                  left: floatingStyle.left,
                  width: floatingStyle.width,
                  maxHeight: Math.min(260, floatingStyle.maxHeight),
                  transformOrigin: floatingStyle.transformOrigin,
                }}
                className="z-50 overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:border-slate-700/90 dark:bg-slate-900/95"
              >
                {options.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightedIdx;
                  return (
                    <li key={opt.value} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        onMouseEnter={() => setHighlightedIdx(idx)}
                        onClick={() => {
                          onChange(opt.value);
                          setIsOpen(false);
                          triggerRef.current?.focus();
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                            : highlighted
                            ? 'bg-slate-100/90 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                            : 'text-slate-700 hover:bg-slate-100/90 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="min-w-0 truncate">{opt.label}</span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {opt.hint && (
                            <span className="font-mono text-[11px] font-normal text-slate-400 dark:text-slate-500">
                              {opt.hint}
                            </span>
                          )}
                          {selected && <Check className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
