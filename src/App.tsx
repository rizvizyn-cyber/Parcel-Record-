import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  LayoutDashboard,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  Sun,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AutomationSettings,
  BookingRecord,
  DraftState,
  ParcelProDB,
  ParcelRecord,
  ParcelType,
  PaymentMethod,
  TabId,
  ToastMessage,
  WorkspacePrefs,
} from './types';
import { formatNiceDate, getTodayStr } from './utils/format';
import { copyTextSafe } from './utils/clipboard';
import { exportLedgerCsv } from './utils/csvExport';
import { exportLedgerPdf } from './utils/pdfExport';
import {
  readFromIDB,
  requestPersistentStorage,
  saveDurable,
} from './utils/storage';
import { DashboardView } from './components/DashboardView';
import { BookingsView } from './components/BookingsView';
import { ParcelsView } from './components/ParcelsView';
import { SearchView } from './components/SearchView';
import { ReportsView } from './components/ReportsView';
import { ParsedBackupPayload, SettingsView } from './components/SettingsView';
import { DeleteAllModal, DeleteRecordModal } from './components/ConfirmModals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ExportMenuDropdown } from './components/ExportMenuDropdown';

const DB_STORAGE_KEY = 'parcelProPremiumUI';
const DRAFTS_STORAGE_KEY = 'parcelDraftsUI';
const PREFS_STORAGE_KEY = 'parcelProWorkspacePrefs';
const THEME_STORAGE_KEY = 'theme';
const TARGET_STORAGE_KEY = 'parcelProDailyTarget';
const ACTIVE_TAB_STORAGE_KEY = 'parcelProActiveTab';
const AUTOMATION_STORAGE_KEY = 'parcelProAutomation';
const LAST_B_PAY_KEY = 'lastBPay';
const LAST_P_PAY_KEY = 'lastPPay';

const VALID_TABS: TabId[] = [
  'dashboard',
  'bookings',
  'parcels',
  'search',
  'reports',
  'settings',
];

const EMPTY_DRAFTS: DraftState = {
  bDate: '',
  bAmt: '',
  bNote: '',
  bPay: '',
  pDate: '',
  pName: '',
  pTrack: '',
  pCnic: '',
  pType: 'COD',
  pAmt: '',
  pPay: '',
};

const DEFAULT_AUTOMATION: AutomationSettings = {
  autoPdfOnLock: true,
  autoLockPastDays: true,
};

const DEFAULT_PREFS: WorkspacePrefs = {
  dashboardTxFilter: 'all',
  bookingsListFilter: 'all',
  bookingsSort: 'newest',
  parcelsListFilter: 'all',
  parcelsSort: 'newest',
  searchFilter: 'all',
  historyStatus: 'all',
  targetBasis: 'bookings',
};

function generateRecordId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function parsePrefsJson(raw: string | null): WorkspacePrefs | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspacePrefs>;
    return {
      dashboardTxFilter:
        parsed.dashboardTxFilter &&
        ['all', 'bookings', 'parcels', 'cash', 'online'].includes(parsed.dashboardTxFilter)
          ? parsed.dashboardTxFilter
          : 'all',
      bookingsListFilter: parsed.bookingsListFilter === 'today' ? 'today' : 'all',
      bookingsSort:
        parsed.bookingsSort && ['newest', 'highest', 'lowest'].includes(parsed.bookingsSort)
          ? parsed.bookingsSort
          : 'newest',
      parcelsListFilter: parsed.parcelsListFilter === 'today' ? 'today' : 'all',
      parcelsSort:
        parsed.parcelsSort && ['newest', 'cod', 'non', 'highest'].includes(parsed.parcelsSort)
          ? parsed.parcelsSort
          : 'newest',
      searchFilter:
        parsed.searchFilter &&
        ['all', 'bookings', 'parcels', 'cash', 'online', 'cod'].includes(parsed.searchFilter)
          ? parsed.searchFilter
          : 'all',
      historyStatus:
        parsed.historyStatus && ['all', 'unlocked', 'locked'].includes(parsed.historyStatus)
          ? parsed.historyStatus
          : 'all',
      targetBasis: parsed.targetBasis === 'total' ? 'total' : 'bookings',
    };
  } catch {
    return null;
  }
}

function parseDbJson(raw: string | null): ParcelProDB | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ParcelProDB>;
    return {
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      parcels: Array.isArray(parsed.parcels) ? parsed.parcels : [],
      lockedDays: Array.isArray(parsed.lockedDays) ? parsed.lockedDays : [],
      exportedPdfDays: Array.isArray(parsed.exportedPdfDays) ? parsed.exportedPdfDays : [],
    };
  } catch {
    return null;
  }
}

function loadInitialDB(): ParcelProDB {
  try {
    const parsed = parseDbJson(localStorage.getItem(DB_STORAGE_KEY));
    if (parsed) return parsed;
  } catch {
    // Ignore
  }
  return { bookings: [], parcels: [], lockedDays: [], exportedPdfDays: [] };
}

function loadInitialDrafts(): DraftState {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return EMPTY_DRAFTS;
    const parsed = JSON.parse(raw) as Partial<DraftState>;
    const todayStr = getTodayStr();
    const bAmt = parsed.bAmt || '';
    const bNote = parsed.bNote || '';
    const pName = parsed.pName || '';
    const pTrack = parsed.pTrack || '';
    const pCnic = parsed.pCnic || '';
    const pAmt = parsed.pAmt || '';

    const rawBDate = parsed.bDate || '';
    const bDate = rawBDate && (rawBDate === todayStr || Boolean(bAmt || bNote)) ? rawBDate : '';

    const rawPDate = parsed.pDate || '';
    const pDate =
      rawPDate && (rawPDate === todayStr || Boolean(pName || pTrack || pCnic || pAmt))
        ? rawPDate
        : '';

    return {
      bDate,
      bAmt,
      bNote,
      bPay: parsed.bPay === 'CASH' || parsed.bPay === 'ONLINE' ? parsed.bPay : '',
      pDate,
      pName,
      pTrack,
      pCnic,
      pType: parsed.pType === 'NON' ? 'NON' : 'COD',
      pAmt,
      pPay: parsed.pPay === 'CASH' || parsed.pPay === 'ONLINE' ? parsed.pPay : '',
    };
  } catch {
    return EMPTY_DRAFTS;
  }
}

