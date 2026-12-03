import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFloatingMenu } from '../hooks/useFloatingMenu';

interface ExportMenuDropdownProps {
  compact?: boolean;
  onExportToday: () => void;
  onExportMonth: () => void;
  onExportAll: () => void;
  onExportAllCsv: () => void;
  onPrint: () => void;
}

export const ExportMenuDropdown: React.FC<ExportMenuDropdownProps> = ({
  compact = false,
  onExportToday,
  onExportMonth,
  onExportAll,
  onExportAllCsv,
  onPrint,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => setIsOpen(false), []);

  const floatingStyle = useFloatingMenu({
    isOpen,
    triggerRef,
    menuRef,
    align: 'right',
    minWidth: 224,
    maxWidth: 240,
    estimatedHeight: 180,
    onOutOfView: closeMenu,
  });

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

  const items = [
    {
      label: "Today's Daily PDF",
      hint: 'Today',
      icon: Calendar,
      action: onExportToday,
    },
    {
      label: 'This Month PDF',
      hint: 'Monthly',
      icon: FileDown,
      action: onExportMonth,
    },
    {
      label: 'Complete Ledger PDF',
      hint: 'PDF',
      icon: FileDown,
      action: onExportAll,
    },
    {
      label: 'Complete Ledger CSV',
      hint: 'Excel',
      icon: FileSpreadsheet,
      action: onExportAllCsv,
    },
    {
      label: 'Print Current View',
      hint: 'Print',
      icon: Printer,
      action: onPrint,
    },
  ];

  return (
    <div className="relative">
      <motion.button
        ref={triggerRef}
        type="button"
        whileTap={{ scale: 0.97 }}
        aria-label="Export options"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center rounded-lg border font-semibold transition-all duration-150 whitespace-nowrap ${
          compact ? 'gap-1 px-2 py-1.5 text-xs' : 'gap-2 px-3.5 py-2 text-xs'
        } ${
          isOpen
            ? 'border-sky-500 bg-white text-slate-900 ring-2 ring-sky-500/20 dark:bg-slate-800 dark:text-slate-100'
            : 'border-slate-200 bg-white/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        <FileDown className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} text-sky-600 dark:text-sky-400`} />
        <span className={compact ? 'hidden min-[360px]:inline' : ''}>Export</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
          }`}
        />
      </motion.button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && floatingStyle && (
              <motion.div
                ref={menuRef}
                role="menu"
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
                  maxHeight: floatingStyle.maxHeight,
                  transformOrigin: floatingStyle.transformOrigin,
                }}
                className="z-50 overflow-y-auto rounded-xl border border-slate-200/90 bg-white/95 p-1.5 shadow-2xl backdrop-blur-xl dark:border-slate-700/90 dark:bg-slate-900/95"
              >
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsOpen(false);
                        item.action();
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-700 dark:text-slate-200 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="font-mono text-[10px] font-medium text-slate-400 shrink-0">
                        {item.hint}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
};
