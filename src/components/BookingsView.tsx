import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, CopyPlus, Filter, Lock, Pencil, RotateCcw, Search, Trash2, Unlock, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BookingRecord, DraftState, PaymentMethod, WorkspacePrefs } from '../types';
import { formatCurrency, formatNiceDate } from '../utils/format';
import { DatePickerDropdown } from './DatePickerDropdown';
import { SelectDropdown } from './SelectDropdown';

type BookingSort = WorkspacePrefs['bookingsSort'];

interface BookingsViewProps {
  bookings: BookingRecord[];
  today: string;
  lockedDays: string[];
  editingBooking: BookingRecord | null;
  defaultPay: PaymentMethod;
  drafts: DraftState;
  listFilter?: WorkspacePrefs['bookingsListFilter'];
  sortBy?: BookingSort;
  onListFilterChange?: (filter: WorkspacePrefs['bookingsListFilter']) => void;
  onSortChange?: (sort: BookingSort) => void;
  onDraftChange: (patch: Partial<DraftState>) => void;
  onSave: (payload: { date: string; amount: number; note: string; pay: PaymentMethod }) => boolean;
  onEdit: (booking: BookingRecord) => void;
  onCancelEdit: () => void;
  onRequestDelete: (booking: BookingRecord) => void;
  onToggleLockDay?: (date: string) => void;
  onNotifyError: (msg: string) => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  bookings,
  today,
  lockedDays,
  editingBooking,
  defaultPay,
  drafts,
  listFilter: controlledListFilter,
  sortBy: controlledSortBy,
  onListFilterChange,
  onSortChange,
  onDraftChange,
  onSave,
  onEdit,
  onCancelEdit,
  onRequestDelete,
  onToggleLockDay,
  onNotifyError,
}) => {
  const hasUnsavedDraft = Boolean(drafts.bAmt || drafts.bNote);
  const [date, setDate] = useState(
    editingBooking
      ? editingBooking.date
      : drafts.bDate && drafts.bDate <= today && hasUnsavedDraft
      ? drafts.bDate
      : today,
  );
  const [amount, setAmount] = useState(editingBooking ? String(editingBooking.amount) : drafts.bAmt);
  const [note, setNote] = useState(editingBooking ? editingBooking.note || '' : drafts.bNote);
  const [pay, setPay] = useState<PaymentMethod>(
    editingBooking ? editingBooking.pay : drafts.bPay || defaultPay,
  );
  const [localListFilter, setLocalListFilter] = useState<'all' | 'today'>('all');
  const [localSortBy, setLocalSortBy] = useState<BookingSort>('newest');
  const [payFilter, setPayFilter] = useState<'all' | PaymentMethod>('all');
  const [listQuery, setListQuery] = useState('');
  const listFilter = controlledListFilter ?? localListFilter;
  const sortBy = controlledSortBy ?? localSortBy;
  const setListFilter = (next: 'all' | 'today') => {
    setLocalListFilter(next);
    onListFilterChange?.(next);
  };
  const setSortBy = (next: BookingSort) => {
    setLocalSortBy(next);
    onSortChange?.(next);
  };
  const amtInputRef = useRef<HTMLInputElement>(null);
  const formSectionRef = useRef<HTMLElement>(null);
  const prevEditingIdRef = useRef<string | null>(editingBooking?.id ?? null);

  // Sync only when entering/exiting edit mode or switching which record is edited
  useEffect(() => {
    const currentEditId = editingBooking?.id ?? null;
    if (currentEditId !== prevEditingIdRef.current) {
      prevEditingIdRef.current = currentEditId;
      if (editingBooking) {
        setDate(editingBooking.date);
        setAmount(String(editingBooking.amount));
        setNote(editingBooking.note || '');
        setPay(editingBooking.pay);
        window.requestAnimationFrame(() => {
          formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      } else {
        const keepDraftDate = Boolean(drafts.bAmt || drafts.bNote) && drafts.bDate && drafts.bDate <= today;
        setDate(keepDraftDate ? drafts.bDate : today);
        setAmount(drafts.bAmt);
        setNote(drafts.bNote);
        setPay(drafts.bPay || defaultPay);
      }
    }
  }, [editingBooking, today, defaultPay, drafts.bDate, drafts.bAmt, drafts.bNote, drafts.bPay]);

  // If midnight rolls over and user isn't editing or holding unsaved draft fields, advance date to today
  const prevTodayRef = useRef(today);
  useEffect(() => {
    if (today !== prevTodayRef.current) {
      prevTodayRef.current = today;
      if (!editingBooking && !drafts.bAmt && !drafts.bNote) {
        setDate(today);
        if (drafts.bDate) {
          onDraftChange({ bDate: '' });
        }
      }
    }
  }, [today, editingBooking, drafts.bAmt, drafts.bNote, drafts.bDate, onDraftChange]);

  const handleDateChange = (nextDate: string) => {
    const resolved = nextDate > today ? today : nextDate;
    if (nextDate > today) {
      onNotifyError('Future dates are not allowed');
    }
    setDate(resolved);
    if (!editingBooking) onDraftChange({ bDate: resolved });
  };

  const handlePayChange = (method: PaymentMethod) => {
    setPay(method);
    if (!editingBooking) onDraftChange({ bPay: method });
  };

  const handleAddQuick = (delta: number) => {
    const nextVal = String((parseFloat(amount) || 0) + delta);
    setAmount(nextVal);
    if (!editingBooking) onDraftChange({ bAmt: nextVal });
    amtInputRef.current?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = parseFloat(amount);
    if (!numericAmt || numericAmt <= 0) {
      onNotifyError('Enter a valid amount');
      return;
    }
    const ok = onSave({
      date: date || today,
      amount: numericAmt,
      note: note.trim(),
      pay,
    });
    if (ok) {
      setAmount('');
      setNote('');
      setDate(today);
      amtInputRef.current?.focus();
    }
  };

  const handleDuplicate = (item: BookingRecord) => {
    if (editingBooking) {
      onCancelEdit();
    }
    const amtStr = String(item.amount);
    const noteStr = item.note || '';
    setDate(today);
    setAmount(amtStr);
    setNote(noteStr);
    setPay(item.pay);
    onDraftChange({
      bDate: today,
      bAmt: amtStr,
      bNote: noteStr,
      bPay: item.pay,
    });
    window.requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      amtInputRef.current?.focus();
    });
  };

  const noteSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (let i = bookings.length - 1; i >= 0 && list.length < 25; i--) {
      const n = (bookings[i].note || '').trim();
      if (!n) continue;
      const key = n.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(n);
      }
    }
    return list;
  }, [bookings]);

  const sortedBookings = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    const filtered = bookings.filter((b) => {
      if (listFilter === 'today' && b.date !== today) return false;
      if (payFilter !== 'all' && b.pay !== payFilter) return false;
      if (!q) return true;
      return (
        (b.note || '').toLowerCase().includes(q) ||
        String(b.amount).includes(q) ||
        b.date.includes(q)
      );
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'highest') return b.amount - a.amount || b.date.localeCompare(a.date);
      if (sortBy === 'lowest') return a.amount - b.amount || b.date.localeCompare(a.date);
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    });
  }, [bookings, listFilter, listQuery, payFilter, sortBy, today]);

  const filteredSummary = useMemo(() => {
    let total = 0;
    let cash = 0;
    let online = 0;
    for (const item of sortedBookings) {
      total += item.amount;
      if (item.pay === 'CASH') cash += item.amount;
      else if (item.pay === 'ONLINE') online += item.amount;
    }
    return { total, cash, online };
  }, [sortedBookings]);

  const isDateLocked = lockedDays.includes(date);
  const hasActiveFilters = listFilter === 'today' || payFilter !== 'all' || listQuery.trim().length > 0;

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      {/* Form */}
      <section
        ref={formSectionRef}
        className="no-print flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[610px]"
      >
        <div className="flex min-h-[72px] shrink-0 items-center justify-between border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              {editingBooking ? 'Edit Booking' : 'Add Booking'}
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {formatNiceDate(date)}
            </p>
          </div>
          {onToggleLockDay ? (
            <button
              type="button"
              onClick={() => onToggleLockDay(date)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isDateLocked
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isDateLocked ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Unlock Day
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Lock Day
                </>
              )}
            </button>
          ) : (
            isDateLocked && (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <Lock className="h-3.5 w-3.5" />
                Day Locked
              </span>
            )
          )}
        </div>

        <form id="booking-form" onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          <div className="space-y-4">
            <div>
              <label htmlFor="booking-date" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Date
              </label>
              <DatePickerDropdown
                id="booking-date"
                value={date}
                maxDate={today}
                lockedDays={lockedDays}
                onChange={handleDateChange}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="booking-amount" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Amount (Rs)
                </label>
                {amount && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmount('');
                      if (!editingBooking) onDraftChange({ bAmt: '' });
                      amtInputRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                )}
              </div>
              <input
                ref={amtInputRef}
                id="booking-amount"
                type="number"
                inputMode="decimal"
                min="1"
                step="any"
                placeholder="0"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (!editingBooking) onDraftChange({ bAmt: e.target.value });
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 font-mono text-base font-bold tabular-nums text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:focus:bg-slate-900"
              />
              <div className="mt-2 grid grid-cols-3 gap-2">
                {[100, 500, 1000].map((val) => (
                  <motion.button
                    key={val}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleAddQuick(val)}
                    className="rounded-lg border border-slate-200 bg-slate-50/90 py-2 font-mono text-xs font-semibold text-slate-700 transition-colors duration-150 hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/60 dark:hover:text-sky-300"
                  >
                    +{val}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="booking-note" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Customer Name / Note
                </label>
                {note && (
                  <button
                    type="button"
                    onClick={() => {
                      setNote('');
                      if (!editingBooking) onDraftChange({ bNote: '' });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>
              <input
                id="booking-note"
                type="text"
                list="booking-customer-suggestions"
                placeholder="Customer name or note..."
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (!editingBooking) onDraftChange({ bNote: e.target.value });
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:focus:bg-slate-900"
              />
              <datalist id="booking-customer-suggestions">
                {noteSuggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Payment Method
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-950/90">
                {(['CASH', 'ONLINE'] as const).map((method) => {
                  const active = pay === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => handlePayChange(method)}
                      className={`relative rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bookingPayPill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-md bg-sky-600 shadow-[0_0_14px_-3px_rgba(14,165,233,0.5)]"
                        />
                      )}
                      <span className="relative z-10">{method === 'CASH' ? 'Cash' : 'Online'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            {isDateLocked && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-300/80 bg-amber-50/90 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>{formatNiceDate(date)} is locked. Unlock the day above to save changes.</span>
              </div>
            )}
            <motion.button
              type="submit"
              disabled={isDateLocked}
              whileHover={isDateLocked ? undefined : { y: -1 }}
              whileTap={isDateLocked ? undefined : { scale: 0.98 }}
              transition={{ duration: 0.14 }}
              className="w-full rounded-lg bg-sky-600 px-4 py-3 text-sm font-semibold text-white shadow-[0_0_20px_-4px_rgba(14,165,233,0.45)] transition-colors duration-150 hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
            >
              {isDateLocked
                ? 'Day Locked — Unlock to Save'
                : editingBooking
                ? 'Update Booking'
                : 'Save Booking'}
            </motion.button>
            {editingBooking && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={onCancelEdit}
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Cancel Edit
              </motion.button>
            )}
          </div>
        </form>
      </section>

      {/* List */}
      <section className="print-expand flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[610px]">
        <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              Bookings List
            </h2>
            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {sortedBookings.length} records · {formatCurrency(filteredSummary.total)}
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <div className="w-[130px]">
              <SelectDropdown
                compact
                align="right"
                ariaLabel="Sort bookings"
                value={sortBy}
                onChange={setSortBy}
                icon={<ArrowUpDown className="h-3 w-3" />}
                options={[
                  { value: 'newest', label: 'Newest' },
                  { value: 'highest', label: 'Highest Rs' },
                  { value: 'lowest', label: 'Lowest Rs' },
                ]}
              />
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100/90 p-1 dark:bg-slate-800/90">
              {([
                { id: 'all', label: 'All' },
                { id: 'today', label: 'Today' },
              ] as const).map((tab) => {
                const active = listFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setListFilter(tab.id)}
                    className={`relative rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="bookingFilterPill"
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

        <div className="no-print flex shrink-0 items-center gap-2 border-b border-slate-200/80 px-4 py-2.5 sm:px-6 dark:border-slate-800/80">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder="Quick filter bookings by customer or amount..."
              className="w-full rounded-lg border border-slate-200/90 bg-slate-50/80 py-1.5 pl-8 pr-8 text-xs text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-100 dark:focus:bg-slate-900"
            />
            {listQuery && (
              <button
                type="button"
                onClick={() => setListQuery('')}
                aria-label="Clear booking filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="w-[104px] shrink-0">
            <SelectDropdown
              compact
              align="right"
              ariaLabel="Filter bookings by payment method"
              value={payFilter}
              onChange={setPayFilter}
              icon={<Filter className="h-3 w-3" />}
              options={[
                { value: 'all', label: 'All Pay' },
                { value: 'CASH', label: 'Cash' },
                { value: 'ONLINE', label: 'Online' },
              ]}
            />
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-3 divide-x divide-slate-200/80 border-b border-slate-200/80 bg-slate-50/70 px-4 py-2.5 sm:px-6 dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="min-w-0 pr-3">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Cash</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {formatCurrency(filteredSummary.cash)}
            </p>
          </div>
          <div className="min-w-0 px-3">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Online</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(filteredSummary.online)}
            </p>
          </div>
          <div className="min-w-0 pl-3">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Amount</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {formatCurrency(filteredSummary.total)}
            </p>
          </div>
        </div>

        {sortedBookings.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {bookings.length === 0 ? 'No bookings yet' : 'No matching bookings'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {bookings.length === 0
                ? 'Use the booking form to record a new transaction.'
                : 'Clear active search or payment filters to view all bookings.'}
            </p>
            {bookings.length > 0 && hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setListFilter('all');
                  setPayFilter('all');
                  setListQuery('');
                }}
                className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="print-expand flex-1 divide-y divide-slate-200/80 overflow-y-auto dark:divide-slate-800/80">
            <AnimatePresence initial={false}>
              {sortedBookings.map((item) => {
                const isRowLocked = lockedDays.includes(item.date);
                const isEditingRow = editingBooking?.id === item.id;
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    onDoubleClick={() => {
                      if (!isRowLocked) onEdit(item);
                    }}
                    className={`flex min-w-0 items-center justify-between gap-3 px-4 py-4 transition-colors duration-150 sm:px-6 ${
                      isEditingRow
                        ? 'bg-sky-50/80 ring-1 ring-inset ring-sky-400/60 dark:bg-sky-950/35 dark:ring-sky-500/50'
                        : isRowLocked
                        ? 'bg-slate-50/40 dark:bg-slate-900/40'
                        : 'cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatCurrency(item.amount)}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span
                          className={`font-mono text-xs font-semibold ${
                            item.pay === 'CASH'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {item.pay}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {item.date}
                        </span>
                        {isEditingRow && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                              Editing
                            </span>
                          </>
                        )}
                        {isRowLocked && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              <Lock className="h-3 w-3" />
                              Locked
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-400">
                        {item.note || 'No note'}
                      </p>
                    </div>

                    <div className="no-print flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(item)}
                        aria-label="Duplicate booking for today"
                        title="Duplicate entry for today"
                        className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-sky-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
                      >
                        <CopyPlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isRowLocked}
                        onClick={() => onEdit(item)}
                        aria-label="Edit booking"
                        title={isRowLocked ? 'Unlock day to edit' : 'Edit booking'}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isRowLocked}
                        onClick={() => onRequestDelete(item)}
                        aria-label="Delete booking"
                        title={isRowLocked ? 'Unlock day to delete' : 'Delete booking'}
                        className="rounded-lg border border-slate-200 p-2 text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:text-rose-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>
    </div>
  );
};