function loadInitialAutomation(): AutomationSettings {
  try {
    const raw = localStorage.getItem(AUTOMATION_STORAGE_KEY);
    if (!raw) return DEFAULT_AUTOMATION;
    const parsed = JSON.parse(raw) as Partial<AutomationSettings>;
    return {
      autoPdfOnLock: parsed.autoPdfOnLock !== false,
      autoLockPastDays: parsed.autoLockPastDays !== false,
    };
  } catch {
    return DEFAULT_AUTOMATION;
  }
}

function loadInitialTab(): TabId {
  try {
    const queryTab = new URLSearchParams(window.location.search).get('tab') as TabId | null;
    if (queryTab && VALID_TABS.includes(queryTab)) return queryTab;
    const saved = localStorage.getItem(ACTIVE_TAB_STORAGE_KEY) as TabId | null;
    if (saved && VALID_TABS.includes(saved)) return saved;
  } catch {
    // Ignore
  }
  return 'dashboard';
}

function loadInitialPrefs(): WorkspacePrefs {
  try {
    const parsed = parsePrefsJson(localStorage.getItem(PREFS_STORAGE_KEY));
    if (parsed) return parsed;
  } catch {
    // Ignore
  }
  return DEFAULT_PREFS;
}

export default function App() {
  const [db, setDb] = useState<ParcelProDB>(loadInitialDB);
  const [drafts, setDrafts] = useState<DraftState>(loadInitialDrafts);
  const [prefs, setPrefs] = useState<WorkspacePrefs>(loadInitialPrefs);
  const [automation, setAutomation] = useState<AutomationSettings>(loadInitialAutomation);
  const [activeTab, setActiveTab] = useState<TabId>(loadInitialTab);
  const [today, setToday] = useState<string>(getTodayStr);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [dailyTarget, setDailyTarget] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(TARGET_STORAGE_KEY);
      const parsed = saved ? parseFloat(saved) : 5000;
      return parsed > 0 ? parsed : 5000;
    } catch {
      return 5000;
    }
  });

  const [lastBPay, setLastBPay] = useState<PaymentMethod>(() => {
    try {
      return localStorage.getItem(LAST_B_PAY_KEY) === 'ONLINE' ? 'ONLINE' : 'CASH';
    } catch {
      return 'CASH';
    }
  });
  const [lastPPay, setLastPPay] = useState<PaymentMethod>(() => {
    try {
      return localStorage.getItem(LAST_P_PAY_KEY) === 'ONLINE' ? 'ONLINE' : 'CASH';
    } catch {
      return 'CASH';
    }
  });

  const [editingBooking, setEditingBooking] = useState<BookingRecord | null>(null);
  const [editingParcel, setEditingParcel] = useState<ParcelRecord | null>(null);

  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'booking'; record: BookingRecord }
    | { kind: 'parcel'; record: ParcelRecord }
    | null
  >(null);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [searchPrefill, setSearchPrefill] = useState<{ value: string; nonce: number } | null>(null);
  const toastTimersRef = useRef<Record<string, number>>({});
  const dbRef = useRef(db);
  const draftsRef = useRef(drafts);
  const activeTabRef = useRef(activeTab);
  const pendingDeleteRef = useRef(pendingDelete);
  const isDeleteAllOpenRef = useRef(isDeleteAllOpen);
  const idbHydratedRef = useRef(false);
  const [idbRecoveryTick, setIdbRecoveryTick] = useState(0);

  dbRef.current = db;
  draftsRef.current = drafts;
  activeTabRef.current = activeTab;
  pendingDeleteRef.current = pendingDelete;
  isDeleteAllOpenRef.current = isDeleteAllOpen;

  const navigateToTab = useCallback((nextTab: TabId) => {
    setActiveTab((prev) => {
      if (prev === nextTab) return prev;
      try {
        window.history.pushState({ parcelProTab: nextTab }, '');
      } catch {
        // Ignore history push failures in restricted WebViews
      }
      return nextTab;
    });
  }, []);

  useEffect(() => {
    try {
      window.history.replaceState({ parcelProTab: activeTabRef.current }, '');
    } catch {
      // Ignore
    }

    const handlePopState = (e: PopStateEvent) => {
      if (pendingDeleteRef.current) {
        setPendingDelete(null);
        return;
      }
      if (isDeleteAllOpenRef.current) {
        setIsDeleteAllOpen(false);
        return;
      }
      const stateTab = (e.state as { parcelProTab?: TabId } | null)?.parcelProTab;
      if (stateTab && VALID_TABS.includes(stateTab)) {
        setActiveTab(stateTab);
      } else if (activeTabRef.current !== 'dashboard') {
        setActiveTab('dashboard');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (toastTimersRef.current[id]) {
      window.clearTimeout(toastTimersRef.current[id]);
      delete toastTimersRef.current[id];
    }
  }, []);

  const pushToast = useCallback(
    (
      message: string,
      tone: ToastMessage['tone'] = 'success',
      undoAction?: () => void,
      actionLabel?: string,
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone, undoAction, actionLabel }]);
      toastTimersRef.current[id] = window.setTimeout(() => {
        dismissToast(id);
      }, undoAction ? 6500 : 3500);
    },
    [dismissToast],
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#020617' : '#0f172a');
    }
    saveDurable(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    saveDurable(ACTIVE_TAB_STORAGE_KEY, activeTab);
  }, [activeTab]);

  // Synchronous localStorage + IndexedDB dual persistence helper
  const updateDb = useCallback(
    (updater: (prev: ParcelProDB) => ParcelProDB) => {
      setDb((prev) => {
        const next = updater(prev);
        dbRef.current = next;
        const ok = saveDurable(DB_STORAGE_KEY, JSON.stringify(next));
        if (!ok) {
          queueMicrotask(() => {
            pushToast('Browser storage is full! Export a PDF and free space.', 'error');
          });
        }
        return next;
      });
    },
    [pushToast],
  );

  const updateDrafts = useCallback((patch: Partial<DraftState>) => {
    setDrafts((prev) => {
      const next = { ...prev, ...patch };
      saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updatePrefs = useCallback((patch: Partial<WorkspacePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDurable(PREFS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const handleUpdateAutomation = useCallback((patch: Partial<AutomationSettings>) => {
    setAutomation((prev) => {
      const next = { ...prev, ...patch };
      saveDurable(AUTOMATION_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  // Request durable browser storage and recover from IndexedDB if localStorage was wiped
  useEffect(() => {
    void requestPersistentStorage();

    if (idbHydratedRef.current) return;
    idbHydratedRef.current = true;

    const currentLocal = dbRef.current;
    const isLocalEmpty =
      currentLocal.bookings.length === 0 &&
      currentLocal.parcels.length === 0 &&
      currentLocal.lockedDays.length === 0;

    if (isLocalEmpty) {
      void readFromIDB(DB_STORAGE_KEY).then((idbRaw) => {
        const recovered = parseDbJson(idbRaw);
        if (
          recovered &&
          (recovered.bookings.length > 0 ||
            recovered.parcels.length > 0 ||
            recovered.lockedDays.length > 0)
        ) {
          dbRef.current = recovered;
          setDb(recovered);
          saveDurable(DB_STORAGE_KEY, JSON.stringify(recovered));
          setIdbRecoveryTick((n) => n + 1);
          pushToast('Saved data restored from browser storage', 'info');
        }
      });

      void readFromIDB(DRAFTS_STORAGE_KEY).then((draftRaw) => {
        if (!draftRaw) return;
        try {
          const parsed = JSON.parse(draftRaw) as Partial<DraftState>;
          if (
            parsed.bAmt ||
            parsed.bNote ||
            parsed.pName ||
            parsed.pTrack ||
            parsed.pCnic ||
            parsed.pAmt
          ) {
            setDrafts((prev) => ({ ...prev, ...parsed }));
            saveDurable(DRAFTS_STORAGE_KEY, draftRaw);
          }
        } catch {
          // Ignore
        }
      });

      void readFromIDB(TARGET_STORAGE_KEY).then((targetRaw) => {
        if (!targetRaw || localStorage.getItem(TARGET_STORAGE_KEY)) return;
        const parsed = parseFloat(targetRaw);
        if (parsed > 0) {
          setDailyTarget(parsed);
          saveDurable(TARGET_STORAGE_KEY, String(parsed));
        }
      });

      void readFromIDB(AUTOMATION_STORAGE_KEY).then((autoRaw) => {
        if (!autoRaw || localStorage.getItem(AUTOMATION_STORAGE_KEY)) return;
        try {
          const parsed = JSON.parse(autoRaw) as Partial<AutomationSettings>;
          const nextAuto: AutomationSettings = {
            autoPdfOnLock: parsed.autoPdfOnLock !== false,
            autoLockPastDays: parsed.autoLockPastDays !== false,
          };
          setAutomation(nextAuto);
          saveDurable(AUTOMATION_STORAGE_KEY, JSON.stringify(nextAuto));
        } catch {
          // Ignore
        }
      });

      void readFromIDB(PREFS_STORAGE_KEY).then((prefsRaw) => {
        if (!prefsRaw || localStorage.getItem(PREFS_STORAGE_KEY)) return;
        const parsed = parsePrefsJson(prefsRaw);
        if (parsed) {
          setPrefs(parsed);
          saveDurable(PREFS_STORAGE_KEY, JSON.stringify(parsed));
        }
      });
    } else {
      // Ensure IndexedDB mirrors are up to date on launch
      saveDurable(DB_STORAGE_KEY, JSON.stringify(currentLocal));
      saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(draftsRef.current));
      saveDurable(TARGET_STORAGE_KEY, String(dailyTarget));
      saveDurable(AUTOMATION_STORAGE_KEY, JSON.stringify(automation));
      saveDurable(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pushToast]);

  // Flush current DB & drafts on pagehide / visibilitychange / beforeunload
  useEffect(() => {
    const flushState = () => {
      saveDurable(DB_STORAGE_KEY, JSON.stringify(dbRef.current));
      saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(draftsRef.current));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushState();
      }
    };
    window.addEventListener('pagehide', flushState);
    window.addEventListener('beforeunload', flushState);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushState);
      window.removeEventListener('beforeunload', flushState);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Cross-tab Local Storage live sync
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.storageArea !== localStorage) return;
      if (e.key === DB_STORAGE_KEY) {
        const parsed = parseDbJson(e.newValue);
        if (parsed) {
          dbRef.current = parsed;
          setDb(parsed);
        }
      } else if (e.key === TARGET_STORAGE_KEY && e.newValue) {
        const num = parseFloat(e.newValue);
        if (num > 0) setDailyTarget(num);
      } else if (e.key === THEME_STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
        setTheme(e.newValue);
      } else if (e.key === AUTOMATION_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Partial<AutomationSettings>;
          setAutomation({
            autoPdfOnLock: parsed.autoPdfOnLock !== false,
            autoLockPastDays: parsed.autoLockPastDays !== false,
          });
        } catch {
          // Ignore
        }
      } else if (e.key === PREFS_STORAGE_KEY) {
        setPrefs(loadInitialPrefs());
      } else if (e.key === DRAFTS_STORAGE_KEY) {
        setDrafts(loadInitialDrafts());
      } else if (e.key === LAST_B_PAY_KEY) {
        setLastBPay(e.newValue === 'ONLINE' ? 'ONLINE' : 'CASH');
      } else if (e.key === LAST_P_PAY_KEY) {
        setLastPPay(e.newValue === 'ONLINE' ? 'ONLINE' : 'CASH');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Automatically lock past unlocked days with records and generate PDF regularly
  const runAutoLockAndPdf = useCallback(
    (currentDate: string) => {
      if (!automation.autoLockPastDays) return;

      const snapshot = dbRef.current;
      const exportedSet = new Set(snapshot.exportedPdfDays || []);
      const lockedSet = new Set(snapshot.lockedDays);

      const pastDatesWithEntries = new Set<string>();
      snapshot.bookings.forEach((b) => {
        if (b.date < currentDate) pastDatesWithEntries.add(b.date);
      });
      snapshot.parcels.forEach((p) => {
        if (p.date < currentDate) pastDatesWithEntries.add(p.date);
      });

      const pendingDays = Array.from(pastDatesWithEntries)
        .filter((d) => !lockedSet.has(d))
        .sort();

      if (pendingDays.length === 0) return;

      updateDb((prev) => ({
        ...prev,
        lockedDays: Array.from(new Set([...prev.lockedDays, ...pendingDays])),
      }));

      const daysToPdf = automation.autoPdfOnLock
        ? pendingDays.filter((d) => !exportedSet.has(d))
        : [];

      if (automation.autoPdfOnLock && daysToPdf.length > 0) {
        const pdfSet = new Set(daysToPdf);
        const bForDays = snapshot.bookings.filter((b) => pdfSet.has(b.date));
        const pForDays = snapshot.parcels.filter((p) => pdfSet.has(p.date));
        const pdfConfig =
          daysToPdf.length === 1
            ? {
                title: `Daily Report — ${formatNiceDate(daysToPdf[0])}`,
                subtitle: `Auto-locked on ${formatNiceDate(currentDate)}`,
                filename: `parcel-pro-daily-${daysToPdf[0]}.pdf`,
                bookings: bForDays,
                parcels: pForDays,
              }
            : {
                title: `Auto-Locked Days Report (${daysToPdf.length} days)`,
                subtitle: `${formatNiceDate(daysToPdf[0])} – ${formatNiceDate(
                  daysToPdf[daysToPdf.length - 1],
                )}`,
                filename: `parcel-pro-auto-locked-${currentDate}.pdf`,
                bookings: bForDays,
                parcels: pForDays,
              };

        void exportLedgerPdf({ ...pdfConfig, isAutoTriggered: true }).then((result) => {
          if (result === 'needs-tap') {
            const label =
              pendingDays.length === 1
                ? `Auto-locked ${formatNiceDate(pendingDays[0])}`
                : `Auto-locked ${pendingDays.length} past days`;
            pushToast(
              label,
              'info',
              () => {
                void exportLedgerPdf(pdfConfig).then(() => {
                  updateDb((prev) => ({
                    ...prev,
                    exportedPdfDays: Array.from(
                      new Set([...(prev.exportedPdfDays || []), ...daysToPdf]),
                    ),
                  }));
                  pushToast('Locked-days PDF exported!');
                });
              },
              'Export PDF',
            );
            return;
          }

          updateDb((prev) => ({
            ...prev,
            exportedPdfDays: Array.from(new Set([...(prev.exportedPdfDays || []), ...daysToPdf])),
          }));
          if (daysToPdf.length === 1) {
            pushToast(`Auto-locked ${formatNiceDate(daysToPdf[0])} & generated PDF`);
          } else {
            pushToast(`Auto-locked ${daysToPdf.length} past days & generated PDF`);
          }
        });
      } else if (pendingDays.length === 1) {
        pushToast(`Auto-locked ${formatNiceDate(pendingDays[0])}`, 'info');
      } else {
        pushToast(`Auto-locked ${pendingDays.length} past days`, 'info');
      }
    },
    [automation.autoLockPastDays, automation.autoPdfOnLock, pushToast, updateDb],
  );

  // Run auto-lock/PDF check on initial load, IDB recovery, and whenever today advances
  useEffect(() => {
    const timer = window.setTimeout(() => {
      runAutoLockAndPdf(today);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [today, idbRecoveryTick, runAutoLockAndPdf]);

  // Midnight & tab wake-up date rollover automation (instant at 00:00:00 + Android wake listeners)
  useEffect(() => {
    const checkRollover = () => {
      const current = getTodayStr();
      if (current !== today) {
        setToday(current);
        setEditingBooking(null);
        setEditingParcel(null);
        setDrafts((prev) => {
          const next: DraftState = {
            ...prev,
            bDate: prev.bAmt || prev.bNote ? prev.bDate : '',
            pDate: prev.pName || prev.pTrack || prev.pCnic || prev.pAmt ? prev.pDate : '',
          };
          saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(next));
          return next;
        });
        pushToast(`New day started (${formatNiceDate(current)}) — Today totals reset`, 'info');
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkRollover();
      }
    };

    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      0,
      250,
    );
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());

    const midnightTimer = window.setTimeout(checkRollover, msUntilMidnight);
    const interval = window.setInterval(checkRollover, 60000);
    window.addEventListener('focus', checkRollover);
    window.addEventListener('pageshow', checkRollover);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.clearTimeout(midnightTimer);
      window.clearInterval(interval);
      window.removeEventListener('focus', checkRollover);
      window.removeEventListener('pageshow', checkRollover);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [today, pushToast]);

  // Global keyboard shortcuts (Ctrl+B, Ctrl+P, Ctrl+S, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        navigateToTab('bookings');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        navigateToTab('parcels');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (activeTab === 'bookings') {
          e.preventDefault();
          const form = document.getElementById('booking-form') as HTMLFormElement | null;
          form?.requestSubmit();
        } else if (activeTab === 'parcels') {
          e.preventDefault();
          const form = document.getElementById('parcel-form') as HTMLFormElement | null;
          form?.requestSubmit();
        }
      } else if (e.key === 'Escape') {
        if (pendingDelete || isDeleteAllOpen) return;
        if (editingBooking) {
          setEditingBooking(null);
          pushToast('Booking edit cancelled', 'info');
        }
        if (editingParcel) {
          setEditingParcel(null);
          pushToast('Parcel edit cancelled', 'info');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, editingBooking, editingParcel, pendingDelete, isDeleteAllOpen, navigateToTab, pushToast]);

  const handleSaveBooking = (payload: {
    date: string;
    amount: number;
    note: string;
    pay: PaymentMethod;
  }): boolean => {
    if (
      db.lockedDays.includes(payload.date) ||
      (editingBooking && db.lockedDays.includes(editingBooking.date))
    ) {
      pushToast('This day is locked!', 'error');
      return false;
    }

    saveDurable(LAST_B_PAY_KEY, payload.pay);
    setLastBPay(payload.pay);

    if (editingBooking) {
      updateDb((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === editingBooking.id ? { ...b, ...payload } : b,
        ),
      }));
      setEditingBooking(null);
      pushToast('Booking updated!');
    } else {
      const next: BookingRecord = {
        id: generateRecordId(),
        ...payload,
      };
      updateDb((prev) => ({ ...prev, bookings: [...prev.bookings, next] }));
      updateDrafts({ bDate: '', bAmt: '', bNote: '', bPay: '' });
      pushToast('Booking saved!');
    }
    return true;
  };

  const handleSaveParcel = (payload: {
    date: string;
    name: string;
    tracking: string;
    cnic: string;
    type: ParcelType;
    amount: number;
    pay: PaymentMethod;
  }): boolean => {
    if (
      db.lockedDays.includes(payload.date) ||
      (editingParcel && db.lockedDays.includes(editingParcel.date))
    ) {
      pushToast('This day is locked!', 'error');
      return false;
    }

    if (payload.type === 'COD') {
      saveDurable(LAST_P_PAY_KEY, payload.pay);
      setLastPPay(payload.pay);
    }

    if (editingParcel) {
      updateDb((prev) => ({
        ...prev,
        parcels: prev.parcels.map((p) =>
          p.id === editingParcel.id ? { ...p, ...payload } : p,
        ),
      }));
      setEditingParcel(null);
      pushToast('Parcel updated!');
    } else {
      const next: ParcelRecord = {
        id: generateRecordId(),
        ...payload,
      };
      updateDb((prev) => ({ ...prev, parcels: [...prev.parcels, next] }));
      updateDrafts({ pDate: '', pName: '', pTrack: '', pCnic: '', pType: 'COD', pAmt: '', pPay: '' });
      pushToast('Parcel saved!');
    }
    return true;
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;

    const recordDate = pendingDelete.record.date;
    if (dbRef.current.lockedDays.includes(recordDate)) {
      setPendingDelete(null);
      pushToast(`Unlock ${formatNiceDate(recordDate)} first to delete records`, 'error');
      return;
    }

    if (pendingDelete.kind === 'booking') {
      const removed = pendingDelete.record;
      updateDb((prev) => ({
        ...prev,
        bookings: prev.bookings.filter((b) => b.id !== removed.id),
      }));
      if (editingBooking?.id === removed.id) setEditingBooking(null);
      pushToast('Booking deleted', 'info', () => {
        updateDb((prev) => ({
          ...prev,
          bookings: prev.bookings.some((b) => b.id === removed.id)
            ? prev.bookings
            : [...prev.bookings, removed],
        }));
        pushToast('Booking restored!');
      });
    } else {
      const removed = pendingDelete.record;
      updateDb((prev) => ({
        ...prev,
        parcels: prev.parcels.filter((p) => p.id !== removed.id),
      }));
      if (editingParcel?.id === removed.id) setEditingParcel(null);
      pushToast('Parcel deleted', 'info', () => {
        updateDb((prev) => ({
          ...prev,
          parcels: prev.parcels.some((p) => p.id === removed.id)
            ? prev.parcels
            : [...prev.parcels, removed],
        }));
        pushToast('Parcel restored!');
      });
    }

    setPendingDelete(null);
  };

  const handleToggleLockDay = (date: string) => {
    const currentlyLocked = dbRef.current.lockedDays.includes(date);

    if (!currentlyLocked && automation.autoPdfOnLock) {
      const bDay = dbRef.current.bookings.filter((b) => b.date === date);
      const pDay = dbRef.current.parcels.filter((p) => p.date === date);
      exportLedgerPdf({
        title: `Daily Report — ${formatNiceDate(date)}`,
        subtitle: `Locked on ${formatNiceDate(today)}`,
        filename: `parcel-pro-daily-${date}.pdf`,
        bookings: bDay,
        parcels: pDay,
      });
    }

    updateDb((prev) => {
      const exists = prev.lockedDays.includes(date);
      const nextLocked = exists
        ? prev.lockedDays.filter((d) => d !== date)
        : [...prev.lockedDays, date];
      const nextExported = exists
        ? (prev.exportedPdfDays || []).filter((d) => d !== date)
        : Array.from(new Set([...(prev.exportedPdfDays || []), date]));

      return {
        ...prev,
        lockedDays: nextLocked,
        exportedPdfDays: nextExported,
      };
    });

    if (currentlyLocked) {
      pushToast(`${formatNiceDate(date)} unlocked`, 'info');
    } else if (automation.autoPdfOnLock) {
      pushToast(`Locked ${formatNiceDate(date)} & exported PDF`);
    } else {
      pushToast(`${formatNiceDate(date)} locked`, 'info');
    }
  };

  const handleLockAllPastDays = () => {
    const snapshot = dbRef.current;
    const lockedSet = new Set(snapshot.lockedDays);
    const pastDates = new Set<string>();
    snapshot.bookings.forEach((b) => {
      if (b.date < today && !lockedSet.has(b.date)) pastDates.add(b.date);
    });
    snapshot.parcels.forEach((p) => {
      if (p.date < today && !lockedSet.has(p.date)) pastDates.add(p.date);
    });

    const targetDays = Array.from(pastDates).sort();
    if (targetDays.length === 0) {
      pushToast('All past days are already locked', 'info');
      return;
    }

    const targetSet = new Set(targetDays);
    if (automation.autoPdfOnLock) {
      const bDays = snapshot.bookings.filter((b) => targetSet.has(b.date));
      const pDays = snapshot.parcels.filter((p) => targetSet.has(p.date));
      if (targetDays.length === 1) {
        const d = targetDays[0];
        exportLedgerPdf({
          title: `Daily Report — ${formatNiceDate(d)}`,
          subtitle: `Locked on ${formatNiceDate(today)}`,
          filename: `parcel-pro-daily-${d}.pdf`,
          bookings: bDays,
          parcels: pDays,
        });
      } else {
        exportLedgerPdf({
          title: `Locked Past Days Report (${targetDays.length} days)`,
          subtitle: `${formatNiceDate(targetDays[0])} – ${formatNiceDate(
            targetDays[targetDays.length - 1],
          )}`,
          filename: `parcel-pro-locked-past-${today}.pdf`,
          bookings: bDays,
          parcels: pDays,
        });
      }
    }

    updateDb((prev) => ({
      ...prev,
      lockedDays: Array.from(new Set([...prev.lockedDays, ...targetDays])),
      exportedPdfDays: automation.autoPdfOnLock
        ? Array.from(new Set([...(prev.exportedPdfDays || []), ...targetDays]))
        : prev.exportedPdfDays || [],
    }));

    if (automation.autoPdfOnLock) {
      pushToast(`Locked ${targetDays.length} past day${targetDays.length > 1 ? 's' : ''} & exported PDF`);
    } else {
      pushToast(`Locked ${targetDays.length} past day${targetDays.length > 1 ? 's' : ''}`, 'info');
    }
  };

  const handleViewDay = (date: string) => {
    setSearchPrefill({ value: date, nonce: Date.now() });
    navigateToTab('search');
  };

  const handleCopyTracking = (text: string, label = 'Tracking number') => {
    void copyTextSafe(text).then((ok) => {
      if (ok) {
        pushToast(`${label} copied!`);
      } else {
        pushToast('Clipboard unavailable', 'error');
      }
    });
  };

  const handleQuickExportTodayPdf = () => {
    const bToday = db.bookings.filter((b) => b.date === today);
    const pToday = db.parcels.filter((p) => p.date === today);
    exportLedgerPdf({
      title: `Daily Report — ${formatNiceDate(today)}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-daily-${today}.pdf`,
      bookings: bToday,
      parcels: pToday,
    });
    pushToast('Daily PDF exported!');
  };

  const handleQuickExportMonthPdf = () => {
    const currentMonth = today.slice(0, 7);
    const bMonth = db.bookings.filter((b) => b.date.startsWith(currentMonth));
    const pMonth = db.parcels.filter((p) => p.date.startsWith(currentMonth));
    const monthLabel = new Date(`${currentMonth}-01T00:00:00`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    });
    exportLedgerPdf({
      title: `Monthly Report — ${monthLabel}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-report-${currentMonth}.pdf`,
      bookings: bMonth,
      parcels: pMonth,
    });
    pushToast(`Exported ${monthLabel} PDF!`);
  };

  const handleQuickExportAllPdf = () => {
    exportLedgerPdf({
      title: 'Complete Ledger Export',
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-ledger-${today}.pdf`,
      bookings: db.bookings,
      parcels: db.parcels,
    });
    pushToast('Complete ledger PDF exported!');
  };

  const handleQuickExportAllCsv = () => {
    exportLedgerCsv({
      filename: `parcel-pro-ledger-${today}.csv`,
      bookings: db.bookings,
      parcels: db.parcels,
    });
    pushToast('Complete ledger CSV exported!');
  };

  const handleForceSaveLocalStorage = () => {
    const ok = saveDurable(DB_STORAGE_KEY, JSON.stringify(dbRef.current));
    saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(draftsRef.current));
    saveDurable(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    saveDurable(TARGET_STORAGE_KEY, String(dailyTarget));
    saveDurable(AUTOMATION_STORAGE_KEY, JSON.stringify(automation));
    saveDurable(THEME_STORAGE_KEY, theme);
    saveDurable(ACTIVE_TAB_STORAGE_KEY, activeTab);
    if (ok) {
      pushToast('All data synced to Local Storage');
    } else {
      pushToast('Browser Local Storage is full!', 'error');
    }
  };

  const handleConfirmDeleteAll = () => {
    updateDb(() => ({ bookings: [], parcels: [], lockedDays: [], exportedPdfDays: [] }));
    setDrafts(EMPTY_DRAFTS);
    saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(EMPTY_DRAFTS));
    setEditingBooking(null);
    setEditingParcel(null);
    setIsDeleteAllOpen(false);
    pushToast('All records cleared.');
  };

  const handleUpdateTarget = (nextTarget: number) => {
    setDailyTarget(nextTarget);
    saveDurable(TARGET_STORAGE_KEY, String(nextTarget));
  };

  const handleImportBackup = (payload: ParsedBackupPayload, mode: 'merge' | 'replace') => {
    if (mode === 'replace') {
      updateDb(() => payload.db);
      if (payload.drafts) {
        setDrafts(payload.drafts);
        saveDurable(DRAFTS_STORAGE_KEY, JSON.stringify(payload.drafts));
      }
      if (payload.dailyTarget) {
        handleUpdateTarget(payload.dailyTarget);
      }
      if (payload.targetBasis) {
        updatePrefs({ targetBasis: payload.targetBasis });
      }
      if (payload.automation) {
        handleUpdateAutomation(payload.automation);
      }
      setEditingBooking(null);
      setEditingParcel(null);
      pushToast(
        `Restored ${payload.db.bookings.length} bookings & ${payload.db.parcels.length} parcels`,
      );
      return;
    }

    let addedBookings = 0;
    let addedParcels = 0;
    updateDb((prev) => {
      const existingBIds = new Set(prev.bookings.map((b) => b.id));
      const existingPIds = new Set(prev.parcels.map((p) => p.id));
      const newBookings = payload.db.bookings.filter((b) => !existingBIds.has(b.id));
      const newParcels = payload.db.parcels.filter((p) => !existingPIds.has(p.id));
      addedBookings = newBookings.length;
      addedParcels = newParcels.length;
      return {
        bookings: [...prev.bookings, ...newBookings],
        parcels: [...prev.parcels, ...newParcels],
        lockedDays: Array.from(new Set([...prev.lockedDays, ...payload.db.lockedDays])),
        exportedPdfDays: Array.from(
          new Set([...(prev.exportedPdfDays || []), ...(payload.db.exportedPdfDays || [])]),
        ),
      };
    });
    pushToast(`Merged ${addedBookings} bookings & ${addedParcels} parcels`);
  };

  const navItems: {
    id: TabId;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dash', icon: LayoutDashboard },
    { id: 'bookings', label: 'Bookings', shortLabel: 'Booking', icon: Wallet },
    { id: 'parcels', label: 'Parcels', shortLabel: 'Parcel', icon: Package },
    { id: 'search', label: 'Search', shortLabel: 'Search', icon: Search },
    { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
  ];

  const pageTitles: Record<TabId, string> = {
    dashboard: 'Dashboard Overview',
    bookings: 'Bookings Ledger',
    parcels: 'Parcels & COD',
    search: 'Search Database',
    reports: 'Reports & History',
    settings: 'Settings & PDF Reports',
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="print-expand relative min-h-dvh overflow-x-hidden bg-gradient-to-br from-slate-50 via-slate-50 to-sky-50/60 text-slate-900 transition-colors dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 dark:text-slate-100 lg:flex lg:h-dvh lg:overflow-hidden">
        {/* Subtle ambient radial glow */}
        <div
          aria-hidden="true"
          className="no-print pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div className="absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-500/10" />
          <div className="absolute -bottom-40 left-1/3 h-80 w-80 rounded-full bg-indigo-400/10 blur-3xl dark:bg-indigo-500/10" />
        </div>

        {/* Desktop Sidebar */}
        <aside className="relative z-10 hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800/90 lg:bg-slate-900/95 lg:text-slate-100 lg:backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 border-b border-slate-800/90 px-6">
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 shrink-0 rounded-lg"
            />
            <span className="text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              Parcel Pro
            </span>
          </div>

          <nav className="flex-1 space-y-1 p-4" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={`relative flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-colors duration-200 whitespace-nowrap ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktopSidebarActive"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-sky-600 shadow-[0_0_20px_-4px_rgba(14,165,233,0.55)]"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4 shrink-0" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-800/90 p-4">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700/80 bg-slate-800/70 px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4" />
                  Light Mode
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  Dark Mode
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="print-expand relative z-10 flex min-w-0 flex-1 flex-col lg:overflow-hidden">
          {/* Mobile Header */}
          <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/80 lg:hidden">
            <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4">
              <span className="min-w-0 truncate text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                Parcel Pro
              </span>
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <PWAInstallButton compact />
                <ExportMenuDropdown
                  compact
                  onExportToday={handleQuickExportTodayPdf}
                  onExportMonth={handleQuickExportMonthPdf}
                  onExportAll={handleQuickExportAllPdf}
                  onExportAllCsv={handleQuickExportAllCsv}
                  onPrint={() => window.print()}
                />
                <button
                  type="button"
                  onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                  aria-label="Toggle color theme"
                  className="rounded-lg border border-slate-200 bg-white/80 p-1.5 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                >
                  {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingBooking(null);
                    navigateToTab('bookings');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_14px_-3px_rgba(14,165,233,0.5)] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Booking
                </button>
              </div>
            </div>
          </header>

          {/* Desktop Topbar */}
          <header className="hidden h-16 shrink-0 items-center justify-between gap-8 border-b border-slate-200/80 bg-white/80 px-8 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/75 lg:flex">
            <div className="flex items-baseline gap-3 min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
                {pageTitles[activeTab]}
              </h1>
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                · {formatNiceDate(today)}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <PWAInstallButton />
              <ExportMenuDropdown
                onExportToday={handleQuickExportTodayPdf}
                onExportMonth={handleQuickExportMonthPdf}
                onExportAll={handleQuickExportAllPdf}
                onExportAllCsv={handleQuickExportAllCsv}
                onPrint={() => window.print()}
              />
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.14 }}
                onClick={() => {
                  setEditingBooking(null);
                  navigateToTab('bookings');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_-4px_rgba(14,165,233,0.5)] transition-colors hover:bg-sky-700 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                New Booking
              </motion.button>
            </div>
          </header>

          {/* Scrollable Workspace */}
          <main className="print-expand flex-1 overflow-y-auto px-4 py-5 pb-24 lg:px-8 lg:py-7 lg:pb-8">
            <div className="mx-auto max-w-6xl min-w-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="min-w-0"
                >
                  {activeTab === 'dashboard' && (
                    <DashboardView
                      db={db}
                      today={today}
                      dailyTarget={dailyTarget}
                      targetBasis={prefs.targetBasis || 'bookings'}
                      txFilter={prefs.dashboardTxFilter}
                      onTxFilterChange={(dashboardTxFilter) => updatePrefs({ dashboardTxFilter })}
                      onNavigate={navigateToTab}
                      onViewDay={handleViewDay}
                      onEditBooking={(b) => {
                        setEditingBooking(b);
                        navigateToTab('bookings');
                      }}
                      onEditParcel={(p) => {
                        setEditingParcel(p);
                        navigateToTab('parcels');
                      }}
                      onToggleLockDay={handleToggleLockDay}
                      onNotifySuccess={(msg) => pushToast(msg, 'success')}
                    />
                  )}

                  {activeTab === 'bookings' && (
                    <BookingsView
                      bookings={db.bookings}
                      today={today}
                      lockedDays={db.lockedDays}
                      editingBooking={editingBooking}
                      defaultPay={lastBPay}
                      drafts={drafts}
                      listFilter={prefs.bookingsListFilter}
                      sortBy={prefs.bookingsSort}
                      onListFilterChange={(bookingsListFilter) => updatePrefs({ bookingsListFilter })}
                      onSortChange={(bookingsSort) => updatePrefs({ bookingsSort })}
                      onDraftChange={updateDrafts}
                      onSave={handleSaveBooking}
                      onEdit={(b) => setEditingBooking(b)}
                      onCancelEdit={() => setEditingBooking(null)}
                      onRequestDelete={(b) => setPendingDelete({ kind: 'booking', record: b })}
                      onToggleLockDay={handleToggleLockDay}
                      onNotifyError={(msg) => pushToast(msg, 'error')}
                    />
                  )}

                  {activeTab === 'parcels' && (
                    <ParcelsView
                      parcels={db.parcels}
                      today={today}
                      lockedDays={db.lockedDays}
                      editingParcel={editingParcel}
                      defaultPay={lastPPay}
                      drafts={drafts}
                      listFilter={prefs.parcelsListFilter}
                      sortMode={prefs.parcelsSort}
                      onListFilterChange={(parcelsListFilter) => updatePrefs({ parcelsListFilter })}
                      onSortModeChange={(parcelsSort) => updatePrefs({ parcelsSort })}
                      onDraftChange={updateDrafts}
                      onSave={handleSaveParcel}
                      onEdit={(p) => setEditingParcel(p)}
                      onCancelEdit={() => setEditingParcel(null)}
                      onRequestDelete={(p) => setPendingDelete({ kind: 'parcel', record: p })}
                      onCopyTracking={handleCopyTracking}
                      onToggleLockDay={handleToggleLockDay}
                      onNotifyError={(msg) => pushToast(msg, 'error')}
                    />
                  )}

                  {activeTab === 'search' && (
                    <SearchView
                      db={db}
                      today={today}
                      filter={prefs.searchFilter}
                      prefillQuery={searchPrefill}
                      onFilterChange={(searchFilter) => updatePrefs({ searchFilter })}
                      onEditBooking={(b) => {
                        setEditingBooking(b);
                        navigateToTab('bookings');
                      }}
                      onEditParcel={(p) => {
                        setEditingParcel(p);
                        navigateToTab('parcels');
                      }}
                      onDeleteBooking={(b) => setPendingDelete({ kind: 'booking', record: b })}
                      onDeleteParcel={(p) => setPendingDelete({ kind: 'parcel', record: p })}
                      onNotifySuccess={(msg) => pushToast(msg, 'success')}
                    />
                  )}

                  {activeTab === 'reports' && (
                    <ReportsView
                      db={db}
                      today={today}
                      historyStatus={prefs.historyStatus}
                      onHistoryStatusChange={(historyStatus) => updatePrefs({ historyStatus })}
                      onToggleLockDay={handleToggleLockDay}
                      onLockAllPastDays={handleLockAllPastDays}
                      onViewDay={handleViewDay}
                      onNotifySuccess={(msg) => pushToast(msg, 'success')}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <SettingsView
                      db={db}
                      drafts={drafts}
                      today={today}
                      dailyTarget={dailyTarget}
                      targetBasis={prefs.targetBasis || 'bookings'}
                      automation={automation}
                      onUpdateTarget={handleUpdateTarget}
                      onUpdateTargetBasis={(targetBasis) => updatePrefs({ targetBasis })}
                      onUpdateAutomation={handleUpdateAutomation}
                      onImportBackup={handleImportBackup}
                      onForceSaveLocalStorage={handleForceSaveLocalStorage}
                      onRequestDeleteAll={() => setIsDeleteAllOpen(true)}
                      onNotifySuccess={(msg) => pushToast(msg, 'success')}
                      onNotifyError={(msg) => pushToast(msg, 'error')}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>

        {/* Mobile Bottom Nav */}
        <nav
          className="fixed inset-x-0 bottom-0 z-20 grid min-h-14 grid-cols-6 items-center border-t border-slate-200/80 bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/85 lg:hidden"
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold transition-colors duration-200 ${
                  isActive
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobileNavIndicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute top-0 h-0.5 w-8 rounded-full bg-sky-600 dark:bg-sky-400"
                  />
                )}
                <Icon className="h-4 w-4" />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Toasts */}
        <div
          className="no-print pointer-events-none fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-50 flex w-[92%] max-w-sm -translate-x-1/2 flex-col gap-2 lg:bottom-6"
          aria-live="polite"
        >
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-xl backdrop-blur-md ${
                  t.tone === 'error'
                    ? 'border-rose-400/30 bg-rose-950/90 text-white'
                    : 'border-slate-700/80 bg-slate-900/90 text-white dark:bg-slate-800/90'
                }`}
              >
                <span className="min-w-0 flex-1 truncate">{t.message}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {t.undoAction && (
                    <button
                      type="button"
                      onClick={() => {
                        t.undoAction?.();
                        dismissToast(t.id);
                      }}
                      className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-sky-500 whitespace-nowrap"
                    >
                      {t.actionLabel || 'Undo'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    className="text-xs font-bold text-slate-400 hover:text-white"
                  >
                    OK
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Modals */}
        <DeleteRecordModal
          isOpen={Boolean(pendingDelete)}
          recordLabel={
            pendingDelete?.kind === 'booking'
              ? `Booking Rs ${pendingDelete.record.amount}`
              : pendingDelete?.kind === 'parcel'
              ? `Parcel ${pendingDelete.record.name || pendingDelete.record.tracking || 'record'}`
              : ''
          }
          onClose={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />

        <DeleteAllModal
          isOpen={isDeleteAllOpen}
          onClose={() => setIsDeleteAllOpen(false)}
          onConfirm={handleConfirmDeleteAll}
        />

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
