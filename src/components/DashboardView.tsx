import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Copy,
  FileDown,
  Filter,
  Lock,
  Minus,
  Pencil,
  Plus,
  Search,
  Unlock,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BookingRecord, ParcelProDB, ParcelRecord, TabId, WorkspacePrefs } from '../types';
import { calculateTrend, formatCurrency, formatNiceDate, shiftDateStr } from '../utils/format';
import { copyTextSafe } from '../utils/clipboard';
import { exportLedgerPdf } from '../utils/pdfExport';
import { SelectDropdown } from './SelectDropdown';

type TxFilter = WorkspacePrefs['dashboardTxFilter'];

interface DashboardViewProps {
  db: ParcelProDB;
  today: string;
  dailyTarget: number;
  targetBasis?: 'bookings' | 'total';
  txFilter?: TxFilter;
  onTxFilterChange?: (filter: TxFilter) => void;
  onNavigate: (tab: TabId) => void;
  onEditBooking: (booking: BookingRecord) => void;
  onEditParcel: (parcel: ParcelRecord) => void;
  onToggleLockDay: (date: string) => void;
  onViewDay?: (date: string) => void;
  onNotifySuccess: (msg: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  today,
  dailyTarget,
  targetBasis = 'bookings',
  txFilter: controlledTxFilter,
  onTxFilterChange,
  onNavigate,
  onEditBooking,
  onEditParcel,
  onToggleLockDay,
  onViewDay,
  onNotifySuccess,
}) => {
  const [selectedHeatmapDay, setSelectedHeatmapDay] = useState<string>(today);
  const [localTxFilter, setLocalTxFilter] = useState<TxFilter>('all');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [activeTrendIdx, setActiveTrendIdx] = useState<number>(6);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);
  const txFilter = controlledTxFilter ?? localTxFilter;
  const setTxFilter = (next: TxFilter) => {
    setLocalTxFilter(next);
    onTxFilterChange?.(next);
  };
  const prevTodayRef = React.useRef(today);
  React.useEffect(() => {
    if (today !== prevTodayRef.current) {
      prevTodayRef.current = today;
      setSelectedHeatmapDay(today);
    }
  }, [today]);

  const todayStats = useMemo(() => {
    const bToday = db.bookings.filter((x) => x.date === today);
    const pToday = db.parcels.filter((x) => x.date === today);

    const totalBooking = bToday.reduce((sum, x) => sum + x.amount, 0);
    const totalCod = pToday
      .filter((x) => x.type === 'COD')
      .reduce((sum, x) => sum + x.amount, 0);
    const totalCombined = totalBooking + totalCod;
    const codToday = pToday.filter((x) => x.type === 'COD');
    const totalCash = [...bToday, ...codToday]
      .filter((x) => x.pay === 'CASH')
      .reduce((sum, x) => sum + x.amount, 0);
    const totalOnline = [...bToday, ...codToday]
      .filter((x) => x.pay === 'ONLINE')
      .reduce((sum, x) => sum + x.amount, 0);

    const lastWeekDate = shiftDateStr(today, -7);
    const lastWeekBooking = db.bookings
      .filter((x) => x.date === lastWeekDate)
      .reduce((sum, x) => sum + x.amount, 0);
    const lastWeekCod = db.parcels
      .filter((x) => x.date === lastWeekDate && x.type === 'COD')
      .reduce((sum, x) => sum + x.amount, 0);
    const bookingTrend = calculateTrend(totalBooking, lastWeekBooking);
    const codTrend = calculateTrend(totalCod, lastWeekCod);

    const targetActual = targetBasis === 'total' ? totalCombined : totalBooking;
    const targetPct = dailyTarget > 0 ? Math.min(100, Math.round((targetActual / dailyTarget) * 100)) : 0;

    const recent = [
      ...bToday.map((item) => ({ kind: 'Booking' as const, sortId: item.id, item })),
      ...pToday.map((item) => ({ kind: 'Parcel' as const, sortId: item.id, item })),
    ].sort((a, b) => b.sortId.localeCompare(a.sortId));

    return {
      totalCombined,
      totalBooking,
      totalCod,
      totalCash,
      totalOnline,
      bookingTrend,
      codTrend,
      targetPct,
      bookingCount: bToday.length,
      parcelCount: pToday.length,
      recent,
    };
  }, [db.bookings, db.parcels, today, dailyTarget, targetBasis]);

  const heatmapData = useMemo(() => {
    const base = new Date(`${today}T00:00:00`);
    const year = base.getFullYear();
    const month = base.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leadingBlanks = new Date(year, month, 1).getDay();
    const monthLabel = base.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

    const cells = [];
    let monthBookings = 0;
    let monthCod = 0;
    let activeDays = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const bDay = db.bookings.filter((x) => x.date === ds);
      const pDay = db.parcels.filter((x) => x.date === ds);
      const count = bDay.length + pDay.length;
      const bookingSum = bDay.reduce((s, x) => s + x.amount, 0);
      const codSum = pDay.filter((x) => x.type === 'COD').reduce((s, x) => s + x.amount, 0);
      monthBookings += bookingSum;
      monthCod += codSum;
      if (count > 0) activeDays += 1;
      const level = count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : 3;
      cells.push({
        day,
        dateStr: ds,
        count,
        bookingSum,
        codSum,
        level,
        isLocked: db.lockedDays.includes(ds),
      });
    }
    return { monthLabel, leadingBlanks, cells, monthBookings, monthCod, activeDays };
  }, [db.bookings, db.parcels, db.lockedDays, today]);

  const selectedDayInfo = heatmapData.cells.find((c) => c.dateStr === selectedHeatmapDay);
  const ringCircumference = 2 * Math.PI * 14;
  const ringOffset = ringCircumference - (todayStats.targetPct / 100) * ringCircumference;

  const filteredRecent = useMemo(() => {
    return todayStats.recent.filter((entry) => {
      if (txFilter === 'all') return true;
      if (txFilter === 'bookings') return entry.kind === 'Booking';
      if (txFilter === 'parcels') return entry.kind === 'Parcel';
      if (txFilter === 'cash') {
        return entry.kind === 'Booking'
          ? entry.item.pay === 'CASH'
          : entry.item.type === 'COD' && entry.item.pay === 'CASH';
      }
      if (txFilter === 'online') {
        return entry.kind === 'Booking'
          ? entry.item.pay === 'ONLINE'
          : entry.item.type === 'COD' && entry.item.pay === 'ONLINE';
      }
      return true;
    });
  }, [todayStats.recent, txFilter]);

  const sevenDayTrend = useMemo(() => {
    const base = new Date(`${today}T00:00:00`);
    const days: {
      dateStr: string;
      shortDay: string;
      bookingSum: number;
      codSum: number;
      total: number;
      count: number;
    }[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(base);
      d.setDate(base.getDate() - offset);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      const bDay = db.bookings.filter((x) => x.date === ds);
      const pDay = db.parcels.filter((x) => x.date === ds);
      const bookingSum = bDay.reduce((s, x) => s + x.amount, 0);
      const codSum = pDay.filter((x) => x.type === 'COD').reduce((s, x) => s + x.amount, 0);
      days.push({
        dateStr: ds,
        shortDay: d.toLocaleDateString('en-GB', { weekday: 'short' }),
        bookingSum,
        codSum,
        total: bookingSum + codSum,
        count: bDay.length + pDay.length,
      });
    }

    const maxTotal = Math.max(1, ...days.map((d) => d.total));
    const weekTotal = days.reduce((s, d) => s + d.total, 0);
    return { days, maxTotal, weekTotal };
  }, [db.bookings, db.parcels, today]);

  const isTodayLocked = db.lockedDays.includes(today);

  const handleCopyTodaySummary = () => {
    const lines = [
      `Parcel Pro — ${formatNiceDate(today)}`,
      `Total Amount: ${formatCurrency(todayStats.totalCombined)}`,
      `Bookings (${todayStats.bookingCount}): ${formatCurrency(todayStats.totalBooking)}`,
      `COD Parcels (${todayStats.parcelCount}): ${formatCurrency(todayStats.totalCod)}`,
      `Cash: ${formatCurrency(todayStats.totalCash)} | Online: ${formatCurrency(todayStats.totalOnline)}`,
    ].join('\n');
    void copyTextSafe(lines).then((ok) => {
      if (!ok) return;
      setCopiedSummary(true);
      onNotifySuccess('Today summary copied to clipboard');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedSummary(false), 1600);
    });
  };

  const handleExportSelectedDayPdf = (dateStr: string) => {
    const bDay = db.bookings.filter((x) => x.date === dateStr);
    const pDay = db.parcels.filter((x) => x.date === dateStr);
    exportLedgerPdf({
      title: `Daily Report — ${formatNiceDate(dateStr)}`,
      subtitle: `Generated ${formatNiceDate(today)}`,
      filename: `parcel-pro-daily-${dateStr}.pdf`,
      bookings: bDay,
      parcels: pDay,
    });
    onNotifySuccess(`Exported PDF for ${formatNiceDate(dateStr)}`);
  };

  return (
    <div className="space-y-6">
      {/* 5-column KPI strip including dedicated Total Amount box */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => onNavigate('reports')}
          className="flex min-h-[136px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-300/90 bg-slate-900 p-5 text-left text-white transition-all duration-200 hover:border-sky-500/60 hover:shadow-[0_0_24px_-6px_rgba(14,165,233,0.3)] sm:col-span-2 lg:col-span-1 dark:border-sky-500/30 dark:bg-slate-900/95"
        >
          <div className="flex h-9 w-full items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-slate-300">
              Total Amount
            </span>
            {targetBasis === 'total' ? (
              <div
                className="relative flex h-9 w-9 shrink-0 items-center justify-center"
                title={`${todayStats.targetPct}% of combined daily target`}
              >
                <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    strokeWidth="3"
                    className="stroke-slate-700"
                  />
                  <motion.circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    initial={{ strokeDashoffset: ringCircumference }}
                    animate={{ strokeDashoffset: ringOffset }}
                    transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                    className="stroke-sky-400"
                  />
                </svg>
                <span className="absolute font-mono text-[10px] font-bold tabular-nums text-white">
                  {todayStats.targetPct}%
                </span>
              </div>
            ) : (
              <span className="shrink-0 font-mono text-[11px] font-semibold text-sky-400">
                TODAY
              </span>
            )}
          </div>
          <p className="truncate font-mono text-2xl font-bold tabular-nums text-white">
            {formatCurrency(todayStats.totalCombined)}
          </p>
          <p className="truncate text-xs text-slate-400">
            {targetBasis === 'total'
              ? `${todayStats.bookingCount + todayStats.parcelCount} entries · Target ${formatCurrency(dailyTarget)}`
              : `${todayStats.bookingCount + todayStats.parcelCount} entries · Bookings + COD`}
          </p>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => onNavigate('bookings')}
          className="flex min-h-[136px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 p-5 text-left backdrop-blur-md transition-all duration-200 hover:border-sky-300/80 hover:shadow-[0_0_24px_-6px_rgba(14,165,233,0.22)] dark:border-slate-800/90 dark:bg-slate-900/75 dark:hover:border-sky-500/40 dark:hover:shadow-[0_0_26px_-6px_rgba(56,189,248,0.2)]"
        >
          <div className="flex h-9 w-full items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
              Today Booking
            </span>
            {targetBasis === 'bookings' ? (
              <div
                className="relative flex h-9 w-9 shrink-0 items-center justify-center"
                title={`${todayStats.targetPct}% of daily target`}
              >
                <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                  <circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    strokeWidth="3"
                    className="stroke-slate-200 dark:stroke-slate-800"
                  />
                  <motion.circle
                    cx="18"
                    cy="18"
                    r="14"
                    fill="none"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    initial={{ strokeDashoffset: ringCircumference }}
                    animate={{ strokeDashoffset: ringOffset }}
                    transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                    className="stroke-sky-600 dark:stroke-sky-400"
                  />
                </svg>
                <span className="absolute font-mono text-[10px] font-bold tabular-nums text-slate-700 dark:text-slate-200">
                  {todayStats.targetPct}%
                </span>
              </div>
            ) : (
              <span
                title={todayStats.bookingTrend.label}
                aria-label={todayStats.bookingTrend.label}
                className={`inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold ${
                  todayStats.bookingTrend.direction === 'up'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : todayStats.bookingTrend.direction === 'down'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {todayStats.bookingTrend.direction === 'up' && <ArrowUpRight className="h-3.5 w-3.5" />}
                {todayStats.bookingTrend.direction === 'down' && <ArrowDownRight className="h-3.5 w-3.5" />}
                {todayStats.bookingTrend.direction === 'neutral' && <Minus className="h-3.5 w-3.5" />}
                {todayStats.bookingTrend.value}
              </span>
            )}
          </div>
          <p className="truncate font-mono text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
            {formatCurrency(todayStats.totalBooking)}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {targetBasis === 'bookings'
              ? `${todayStats.bookingCount} entries · Target ${formatCurrency(dailyTarget)}`
              : `${todayStats.bookingCount} bookings logged today`}
          </p>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => onNavigate('parcels')}
          className="flex min-h-[136px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 p-5 text-left backdrop-blur-md transition-all duration-200 hover:border-violet-300/80 hover:shadow-[0_0_24px_-6px_rgba(139,92,246,0.22)] dark:border-slate-800/90 dark:bg-slate-900/75 dark:hover:border-violet-500/40 dark:hover:shadow-[0_0_26px_-6px_rgba(167,139,250,0.2)]"
        >
          <div className="flex h-9 w-full items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
              Today COD
            </span>
            <span
              title={todayStats.codTrend.label}
              aria-label={todayStats.codTrend.label}
              className={`inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold ${
                todayStats.codTrend.direction === 'up'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : todayStats.codTrend.direction === 'down'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {todayStats.codTrend.direction === 'up' && <ArrowUpRight className="h-3.5 w-3.5" />}
              {todayStats.codTrend.direction === 'down' && <ArrowDownRight className="h-3.5 w-3.5" />}
              {todayStats.codTrend.direction === 'neutral' && <Minus className="h-3.5 w-3.5" />}
              {todayStats.codTrend.value}
            </span>
          </div>
          <p className="truncate font-mono text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
            {formatCurrency(todayStats.totalCod)}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {todayStats.parcelCount} parcels logged today
          </p>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => onNavigate('bookings')}
          className="flex min-h-[136px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 p-5 text-left backdrop-blur-md transition-all duration-200 hover:border-amber-300/80 hover:shadow-[0_0_24px_-6px_rgba(245,158,11,0.22)] dark:border-slate-800/90 dark:bg-slate-900/75 dark:hover:border-amber-500/40 dark:hover:shadow-[0_0_26px_-6px_rgba(251,191,36,0.18)]"
        >
          <div className="flex h-9 w-full items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
              Cash Collected
            </span>
            <span className="shrink-0 font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
              CASH
            </span>
          </div>
          <p className="truncate font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {formatCurrency(todayStats.totalCash)}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            Bookings + COD in drawer
          </p>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.99 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => onNavigate('parcels')}
          className="flex min-h-[136px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 p-5 text-left backdrop-blur-md transition-all duration-200 hover:border-emerald-300/80 hover:shadow-[0_0_24px_-6px_rgba(16,185,129,0.22)] dark:border-slate-800/90 dark:bg-slate-900/75 dark:hover:border-emerald-500/40 dark:hover:shadow-[0_0_26px_-6px_rgba(52,211,153,0.18)]"
        >
          <div className="flex h-9 w-full items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
              Online Collected
            </span>
            <span className="shrink-0 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              ONLINE
            </span>
          </div>
          <p className="truncate font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatCurrency(todayStats.totalOnline)}
          </p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            Bank / wallet transfers today
          </p>
        </motion.button>
      </div>

      {/* Symmetrical 50/50 two-column dashboard grid */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        {/* Recent Transactions */}
        <section className="print-expand flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[540px]">
          <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                Today&apos;s Transactions
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {formatNiceDate(today)}
                {isTodayLocked ? ' · Locked' : ''}
              </p>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-2">
              <div className="w-[126px]">
                <SelectDropdown
                  compact
                  align="right"
                  ariaLabel="Filter today transactions"
                  value={txFilter}
                  onChange={setTxFilter}
                  icon={<Filter className="h-3 w-3" />}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'bookings', label: 'Bookings' },
                    { value: 'parcels', label: 'Parcels' },
                    { value: 'cash', label: 'Cash' },
                    { value: 'online', label: 'Online' },
                  ]}
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={handleCopyTodaySummary}
                title="Copy today's summary text"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all duration-150 hover:border-sky-300 hover:bg-sky-50/70 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-sky-600 dark:hover:bg-slate-800"
              >
                {copiedSummary ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedSummary ? 'Copied' : 'Copy'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('bookings')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all duration-150 hover:border-sky-300 hover:bg-sky-50/70 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-sky-600 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Booking
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('parcels')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all duration-150 hover:border-sky-300 hover:bg-sky-50/70 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-sky-600 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Parcel
              </motion.button>
            </div>
          </div>

          {filteredRecent.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {todayStats.recent.length === 0
                  ? 'No entries recorded today'
                  : 'No entries match this filter'}
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
                {todayStats.recent.length === 0
                  ? 'Record your first daily booking or COD parcel to see live totals and cash split.'
                  : 'Switch the filter dropdown above to view all transactions recorded today.'}
              </p>
              {todayStats.recent.length === 0 && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onNavigate('bookings')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_20px_-4px_rgba(14,165,233,0.45)] transition-all duration-200 hover:bg-sky-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Log First Booking
                </motion.button>
              )}
            </div>
          ) : (
            <div className="print-expand flex-1 divide-y divide-slate-200/80 overflow-y-auto dark:divide-slate-800/80">
              <AnimatePresence initial={false}>
                {filteredRecent.map((entry) => {
                  if (entry.kind === 'Booking') {
                    const b = entry.item;
                    return (
                      <motion.div
                        key={`b-${b.id}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        onDoubleClick={() => {
                          if (!isTodayLocked) onEditBooking(b);
                        }}
                        className={`flex min-w-0 items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-150 sm:px-6 ${
                          isTodayLocked
                            ? 'bg-slate-50/40 dark:bg-slate-900/40'
                            : 'cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrency(b.amount)}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            Booking · {b.note || 'No customer note'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono text-xs font-semibold ${
                              b.pay === 'CASH'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {b.pay}
                          </span>
                          <button
                            type="button"
                            disabled={isTodayLocked}
                            onClick={() => onEditBooking(b)}
                            aria-label="Edit booking"
                            title={isTodayLocked ? 'Unlock day to edit' : 'Edit booking'}
                            className="rounded-md p-2 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    );
                  }

                  const p = entry.item;
                  return (
                    <motion.div
                      key={`p-${p.id}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      onDoubleClick={() => {
                        if (!isTodayLocked) onEditParcel(p);
                      }}
                      className={`flex min-w-0 items-center justify-between gap-3 px-4 py-3.5 transition-colors duration-150 sm:px-6 ${
                        isTodayLocked
                          ? 'bg-slate-50/40 dark:bg-slate-900/40'
                          : 'cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {p.name || p.tracking || 'Parcel'}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                          Parcel · {p.type === 'COD' ? formatCurrency(p.amount) : 'Non-COD'}
                          {p.tracking ? ` · ${p.tracking}` : ''}
                          {p.cnic ? ` · ${p.cnic}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-xs font-semibold ${
                            p.type === 'NON'
                              ? 'text-slate-500 dark:text-slate-400'
                              : p.pay === 'CASH'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {p.type === 'NON' ? 'PREPAID' : p.pay}
                        </span>
                        <button
                          type="button"
                          disabled={isTodayLocked}
                          onClick={() => onEditParcel(p)}
                          aria-label="Edit parcel"
                          title={isTodayLocked ? 'Unlock day to edit' : 'Edit parcel'}
                          className="rounded-md p-2 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* Month Activity Heatmap */}
        <section className="print-expand flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[540px]">
          <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                Month Activity
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {heatmapData.monthLabel} · {heatmapData.activeDays} active days
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              <span>Less</span>
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-100 dark:bg-slate-800" />
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-200 dark:bg-sky-900" />
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-400 dark:bg-sky-700" />
              <span className="h-2.5 w-2.5 rounded-xs bg-sky-600 dark:bg-sky-500" />
              <span>More</span>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-between overflow-y-auto p-4 sm:px-6 sm:py-5">
            <div>
              <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: heatmapData.leadingBlanks }).map((_, i) => (
                  <div key={`blank-${i}`} aria-hidden="true" className="h-9" />
                ))}
                {heatmapData.cells.map((cell) => {
                  const isSelected = cell.dateStr === selectedHeatmapDay;
                  const levelClasses =
                    cell.level === 0
                      ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      : cell.level === 1
                      ? 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
                      : cell.level === 2
                      ? 'bg-sky-400 text-white dark:bg-sky-700 dark:text-white'
                      : 'bg-sky-600 text-white shadow-[0_0_12px_-3px_rgba(14,165,233,0.45)] dark:bg-sky-500 dark:text-slate-950';

                  return (
                    <motion.button
                      key={cell.dateStr}
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      onClick={() => setSelectedHeatmapDay(cell.dateStr)}
                      title={`${formatNiceDate(cell.dateStr)}: ${cell.count} records`}
                      className={`relative flex h-9 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums transition-all duration-150 hover:brightness-95 dark:hover:brightness-110 ${levelClasses} ${
                        isSelected
                          ? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-slate-900'
                          : ''
                      }`}
                    >
                      {cell.day}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 space-y-3 border-t border-slate-200/80 pt-3.5 dark:border-slate-800/80">
              <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-800/80">
                <div className="min-w-0 pr-2">
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Month Bookings
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(heatmapData.monthBookings)}
                  </p>
                </div>
                <div className="min-w-0 px-2">
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Month COD
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(heatmapData.monthCod)}
                  </p>
                </div>
                <div className="min-w-0 pl-2">
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Month Total
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-sky-600 dark:text-sky-400">
                    {formatCurrency(heatmapData.monthBookings + heatmapData.monthCod)}
                  </p>
                </div>
              </div>

              {selectedDayInfo && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-800/80">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatNiceDate(selectedDayInfo.dateStr)}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {selectedDayInfo.count} entries · B: {formatCurrency(selectedDayInfo.bookingSum)} · COD:{' '}
                      {formatCurrency(selectedDayInfo.codSum)}
                    </p>
                  </div>
                  <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                    {onViewDay && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => onViewDay(selectedDayInfo.dateStr)}
                        aria-label={`View records for ${formatNiceDate(selectedDayInfo.dateStr)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600"
                      >
                        <Search className="h-3.5 w-3.5" />
                        View
                      </motion.button>
                    )}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleExportSelectedDayPdf(selectedDayInfo.dateStr)}
                      aria-label={`Export PDF for ${formatNiceDate(selectedDayInfo.dateStr)}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50/70 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-600"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      PDF
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => onToggleLockDay(selectedDayInfo.dateStr)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedDayInfo.isLocked
                          ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {selectedDayInfo.isLocked ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Locked
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          Lock Day
                        </>
                      )}
                    </motion.button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 7-Day Income Trend */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
                Last 7 Days Trend
              </h2>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-sky-600 dark:bg-sky-400" />
                  Bookings
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-violet-500 dark:bg-violet-400" />
                  COD
                </span>
              </div>
            </div>
            <p className="mt-0.5 truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              7-day total: {formatCurrency(sevenDayTrend.weekTotal)}
            </p>
          </div>
          {sevenDayTrend.days[activeTrendIdx] && (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {formatNiceDate(sevenDayTrend.days[activeTrendIdx].dateStr)}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                Bookings {formatCurrency(sevenDayTrend.days[activeTrendIdx].bookingSum)}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono font-semibold tabular-nums text-violet-600 dark:text-violet-400">
                COD {formatCurrency(sevenDayTrend.days[activeTrendIdx].codSum)}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-7 items-end gap-1.5 sm:gap-4">
            {sevenDayTrend.days.map((d, idx) => {
              const totalPct = d.total > 0 ? Math.max(8, Math.round((d.total / sevenDayTrend.maxTotal) * 100)) : 4;
              const bookingRatio = d.total > 0 ? (d.bookingSum / d.total) * 100 : 0;
              const isSelected = idx === activeTrendIdx;
              const isToday = d.dateStr === today;

              return (
                <button
                  key={d.dateStr}
                  type="button"
                  onClick={() => {
                    setActiveTrendIdx(idx);
                    if (d.dateStr.slice(0, 7) === today.slice(0, 7)) {
                      setSelectedHeatmapDay(d.dateStr);
                    }
                  }}
                  className={`group flex min-w-0 flex-col items-center gap-1.5 sm:gap-2 rounded-lg p-1 sm:p-1.5 transition-colors ${
                    isSelected
                      ? 'bg-slate-100/80 dark:bg-slate-800/70'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className="max-w-full truncate font-mono text-[9px] sm:text-[10px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {d.total > 0 ? d.total.toLocaleString('en-PK') : '—'}
                  </span>
                  <div className="flex h-28 w-full max-w-[36px] items-end justify-center rounded-md bg-slate-100/90 p-0.5 dark:bg-slate-800/80">
                    <div
                      style={{ height: `${totalPct}%` }}
                      className="flex w-full flex-col justify-end overflow-hidden rounded-sm transition-all duration-300"
                    >
                      {d.codSum > 0 && (
                        <div
                          style={{ height: `${100 - bookingRatio}%` }}
                          className="w-full bg-violet-500 dark:bg-violet-400"
                        />
                      )}
                      {d.bookingSum > 0 && (
                        <div
                          style={{ height: `${bookingRatio}%` }}
                          className="w-full bg-sky-600 dark:bg-sky-400"
                        />
                      )}
                      {d.total === 0 && (
                        <div className="h-full w-full bg-slate-200/80 dark:bg-slate-700/60" />
                      )}
                    </div>
                  </div>
                  <div className="text-center">
                    <p
                      className={`text-[11px] font-semibold ${
                        isToday
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {isToday ? 'Today' : d.shortDay}
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                      {d.dateStr.slice(8)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
