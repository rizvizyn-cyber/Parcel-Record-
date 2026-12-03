import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  showStatusHint?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showStatusHint = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    if (showStatusHint) {
      return (
        <span className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          Installed as App
        </span>
      );
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install Parcel Pro App"
        className={
          compact
            ? 'inline-flex items-center gap-1 rounded-lg border border-sky-300/80 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 whitespace-nowrap dark:border-sky-700/80 dark:bg-sky-950/60 dark:text-sky-300'
            : 'inline-flex items-center gap-2 rounded-lg border border-sky-300/80 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 whitespace-nowrap dark:border-sky-700/80 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/70'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        {compact ? 'Install' : 'Install App'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Parcel Pro on iOS"
          className={
            compact
              ? 'inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200'
              : 'inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700'
          }
        >
          <Share className="h-3.5 w-3.5 shrink-0" />
          {compact ? 'Install' : 'Install on iOS'}
        </button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowIOSGuide(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 6 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-2xl backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/95"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 id="ios-install-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Install on iPhone / iPad
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Add Parcel Pro to your home screen for offline access.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Close modal"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <ol className="mt-4 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <li>
                    1. Tap the <strong>Share</strong> icon in the Safari toolbar.
                  </li>
                  <li>
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    3. Tap <strong>Add</strong> in the top-right corner.
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="mt-5 w-full rounded-lg bg-sky-600 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
                >
                  Got it
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  if (showStatusHint) {
    return (
      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
        Use browser menu &rarr; Install App
      </span>
    );
  }

  return null;
};
