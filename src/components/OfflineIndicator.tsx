import React from 'react';
import { WifiOff } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-live="polite"
          className="no-print fixed top-14 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-300/60 bg-amber-600/95 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md lg:top-auto lg:bottom-6 lg:left-72 lg:translate-x-0"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Offline Mode — Local data &amp; PDF exports active</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
