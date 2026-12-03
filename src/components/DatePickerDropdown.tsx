import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFloatingMenu } from '../hooks/useFloatingMenu';
import { formatNiceDate, shiftDateStr } from '../utils/format';

interface DatePickerDropdownProps {
  id?: string;
  value: string; // YYYY-MM-DD
  maxDate: string; // YYYY-MM-DD
  lockedDays?: string[];
  onChange: (nextDate: string) => void;
}

function toMonthStr(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function addMonths(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const DatePickerDropdown: React.FC<DatePickerDropdownProps> = ({
  id,
  value,
  maxDate,
  lockedDays = [],
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => toMonthStr(value || maxDate));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setIsOpen(false), []);

  const floatingStyle = useFloatingMenu({
    isOpen,
    triggerRef,
    menuRef,
    align: 'left',
    matchTriggerWidth: true,
    minWidth: 260,
    maxWidth: 520,
    estimatedHeight: 340,
    onOutOfView: closeMenu,
  });

  useEffect(() => {
    if (value) {
      setViewMonth(toMonthStr(value));
    }
  }, [value]);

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
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const yesterday = useMemo(() => shiftDateStr(maxDate, -1), [maxDate]);
  const twoDaysAgo = useMemo(() => shiftDateStr(maxDate, -2), [maxDate]);
  const maxMonth = toMonthStr(maxDate);

  const calendarGrid = useMemo(() => {
    const [year, month] = viewMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const leadingBlanks = new Date(year, month - 1, 1).getDay();
    const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    });

    const cells: { day: number; dateStr: string; disabled: boolean; isLocked: boolean }[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const ds = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({
        day,
        dateStr: ds,
        disabled: ds > maxDate,
        isLocked: lockedDays.includes(ds),
      });
    }
    return { monthLabel, leadingBlanks, cells };
  }, [viewMonth, maxDate, lockedDays]);

  const relativeTag =
    value === maxDate ? 'Today' : value === yesterday ? 'Yesterday' : null;

  const handleSelectDate = (dateStr: string) => {
    if (dateStr > maxDate) return;
    onChange(dateStr);
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (!isOpen && e.key === 'ArrowDown') {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-base sm:text-sm font-semibold transition-all duration-150 active:scale-[0.99] ${
          isOpen
            ? 'border-sky-500 bg-white ring-2 ring-sky-500/20 dark:bg-slate-900'
            : 'border-slate-200 bg-slate-50/90 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:hover:border-slate-600 dark:hover:bg-slate-900'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Calendar className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <span className="truncate text-slate-900 dark:text-slate-100">
            {formatNiceDate(value || maxDate)}
          </span>
          {relativeTag && (
            <span className="shrink-0 text-xs font-medium text-sky-600 dark:text-sky-400">
              · {relativeTag}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && floatingStyle && (
              <motion.div
                ref={menuRef}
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
                role="dialog"
                aria-label="Choose date"
                style={{
                  position: 'fixed',
                  top: floatingStyle.top,
                  bottom: floatingStyle.bottom,
                  left: floatingStyle.left,
                  width: floatingStyle.width,
                  maxHeight: floatingStyle.maxHeight,
                  transformOrigin: floatingStyle.transformOrigin,
                }}
                className="z-50 overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 p-3.5 shadow-2xl backdrop-blur-xl dark:border-slate-700/90 dark:bg-slate-900/95"
              >
                {/* Quick Presets */}
                <div className="mb-3 grid grid-cols-3 gap-1.5">
                  {[
                    { label: 'Today', date: maxDate },
                    { label: 'Yesterday', date: yesterday },
                    { label: '2 Days Ago', date: twoDaysAgo },
                  ].map((preset) => {
                    const active = value === preset.date;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => handleSelectDate(preset.date)}
                        className={`truncate rounded-lg px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs font-semibold transition-all active:scale-95 whitespace-nowrap ${
                          active
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Month Header */}
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMonth((m) => addMonths(m, -1))}
                    aria-label="Previous month"
                    className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-100 active:scale-95 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {calendarGrid.monthLabel}
                  </span>
                  <button
                    type="button"
                    disabled={viewMonth >= maxMonth}
                    onClick={() => setViewMonth((m) => addMonths(m, 1))}
                    aria-label="Next month"
                    className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Weekday Header */}
                <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>

                {/* Calendar Days */}
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: calendarGrid.leadingBlanks }).map((_, i) => (
                    <div key={`b-${i}`} className="h-8" />
                  ))}
                  {calendarGrid.cells.map((cell) => {
                    const isSelected = cell.dateStr === value;
                    const isToday = cell.dateStr === maxDate;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        disabled={cell.disabled}
                        onClick={() => handleSelectDate(cell.dateStr)}
                        title={cell.isLocked ? `${formatNiceDate(cell.dateStr)} (Locked)` : formatNiceDate(cell.dateStr)}
                        className={`relative flex h-8 items-center justify-center rounded-lg font-mono text-xs font-semibold tabular-nums transition-all active:scale-95 ${
                          cell.disabled
                            ? 'cursor-not-allowed text-slate-300 dark:text-slate-700'
                            : isSelected
                            ? 'bg-sky-600 text-white shadow-[0_0_12px_-2px_rgba(14,165,233,0.55)]'
                            : isToday
                            ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-300 hover:bg-sky-100 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-700'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cell.day}
                        {cell.isLocked && (
                          <Lock
                            aria-hidden="true"
                            className={`absolute right-0.5 top-0.5 h-2.5 w-2.5 ${
                              isSelected ? 'text-amber-200' : 'text-amber-500'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
};
