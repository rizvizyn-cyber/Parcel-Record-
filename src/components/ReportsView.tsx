import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileDown,
  FileSpreadsheet,
  Lock,
  Minus,
  Printer,
  Search,
  Unlock,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ParcelProDB, WorkspacePrefs } from '../types';
import { calculateTrend, formatCurrency, formatNiceDate, shiftDateStr } from '../utils/format';
import { copyTextSafe } from '../utils/clipboard';
import { exportLedgerCsv } from '../utils/csvExport';
import { exportLedgerPdf } from '../utils/pdfExport';
import { DatePickerDropdown } from './DatePickerDropdown';
import { SelectDropdown, SelectOption } from './SelectDropdown';

interface ReportsViewProps {
  db: ParcelProDB;
  today: string;
  historyStatus?: WorkspacePrefs['historyStatus'];
  onHistoryStatusChange?: (status: WorkspacePrefs['historyStatus']) => void;
  onToggleLockDay: (date: string) => void;
  onLockAllPastDays?: () => void;
  onViewDay?: (date: string) => void;
  onNotifySuccess: (msg: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  db,
  today,
  historyStatus: controlledHistoryStatus,
  onHistoryStatusChange,
  onToggleLockDay,
  onLockAllPastDays,
  onViewDay,
  onNotifySuccess,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(today.slice(0, 7));
  const [localHistoryStatus, setLocalHistoryStatus] = useState<WorkspacePrefs['historyStatus']>('all');
  const [historyMonth, setHistoryMonth] = useState<string>('all');
  const [copiedMonthSummary, setCopiedMonthSummary] = useState(false);
  const [rangeStart, setRangeStart] = useState(() => `${today.slice(0, 7)}-01`);
  const [rangeEnd, setRangeEnd] = useState(today);
  const prevTodayRef = useRef(today);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (today !== prevTodayRef.current) {
      const prevToday = prevTodayRef.current;
      prevTodayRef.current = today;
      if (selectedMonth === prevToday.slice(0, 7)) {
        setSelectedMonth(today.slice(0, 7));
      }
      if (rangeStart === `${prevToday.slice(0, 7)}-01`) {
        setRangeStart(`${today.slice(0, 7)}-01`);
      }
      if (rangeEnd === prevToday) {
        setRangeEnd(today);
      }
    }
  }, [today, selectedMonth, rangeStart, rangeEnd]);

  const historyStatus = controlledHistoryStatus ?? localHistoryStatus;
  const setHistoryStatus = (next: WorkspacePrefs['historyStatus']) => {
    setLocalHistoryStatus(next);
    onHistoryStatusChange?.(next);
  };

  const monthOptions = useMemo<SelectOption[]>(() => {
    const months = new Set<string>();
    const [curYear, curMonth] = today.slice(0, 7).split('-').map(Number);
    for (let i = 0; i < 12; i++) {
      const d = new Date(curYear, curMonth - 1 - i, 1);
      months.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    db.bookings.forEach((b) => months.add(b.date.slice(0, 7)));
    db.parcels.forEach((p) => months.add(p.date.slice(0, 7)));

    return Array.from(months)
      .sort()
      .reverse()
      .map((ym) => {
        const count =
          db.bookings.filter((b) => b.date.startsWith(ym)).length +
          db.parcels.filter((p) => p.date.startsWith(ym)).length;
        const label = new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', {
          month: 'long',
          year: 'numeric',
        });
        return {
          value: ym,
          label,
          hint: count > 0 ? `${count} rec` : undefined,
        };
      });
  }, [db.bookings, db.parcels, today]);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const nextYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (nextYm <= today.slice(0, 7)) {
      setSelectedMonth(nextYm);
    }
  };

  const monthSummary = useMemo(() => {
    const bMonth = db.bookings.filter((x) => x.date.startsWith(selectedMonth));
    const pMonth = db.parcels.filter((x) => x.date.startsWith(selectedMonth));

    const totalBooking = bMonth.reduce((s, x) => s + x.amount, 0);
    const codMonth = pMonth.filter((x) => x.type === 'COD');
    const totalCod = codMonth.reduce((s, x) => s + x.amount, 0);
    const totalIncome = totalBooking + totalCod;
    const cash = [...bMonth, ...codMonth]
      .filter((x) => x.pay === 'CASH')
      .reduce((s, x) => s + x.amount, 0);
    const online = [...bMonth, ...codMonth]
      .filter((x) => x.pay === 'ONLINE')
      .reduce((s, x) => s + x.amount, 0);

    const [y, m] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const prevMonthYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    const prevBookings = db.bookings
      .filter((x) => x.date.startsWith(prevMonthYm))
      .reduce((s, x) => s + x.amount, 0);
    const prevCod = db.parcels
      .filter((x) => x.date.startsWith(prevMonthYm) && x.type === 'COD')
      .reduce((s, x) => s + x.amount, 0);
    const incomeTrend = calculateTrend(totalIncome, prevBookings + prevCod, 'prev mo');

    return {
      totalIncome,
      totalBooking,
      totalCod,
      cash,
      online,
      incomeTrend,
      bookingCount: bMonth.length,
      parcelCount: pMonth.length,
      bMonth,
      pMonth,
    };
  }, [db.bookings, db.parcels, selectedMonth]);

  const rangeSummary = useMemo(() => {
    const effectiveStart = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
    const effectiveEnd = rangeEnd >= rangeStart ? rangeEnd : rangeStart;
    const bRange = db.bookings.filter((x) => x.date >= effectiveStart && x.date <= effectiveEnd);
    const pRange = db.parcels.filter((x) => x.date >= effectiveStart && x.date <= effectiveEnd);
    const codRange = pRange.filter((x) => x.type === 'COD');
    const totalBooking = bRange.reduce((s, x) => s + x.amount, 0);
    const totalCod = codRange.reduce((s, x) => s + x.amount, 0);
    const cash = [...bRange, ...codRange]
      .filter((x) => x.pay === 'CASH')
      .reduce((s, x) => s + x.amount, 0);
    const online = [...bRange, ...codRange]
      .filter((x) => x.pay === 'ONLINE')
      .reduce((s, x) => s + x.amount, 0);

    return {
      effectiveStart,
      effectiveEnd,
      bRange,
      pRange,
      totalBooking,
      totalCod,
      totalIncome: totalBooking + totalCod,
      cash,
      online,
    };
  }, [db.bookings, db.parcels, rangeStart, rangeEnd]);

  const earliestDate = useMemo(() => {
    let min = today;
    for (const b of db.bookings) if (b.date < min) min = b.date;
    for (const p of db.parcels) if (p.date < min) min = p.date;
    return min;
  }, [db.bookings, db.parcels, today]);

  const dailyHistory = useMemo(() => {
    const allDates = new Set<string>();
    db.bookings.forEach((b) => allDates.add(b.date));
    db.parcels.forEach((p) => allDates.add(p.date));

    return Array.from(allDates)
      .sort()
      .reverse()
      .map((date) => {
        const bDay = db.bookings.filter((x) => x.date === date);
        const pDay = db.parcels.filter((x) => x.date === date);
        const bookingTotal = bDay.reduce((s, x) => s + x.amount, 0);
        const codTotal = pDay
          .filter((x) => x.type === 'COD')
          .reduce((s, x) => s + x.amount, 0);
        return {
          date,
          bookingTotal,
          codTotal,
          dayTotal: bookingTotal + codTotal,
          count: bDay.length + pDay.length,
          bDay,
          pDay,
          isLocked: db.lockedDays.includes(date),
        };
      });
  }, [db.bookings, db.parcels, db.lockedDays]);

  const historyMonthOptions = useMemo<SelectOption[]>(() => {
    const ymSet = new Set<string>();
    dailyHistory.forEach((d) => ymSet.add(d.date.slice(0, 7)));
    const options: SelectOption[] = [{ value: 'all', label: 'All Months' }];
    Array.from(ymSet)
      .sort()
      .reverse()
      .forEach((ym) => {
        const label = new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-GB', {
          month: 'short',
          year: 'numeric',
        });
        options.push({ value: ym, label });
      });
    return options;
  }, [dailyHistory]);

  const filteredHistory = useMemo(() => {
    return dailyHistory.filter((day) => {
      if (historyStatus === 'locked' && !day.isLocked) return false;
      if (historyStatus === 'unlocked' && day.isLocked) return false;
      if (historyMonth !== 'all' && !day.date.startsWith(historyMonth)) return false;
      return true;
    });
  }, [dailyHistory, historyStatus, historyMonth]);

  const filteredHistoryTotal = useMemo(
    () => filteredHistory.reduce((sum, day) => sum + day.dayTotal, 0),
    [filteredHistory],
  );

  const handleExportMonthPdf = () => {
    const monthLabel = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    });
    exportLedgerPdf({
      title: `Monthly Report — ${monthLabel}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-report-${selectedMonth}.pdf`,
      bookings: monthSummary.bMonth,
      parcels: monthSummary.pMonth,
    });
    onNotifySuccess(`Exported ${selectedMonth} PDF report`);
  };

  const handleExportMonthCsv = () => {
    exportLedgerCsv({
      filename: `parcel-pro-report-${selectedMonth}.csv`,
      bookings: monthSummary.bMonth,
      parcels: monthSummary.pMonth,
    });
    onNotifySuccess(`Exported ${selectedMonth} CSV report`);
  };

  const handleCopyMonthSummary = () => {
    const monthLabel = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
    });
    const lines = [
      `Parcel Pro — ${monthLabel}`,
      `Total Income: ${formatCurrency(monthSummary.totalIncome)} (${monthSummary.incomeTrend.label})`,
      `Bookings (${monthSummary.bookingCount}): ${formatCurrency(monthSummary.totalBooking)}`,
      `COD Parcels (${monthSummary.parcelCount}): ${formatCurrency(monthSummary.totalCod)}`,
      `Cash: ${formatCurrency(monthSummary.cash)} | Online: ${formatCurrency(monthSummary.online)}`,
    ].join('\n');
    void copyTextSafe(lines).then((ok) => {
      if (!ok) return;
      setCopiedMonthSummary(true);
      onNotifySuccess(`${monthLabel} summary copied`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedMonthSummary(false), 1600);
    });
  };

  const handleExportRangePdf = () => {
    const { effectiveStart, effectiveEnd, bRange, pRange } = rangeSummary;
    exportLedgerPdf({
      title: `Custom Report — ${formatNiceDate(effectiveStart)} to ${formatNiceDate(effectiveEnd)}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-${effectiveStart}-to-${effectiveEnd}.pdf`,
      bookings: bRange,
      parcels: pRange,
    });
    onNotifySuccess('Exported custom date range PDF');
  };

  const handleExportRangeCsv = () => {
    const { effectiveStart, effectiveEnd, bRange, pRange } = rangeSummary;
    exportLedgerCsv({
      filename: `parcel-pro-${effectiveStart}-to-${effectiveEnd}.csv`,
      bookings: bRange,
      parcels: pRange,
    });
    onNotifySuccess('Exported custom date range CSV');
  };

  const handleExportDayPdf = (date: string) => {
    const bDay = db.bookings.filter((x) => x.date === date);
    const pDay = db.parcels.filter((x) => x.date === date);
    exportLedgerPdf({
      title: `Daily Report — ${formatNiceDate(date)}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-daily-${date}.pdf`,
      bookings: bDay,
      parcels: pDay,
    });
    onNotifySuccess(`Exported PDF for ${formatNiceDate(date)}`);
  };

  const handleExportDayCsv = (date: string) => {
    const bDay = db.bookings.filter((x) => x.date === date);
    const pDay = db.parcels.filter((x) => x.date === date);
    exportLedgerCsv({
      filename: `parcel-pro-daily-${date}.csv`,
      bookings: bDay,
      parcels: pDay,
    });
    onNotifySuccess(`Exported CSV for ${formatNiceDate(date)}`);
  };

  const unlockedPastDaysCount = useMemo(
    () => dailyHistory.filter((d) => d.date < today && !d.isLocked).length,
    [dailyHistory, today],
  );

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      {/* Monthly Report */}
      <section className="print-expand flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[520px]">
        <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              Monthly Report
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              Revenue &amp; collection breakdown
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2 no-print">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleExportMonthPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_-4px_rgba(14,165,233,0.45)] transition-colors duration-150 hover:bg-sky-700 whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5" />
              Export PDF
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleExportMonthCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={handleCopyMonthSummary}
              title="Copy monthly summary text"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {copiedMonthSummary ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedMonthSummary ? 'Copied' : 'Copy'}
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </motion.button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mb-5">
            <label htmlFor="report-month-select" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Select Month
            </label>
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50/90 text-slate-700 transition-colors hover:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <ChevronLeft className="h-4 w-4" />
              </motion.button>
              <div className="min-w-0 flex-1">
                <SelectDropdown
                  id="report-month-select"
                  ariaLabel="Select report month"
                  value={selectedMonth}
                  onChange={setSelectedMonth}
                  icon={<Calendar className="h-4 w-4" />}
                  options={monthOptions}
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                disabled={selectedMonth >= today.slice(0, 7)}
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50/90 text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                <ChevronRight className="h-4 w-4" />
              </motion.button>
            </div>
          </div>

          <div className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/80 dark:divide-slate-800/80 dark:border-slate-800/80">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Income (Bookings + COD)
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  {monthSummary.bookingCount} bookings · {monthSummary.parcelCount} parcels
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className="block font-mono text-lg font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {formatCurrency(monthSummary.totalIncome)}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold ${
                    monthSummary.incomeTrend.direction === 'up'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : monthSummary.incomeTrend.direction === 'down'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {monthSummary.incomeTrend.direction === 'up' && <ArrowUpRight className="h-3 w-3" />}
                  {monthSummary.incomeTrend.direction === 'down' && <ArrowDownRight className="h-3 w-3" />}
                  {monthSummary.incomeTrend.direction === 'neutral' && <Minus className="h-3 w-3" />}
                  {monthSummary.incomeTrend.label}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Bookings Subtotal
              </span>
              <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(monthSummary.totalBooking)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                COD Subtotal
              </span>
              <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(monthSummary.totalCod)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cash Received
              </span>
              <span className="shrink-0 font-mono text-base font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {formatCurrency(monthSummary.cash)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Online Received
              </span>
              <span className="shrink-0 font-mono text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCurrency(monthSummary.online)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Previous Days History */}
      <section className="print-expand flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[520px]">
        <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              Previous Days History
            </h2>
            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {filteredHistory.length} days · Total {formatCurrency(filteredHistoryTotal)}
            </p>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-2 no-print">
            {onLockAllPastDays && unlockedPastDaysCount > 0 && (
              <button
                type="button"
                onClick={onLockAllPastDays}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <Lock className="h-3 w-3" />
                Lock Past ({unlockedPastDaysCount})
              </button>
            )}
            <div className="w-[116px]">
              <SelectDropdown
                compact
                align="right"
                ariaLabel="Filter history by month"
                value={historyMonth}
                onChange={setHistoryMonth}
                options={historyMonthOptions}
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100/90 p-1 dark:bg-slate-800/90">
              {([
                { id: 'all', label: 'All' },
                { id: 'unlocked', label: 'Unlocked' },
                { id: 'locked', label: 'Locked' },
              ] as const).map((tab) => {
                const active = historyStatus === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryStatus(tab.id)}
                    className={`relative rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="historyStatusPill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-slate-900"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {dailyHistory.length === 0 ? 'No history available yet' : 'No matching days'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {dailyHistory.length === 0
                ? 'Daily summaries will appear here once bookings or parcels are saved.'
                : 'Try switching the month or lock status filter above.'}
            </p>
          </div>
        ) : (
          <div className="print-expand flex-1 divide-y divide-slate-200/80 overflow-y-auto dark:divide-slate-800/80">
            {filteredHistory.map((day) => (
              <div
                key={day.date}
                className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-slate-50/80 sm:flex-nowrap sm:px-6 dark:hover:bg-slate-800/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                      {formatNiceDate(day.date)}
                    </p>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono text-xs font-bold tabular-nums text-sky-600 dark:text-sky-400">
                      {formatCurrency(day.dayTotal)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {day.count} entries · Booking: {formatCurrency(day.bookingTotal)} · COD:{' '}
                    {formatCurrency(day.codTotal)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
                  {onViewDay && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => onViewDay(day.date)}
                      aria-label={`View records for ${formatNiceDate(day.date)}`}
                      title="Inspect day records"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </motion.button>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleExportDayPdf(day.date)}
                    aria-label={`Export PDF for ${formatNiceDate(day.date)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    PDF
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleExportDayCsv(day.date)}
                    aria-label={`Export CSV for ${formatNiceDate(day.date)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    CSV
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => onToggleLockDay(day.date)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      day.isLocked
                        ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {day.isLocked ? (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        Lock
                      </>
                    )}
                  </motion.button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Custom Date Range Export */}
      <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:col-span-2 no-print">
        <div className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              Custom Date Range Export
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {formatNiceDate(rangeSummary.effectiveStart)} – {formatNiceDate(rangeSummary.effectiveEnd)} ·{' '}
              {rangeSummary.bRange.length + rangeSummary.pRange.length} entries
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRangeStart(shiftDateStr(today, -6));
                setRangeEnd(today);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeStart(`${today.slice(0, 7)}-01`);
                setRangeEnd(today);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeStart(earliestDate);
                setRangeEnd(today);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              All Time
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-4 lg:items-end">
          <div>
            <label htmlFor="range-start-date" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              From Date
            </label>
            <DatePickerDropdown
              id="range-start-date"
              value={rangeStart}
              maxDate={today}
              lockedDays={db.lockedDays}
              onChange={(next) => {
                setRangeStart(next);
                if (next > rangeEnd) setRangeEnd(next);
              }}
            />
          </div>
          <div>
            <label htmlFor="range-end-date" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              To Date
            </label>
            <DatePickerDropdown
              id="range-end-date"
              value={rangeEnd}
              maxDate={today}
              lockedDays={db.lockedDays}
              onChange={(next) => {
                setRangeEnd(next);
                if (next < rangeStart) setRangeStart(next);
              }}
            />
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleExportRangePdf}
            className="inline-flex h-[42px] items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-xs font-semibold text-white shadow-[0_0_16px_-4px_rgba(14,165,233,0.45)] transition-colors hover:bg-sky-700 whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5" />
            Export Range PDF
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={handleExportRangeCsv}
            className="inline-flex h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50/90 px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Range CSV
          </motion.button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200/80 border-t border-slate-200/80 bg-slate-50/70 sm:grid-cols-5 sm:divide-y-0 dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="min-w-0 px-4 py-3 sm:px-5">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Range Total</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {formatCurrency(rangeSummary.totalIncome)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-3">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Bookings ({rangeSummary.bRange.length})
            </p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(rangeSummary.totalBooking)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-3">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              COD ({rangeSummary.pRange.length} parcels)
            </p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-violet-600 dark:text-violet-400">
              {formatCurrency(rangeSummary.totalCod)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-3">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Cash</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {formatCurrency(rangeSummary.cash)}
            </p>
          </div>
          <div className="col-span-2 min-w-0 px-4 py-3 sm:col-span-1 sm:px-5">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Online</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(rangeSummary.online)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
