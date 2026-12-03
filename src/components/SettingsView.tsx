import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Database,
  Download,
  FileDown,
  FileSpreadsheet,
  HardDriveDownload,
  Printer,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from 'lucide-react';
import { AutomationSettings, BookingRecord, DraftState, ParcelProDB, ParcelRecord } from '../types';
import { copyTextSafe } from '../utils/clipboard';
import { saveBlobSafe } from '../utils/fileSave';
import { formatNiceDate, isValidIsoDate } from '../utils/format';
import { exportLedgerCsv } from '../utils/csvExport';
import { exportLedgerPdf } from '../utils/pdfExport';
import { getLocalStorageStats, LocalStorageStats } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

const STORAGE_KEY_PREFIXES = ['parcel', 'theme', 'lastBPay', 'lastPPay'];

export interface ParsedBackupPayload {
  db: ParcelProDB;
  dailyTarget?: number;
  targetBasis?: 'bookings' | 'total';
  automation?: AutomationSettings;
  drafts?: DraftState;
}

interface SettingsViewProps {
  db: ParcelProDB;
  today: string;
  dailyTarget: number;
  targetBasis?: 'bookings' | 'total';
  automation: AutomationSettings;
  drafts?: DraftState;
  onUpdateTarget: (nextTarget: number) => void;
  onUpdateTargetBasis?: (basis: 'bookings' | 'total') => void;
  onUpdateAutomation: (patch: Partial<AutomationSettings>) => void;
  onImportBackup: (payload: ParsedBackupPayload, mode: 'merge' | 'replace') => void;
  onForceSaveLocalStorage: () => void;
  onRequestDeleteAll: () => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  db,
  today,
  dailyTarget,
  targetBasis = 'bookings',
  automation,
  drafts,
  onUpdateTarget,
  onUpdateTargetBasis,
  onUpdateAutomation,
  onImportBackup,
  onForceSaveLocalStorage,
  onRequestDeleteAll,
  onNotifySuccess,
  onNotifyError,
}) => {
  const [targetInput, setTargetInput] = useState(String(dailyTarget));
  const [pendingBackup, setPendingBackup] = useState<ParsedBackupPayload | null>(null);
  const [showPasteBackup, setShowPasteBackup] = useState(false);
  const [pasteInput, setPasteInput] = useState('');
  const [storageStats, setStorageStats] = useState<LocalStorageStats>(() =>
    getLocalStorageStats(STORAGE_KEY_PREFIXES),
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTargetInput(String(dailyTarget));
  }, [dailyTarget]);

  useEffect(() => {
    setStorageStats(getLocalStorageStats(STORAGE_KEY_PREFIXES));
  }, [db, dailyTarget, targetBasis, automation, drafts]);

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(targetInput);
    if (!num || num <= 0) return;
    onUpdateTarget(num);
    onNotifySuccess('Daily booking target updated');
  };

  const handleExportAllPdf = () => {
    exportLedgerPdf({
      title: 'Complete Ledger Export',
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-ledger-${today}.pdf`,
      bookings: db.bookings,
      parcels: db.parcels,
    });
    onNotifySuccess('Full PDF ledger exported');
  };

  const handleExportTodayPdf = () => {
    const bToday = db.bookings.filter((b) => b.date === today);
    const pToday = db.parcels.filter((p) => p.date === today);
    exportLedgerPdf({
      title: `Daily Report — ${formatNiceDate(today)}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-daily-${today}.pdf`,
      bookings: bToday,
      parcels: pToday,
    });
    onNotifySuccess('Today PDF report exported');
  };

  const handleExportAllCsv = () => {
    exportLedgerCsv({
      filename: `parcel-pro-ledger-${today}.csv`,
      bookings: db.bookings,
      parcels: db.parcels,
    });
    onNotifySuccess('Complete CSV ledger exported');
  };

  const buildBackupJsonString = () =>
    JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        dailyTarget,
        targetBasis,
        automation,
        drafts,
        db,
      },
      null,
      2,
    );

  const handleExportJsonBackup = () => {
    const blob = new Blob([buildBackupJsonString()], { type: 'application/json' });
    saveBlobSafe({
      blob,
      filename: `parcel-pro-backup-${today}.json`,
      mimeType: 'application/json',
      title: `Parcel Pro Backup (${today})`,
    });
    onNotifySuccess('JSON backup ready');
  };

  const handleCopyJsonBackup = () => {
    void copyTextSafe(buildBackupJsonString()).then((ok) => {
      if (ok) {
        onNotifySuccess('Backup JSON copied to clipboard');
      } else {
        onNotifyError('Could not copy backup JSON');
      }
    });
  };

  const handleParsePastedBackup = () => {
    const trimmed = pasteInput.trim();
    if (!trimmed) {
      onNotifyError('Paste backup JSON first');
      return;
    }
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const validated = parseBackupFile(parsed);
      if (!validated) {
        onNotifyError('Invalid backup JSON format');
        return;
      }
      setPendingBackup(validated);
      setShowPasteBackup(false);
      setPasteInput('');
    } catch {
      onNotifyError('Could not parse pasted JSON');
    }
  };

  const parseBackupFile = (raw: unknown): ParsedBackupPayload | null => {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    const candidateDb = (obj.db && typeof obj.db === 'object' ? obj.db : obj) as Record<
      string,
      unknown
    >;

    if (!Array.isArray(candidateDb.bookings) && !Array.isArray(candidateDb.parcels)) {
      return null;
    }

    const bookings: BookingRecord[] = Array.isArray(candidateDb.bookings)
      ? candidateDb.bookings
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .filter(
            (b) =>
              isValidIsoDate(b.date) &&
              typeof b.amount === 'number' &&
              Number.isFinite(b.amount) &&
              b.amount > 0,
          )
          .map((b, idx) => ({
            id: typeof b.id === 'string' && b.id ? b.id : `imp-b-${Date.now()}-${idx}`,
            date: b.date as string,
            amount: Number(b.amount),
            note: typeof b.note === 'string' ? b.note : '',
            pay: b.pay === 'ONLINE' ? 'ONLINE' : 'CASH',
          }))
      : [];

    const parcels: ParcelRecord[] = Array.isArray(candidateDb.parcels)
      ? candidateDb.parcels
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .filter((p) => isValidIsoDate(p.date))
          .map((p, idx) => {
            const type = p.type === 'NON' ? 'NON' : 'COD';
            const rawAmt = typeof p.amount === 'number' && Number.isFinite(p.amount) ? p.amount : 0;
            return {
              id: typeof p.id === 'string' && p.id ? p.id : `imp-p-${Date.now()}-${idx}`,
              date: p.date as string,
              name: typeof p.name === 'string' ? p.name : '',
              tracking: typeof p.tracking === 'string' ? p.tracking : '',
              cnic: typeof p.cnic === 'string' && p.cnic ? p.cnic : undefined,
              type,
              amount: type === 'NON' ? 0 : Math.max(0, rawAmt),
              pay: p.pay === 'ONLINE' ? 'ONLINE' : 'CASH',
            };
          })
      : [];

    const lockedDays = Array.isArray(candidateDb.lockedDays)
      ? candidateDb.lockedDays.filter((d): d is string => isValidIsoDate(d))
      : [];

    const exportedPdfDays = Array.isArray(candidateDb.exportedPdfDays)
      ? candidateDb.exportedPdfDays.filter((d): d is string => isValidIsoDate(d))
      : [];

    const parsedTarget =
      typeof obj.dailyTarget === 'number' && Number.isFinite(obj.dailyTarget) && obj.dailyTarget > 0
        ? obj.dailyTarget
        : undefined;
    const parsedTargetBasis: 'bookings' | 'total' | undefined =
      obj.targetBasis === 'total'
        ? 'total'
        : obj.targetBasis === 'bookings'
        ? 'bookings'
        : undefined;

    const rawAuto =
      obj.automation && typeof obj.automation === 'object'
        ? (obj.automation as Record<string, unknown>)
        : null;
    const parsedAutomation: AutomationSettings | undefined = rawAuto
      ? {
          autoPdfOnLock: rawAuto.autoPdfOnLock !== false,
          autoLockPastDays: rawAuto.autoLockPastDays !== false,
        }
      : undefined;

    const rawDrafts =
      obj.drafts && typeof obj.drafts === 'object'
        ? (obj.drafts as Record<string, unknown>)
        : null;
    const parsedDrafts: DraftState | undefined = rawDrafts
      ? {
          bDate: isValidIsoDate(rawDrafts.bDate) ? rawDrafts.bDate : '',
          bAmt: typeof rawDrafts.bAmt === 'string' ? rawDrafts.bAmt : '',
          bNote: typeof rawDrafts.bNote === 'string' ? rawDrafts.bNote : '',
          bPay: rawDrafts.bPay === 'CASH' || rawDrafts.bPay === 'ONLINE' ? rawDrafts.bPay : '',
          pDate: isValidIsoDate(rawDrafts.pDate) ? rawDrafts.pDate : '',
          pName: typeof rawDrafts.pName === 'string' ? rawDrafts.pName : '',
          pTrack: typeof rawDrafts.pTrack === 'string' ? rawDrafts.pTrack : '',
          pCnic: typeof rawDrafts.pCnic === 'string' ? rawDrafts.pCnic : '',
          pType: rawDrafts.pType === 'NON' ? 'NON' : 'COD',
          pAmt: typeof rawDrafts.pAmt === 'string' ? rawDrafts.pAmt : '',
          pPay: rawDrafts.pPay === 'CASH' || rawDrafts.pPay === 'ONLINE' ? rawDrafts.pPay : '',
        }
      : undefined;

    return {
      db: { bookings, parcels, lockedDays, exportedPdfDays },
      dailyTarget: parsedTarget,
      targetBasis: parsedTargetBasis,
      automation: parsedAutomation,
      drafts: parsedDrafts,
    };
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as unknown;
        const validated = parseBackupFile(parsed);
        if (!validated) {
          onNotifyError('Invalid backup file format');
          return;
        }
        setPendingBackup(validated);
      } catch {
        onNotifyError('Could not read JSON backup file');
      }
    };
    reader.onerror = () => onNotifyError('Failed to read backup file');
    reader.readAsText(file);
  };

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      {/* Daily Target */}
      <section className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75">
        <div className="flex min-h-[72px] items-center justify-between border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="flex min-w-0 items-center gap-2.5">
            <Target className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                Daily Booking Target
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Dashboard progress ring goal
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
          <div>
            <p className="mb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Set your daily goal in Rupees and choose whether the dashboard progress ring tracks Bookings only or Total Amount (Bookings + COD).
            </p>
            <form onSubmit={handleSaveTarget} className="flex flex-wrap items-center gap-3">
              <input
                type="number"
                min="100"
                step="100"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 font-mono text-base sm:text-sm font-bold tabular-nums text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_-4px_rgba(14,165,233,0.45)] transition-all hover:bg-sky-700 whitespace-nowrap"
              >
                Save Target
              </button>
            </form>

            {onUpdateTargetBasis && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Target Ring Basis
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-950/90">
                  {([
                    { id: 'bookings', label: 'Bookings Only' },
                    { id: 'total', label: 'Bookings + COD' },
                  ] as const).map((opt) => {
                    const active = targetBasis === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateTargetBasis(opt.id);
                          onNotifySuccess(
                            opt.id === 'total'
                              ? 'Target ring now tracks Bookings + COD'
                              : 'Target ring now tracks Bookings only',
                          );
                        }}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="mt-auto grid grid-cols-3 gap-3 border-t border-slate-200/80 pt-5 dark:border-slate-800/80">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Bookings</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {db.bookings.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Parcels</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {db.parcels.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Locked Days</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {db.lockedDays.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PDF Export Center */}
      <section className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75">
        <div className="flex min-h-[72px] items-center justify-between border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              Export Reports as PDF
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Download formatted ledger summaries for sharing or records
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Generate clean PDF statements containing income totals, Cash vs Online breakdowns, and itemized booking and parcel tables.
          </p>

          <div className="mt-auto space-y-3">
            <button
              type="button"
              onClick={handleExportAllPdf}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-3 text-sm font-semibold text-white shadow-[0_0_20px_-4px_rgba(14,165,233,0.45)] transition-all hover:bg-sky-700"
            >
              <FileDown className="h-4 w-4" />
              Export Complete Ledger (.pdf)
            </button>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={handleExportTodayPdf}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <FileDown className="h-4 w-4 shrink-0" />
                Today&apos;s PDF
              </button>
              <button
                type="button"
                onClick={handleExportAllCsv}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <FileSpreadsheet className="h-4 w-4 shrink-0" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Printer className="h-4 w-4 shrink-0" />
                Print View
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Regular PDF & Save Automation */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:col-span-2">
        <div className="flex min-h-[72px] items-center justify-between border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="flex min-w-0 items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                Automation &amp; Durable Storage
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Automatic PDF generation after locking a day and persistent offline saving
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200/80 dark:divide-slate-800/80 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="flex items-center justify-between gap-4 p-4 sm:p-6">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Auto-Generate PDF on Lock Day
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Immediately creates and downloads a PDF statement whenever you lock a day.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={automation.autoPdfOnLock}
              onClick={() => onUpdateAutomation({ autoPdfOnLock: !automation.autoPdfOnLock })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                automation.autoPdfOnLock ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                  automation.autoPdfOnLock ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 sm:p-6">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Auto-Lock &amp; PDF Past Days Regularly
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                At midnight or on reopen, advances to today&apos;s date, resets Today totals to Rs 0 while keeping past history, locks unlocked past days, and exports their PDF.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={automation.autoLockPastDays}
              onClick={() =>
                onUpdateAutomation({ autoLockPastDays: !automation.autoLockPastDays })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                automation.autoLockPastDays ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                  automation.autoLockPastDays ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Install App (Offline PWA)
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Add Parcel Pro to your phone or desktop home screen to launch and log entries offline.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton showStatusHint />
          </div>
        </div>
      </section>

      {/* Backup & Restore (JSON) */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:col-span-2">
        <div className="flex min-h-[72px] flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="flex min-w-0 items-center gap-2.5">
            <HardDriveDownload className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                Backup &amp; Restore (JSON)
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                Save a full portable backup or restore records onto another browser or device
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup
            </button>
            <button
              type="button"
              onClick={handleCopyJsonBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_18px_-4px_rgba(14,165,233,0.45)] transition-colors hover:bg-sky-700 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore File
            </button>
            <button
              type="button"
              onClick={() => setShowPasteBackup((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Paste JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain,*/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {showPasteBackup && (
          <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/70 p-4 sm:px-6 dark:border-slate-800/80 dark:bg-slate-950/50">
            <label
              htmlFor="paste-backup-json"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Paste backup JSON text (useful if device file picker is restricted)
            </label>
            <textarea
              id="paste-backup-json"
              rows={4}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder='{"version":1,"db":{"bookings":[...],"parcels":[...]}}'
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-base sm:text-xs text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleParsePastedBackup}
                className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
              >
                Load Pasted Backup
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPasteBackup(false);
                  setPasteInput('');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5 border-t border-slate-200/80 bg-slate-50/60 px-4 py-3.5 sm:px-6 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <Database className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
              <p className="truncate font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                Local Storage: {(storageStats.appBytes / 1024).toFixed(1)} KB used across{' '}
                {storageStats.keyCount} keys ({((storageStats.totalBytes / storageStats.quotaBytes) * 100).toFixed(1)}% of 5 MB quota · IndexedDB active)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onForceSaveLocalStorage();
                setStorageStats(getLocalStorageStats(STORAGE_KEY_PREFIXES));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync Local Storage Now
            </button>
          </div>
          {(() => {
            const pct = Math.min(100, (storageStats.totalBytes / storageStats.quotaBytes) * 100);
            const barClass =
              pct >= 80
                ? 'bg-rose-500'
                : pct >= 55
                ? 'bg-amber-500'
                : 'bg-sky-600 dark:bg-sky-400';
            return (
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800"
                title={`${pct.toFixed(2)}% of browser 5 MB Local Storage quota`}
              >
                <div
                  style={{ width: `${Math.max(1.5, pct)}%` }}
                  className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                />
              </div>
            );
          })()}
        </div>

        {pendingBackup && (
          <div className="flex flex-wrap items-center justify-between gap-4 bg-sky-50/70 px-4 py-4 sm:px-6 dark:bg-sky-950/30">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Ready to restore backup
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                {pendingBackup.db.bookings.length} bookings · {pendingBackup.db.parcels.length} parcels ·{' '}
                {pendingBackup.db.lockedDays.length} locked days
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onImportBackup(pendingBackup, 'merge');
                  setPendingBackup(null);
                }}
                className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap"
              >
                Merge Missing
              </button>
              <button
                type="button"
                onClick={() => {
                  onImportBackup(pendingBackup, 'replace');
                  setPendingBackup(null);
                }}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                Replace All
              </button>
              <button
                type="button"
                onClick={() => setPendingBackup(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Danger Zone — spans full width symmetrically */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200/90 bg-white/85 p-4 backdrop-blur-md sm:p-6 dark:border-rose-900/60 dark:bg-slate-900/75 lg:col-span-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-rose-600 dark:text-rose-400">
            Reset Database
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Permanently clear all bookings, parcels, and locked days from this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestDeleteAll}
          className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_-4px_rgba(225,29,72,0.45)] transition-all hover:bg-rose-700 whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-4 w-4" />
          Delete All Records
        </button>
      </section>
    </div>
  );
};
