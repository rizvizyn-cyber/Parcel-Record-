import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, Copy, CopyPlus, IdCard, Lock, Pencil, RotateCcw, Search, Trash2, Unlock, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DraftState, ParcelRecord, ParcelType, PaymentMethod, WorkspacePrefs } from '../types';
import { formatCnicInput, formatCurrency, formatNiceDate, getCnicDigits } from '../utils/format';
import { DatePickerDropdown } from './DatePickerDropdown';
import { SelectDropdown } from './SelectDropdown';

type ParcelSortMode = WorkspacePrefs['parcelsSort'];

interface ParcelsViewProps {
  parcels: ParcelRecord[];
  today: string;
  lockedDays: string[];
  editingParcel: ParcelRecord | null;
  defaultPay: PaymentMethod;
  drafts: DraftState;
  listFilter?: WorkspacePrefs['parcelsListFilter'];
  sortMode?: ParcelSortMode;
  onListFilterChange?: (filter: WorkspacePrefs['parcelsListFilter']) => void;
  onSortModeChange?: (mode: ParcelSortMode) => void;
  onDraftChange: (patch: Partial<DraftState>) => void;
  onSave: (payload: {
    date: string;
    name: string;
    tracking: string;
    cnic: string;
    type: ParcelType;
    amount: number;
    pay: PaymentMethod;
  }) => boolean;
  onEdit: (parcel: ParcelRecord) => void;
  onCancelEdit: () => void;
  onRequestDelete: (parcel: ParcelRecord) => void;
  onCopyTracking: (tracking: string, label?: string) => void;
  onToggleLockDay?: (date: string) => void;
  onNotifyError: (msg: string) => void;
}

export const ParcelsView: React.FC<ParcelsViewProps> = ({
  parcels,
  today,
  lockedDays,
  editingParcel,
  defaultPay,
  drafts,
  listFilter: controlledListFilter,
  sortMode: controlledSortMode,
  onListFilterChange,
  onSortModeChange,
  onDraftChange,
  onSave,
  onEdit,
  onCancelEdit,
  onRequestDelete,
  onCopyTracking,
  onToggleLockDay,
  onNotifyError,
}) => {
  const hasUnsavedDraft = Boolean(drafts.pName || drafts.pTrack || drafts.pCnic || drafts.pAmt);
  const [date, setDate] = useState(
    editingParcel
      ? editingParcel.date
      : drafts.pDate && drafts.pDate <= today && hasUnsavedDraft
      ? drafts.pDate
      : today,
  );
  const [name, setName] = useState(editingParcel ? editingParcel.name || '' : drafts.pName);
  const [tracking, setTracking] = useState(editingParcel ? editingParcel.tracking || '' : drafts.pTrack);
  const [cnic, setCnic] = useState(editingParcel ? editingParcel.cnic || '' : drafts.pCnic);
  const [parcelType, setParcelType] = useState<ParcelType>(
    editingParcel ? editingParcel.type : drafts.pType || 'COD',
  );
  const [amount, setAmount] = useState(
    editingParcel ? (editingParcel.amount ? String(editingParcel.amount) : '') : drafts.pAmt,
  );
  const [pay, setPay] = useState<PaymentMethod>(
    editingParcel ? editingParcel.pay : drafts.pPay || defaultPay,
  );
  const [localListFilter, setLocalListFilter] = useState<'all' | 'today'>('all');
  const [localSortMode, setLocalSortMode] = useState<ParcelSortMode>('newest');
  const [listQuery, setListQuery] = useState('');
  const listFilter = controlledListFilter ?? localListFilter;
  const sortMode = controlledSortMode ?? localSortMode;
  const setListFilter = (next: 'all' | 'today') => {
    setLocalListFilter(next);
    onListFilterChange?.(next);
  };
  const setSortMode = (next: ParcelSortMode) => {
    setLocalSortMode(next);
    onSortModeChange?.(next);
  };
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const trackingInputRef = useRef<HTMLInputElement>(null);
  const formSectionRef = useRef<HTMLElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const prevEditingIdRef = useRef<string | null>(editingParcel?.id ?? null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Sync only when entering/exiting edit mode or switching which parcel is edited
  useEffect(() => {
    const currentEditId = editingParcel?.id ?? null;
    if (currentEditId !== prevEditingIdRef.current) {
      prevEditingIdRef.current = currentEditId;
      if (editingParcel) {
        setDate(editingParcel.date);
        setName(editingParcel.name || '');
        setTracking(editingParcel.tracking || '');
        setCnic(editingParcel.cnic || '');
        setParcelType(editingParcel.type);
        setAmount(editingParcel.amount ? String(editingParcel.amount) : '');
        setPay(editingParcel.pay);
        window.requestAnimationFrame(() => {
          formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      } else {
        const keepDraftDate =
          Boolean(drafts.pName || drafts.pTrack || drafts.pCnic || drafts.pAmt) &&
          drafts.pDate &&
          drafts.pDate <= today;
        setDate(keepDraftDate ? drafts.pDate : today);
        setName(drafts.pName);
        setTracking(drafts.pTrack);
        setCnic(drafts.pCnic);
        setParcelType(drafts.pType || 'COD');
        setAmount(drafts.pAmt);
        setPay(drafts.pPay || defaultPay);
      }
    }
  }, [
    editingParcel,
    today,
    defaultPay,
    drafts.pDate,
    drafts.pName,
    drafts.pTrack,
    drafts.pCnic,
    drafts.pType,
    drafts.pAmt,
    drafts.pPay,
  ]);

  // Advance clean date when midnight rolls over without pinning stale past dates
  const prevTodayRef = useRef(today);
  useEffect(() => {
    if (today !== prevTodayRef.current) {
      prevTodayRef.current = today;
      if (!editingParcel && !drafts.pName && !drafts.pTrack && !drafts.pCnic && !drafts.pAmt) {
        setDate(today);
        if (drafts.pDate) {
          onDraftChange({ pDate: '' });
        }
      }
    }
  }, [today, editingParcel, drafts.pName, drafts.pTrack, drafts.pCnic, drafts.pAmt, drafts.pDate, onDraftChange]);

  const handleDateChange = (nextDate: string) => {
    const resolved = nextDate > today ? today : nextDate;
    if (nextDate > today) {
      onNotifyError('Future dates are not allowed');
    }
    setDate(resolved);
    if (!editingParcel) onDraftChange({ pDate: resolved });
  };

  const handleTypeChange = (nextType: ParcelType) => {
    setParcelType(nextType);
    if (!editingParcel) onDraftChange({ pType: nextType });
  };

  const handlePayChange = (method: PaymentMethod) => {
    setPay(method);
    if (!editingParcel) onDraftChange({ pPay: method });
  };

  const handleAddQuick = (delta: number) => {
    const nextVal = String((parseFloat(amount) || 0) + delta);
    setAmount(nextVal);
    if (!editingParcel) onDraftChange({ pAmt: nextVal });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedTrack = tracking.trim();
    const cnicDigits = getCnicDigits(cnic);
    if (!trimmedName && !trimmedTrack) {
      onNotifyError('Enter receiver name or tracking number');
      return;
    }

    if (cnicDigits.length > 0 && cnicDigits.length !== 13) {
      onNotifyError('Enter a valid 13-digit CNIC (XXXXX-XXXXXXX-X)');
      return;
    }

    let codAmt = 0;
    if (parcelType === 'COD') {
      codAmt = parseFloat(amount);
      if (!codAmt || codAmt <= 0) {
        onNotifyError('Enter valid COD amount');
        return;
      }
    }

    const ok = onSave({
      date: date || today,
      name: trimmedName,
      tracking: trimmedTrack,
      cnic: cnicDigits.length === 13 ? formatCnicInput(cnicDigits) : '',
      type: parcelType,
      amount: codAmt,
      pay,
    });
    if (ok) {
      setName('');
      setTracking('');
      setCnic('');
      setAmount('');
      setDate(today);
      nameInputRef.current?.focus();
    }
  };

  const handleCopy = (copyKey: string, text: string, label?: string) => {
    onCopyTracking(text, label);
    setCopiedId(copyKey);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId((prev) => (prev === copyKey ? null : prev));
    }, 1500);
  };

  const handleDuplicate = (item: ParcelRecord) => {
    if (editingParcel) {
      onCancelEdit();
    }
    const amtStr = item.type === 'COD' && item.amount ? String(item.amount) : '';
    const cnicStr = item.cnic || '';
    const nameStr = item.name || '';
    setDate(today);
    setName(nameStr);
    setTracking('');
    setCnic(cnicStr);
    setParcelType(item.type);
    setAmount(amtStr);
    setPay(item.pay);
    onDraftChange({
      pDate: today,
      pName: nameStr,
      pTrack: '',
      pCnic: cnicStr,
      pType: item.type,
      pAmt: amtStr,
      pPay: item.pay,
    });
    window.requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      trackingInputRef.current?.focus();
    });
  };

  const receiverSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (let i = parcels.length - 1; i >= 0 && list.length < 25; i--) {
      const n = (parcels[i].name || '').trim();
      if (!n) continue;
      const key = n.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(n);
      }
    }
    return list;
  }, [parcels]);

  const suggestedCnic = useMemo(() => {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed || cnic.trim().length > 0) return null;
    for (let i = parcels.length - 1; i >= 0; i--) {
      const p = parcels[i];
      if ((p.name || '').trim().toLowerCase() === trimmed && p.cnic) {
        return p.cnic;
      }
    }
    return null;
  }, [parcels, name, cnic]);

  const suggestedNameFromCnic = useMemo(() => {
    const digits = getCnicDigits(cnic);
    if (digits.length !== 13 || name.trim().length > 0) return null;
    for (let i = parcels.length - 1; i >= 0; i--) {
      const p = parcels[i];
      if (p.cnic && getCnicDigits(p.cnic) === digits && p.name.trim()) {
        return p.name.trim();
      }
    }
    return null;
  }, [parcels, cnic, name]);

  const sortedParcels = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    const qDigits = q.replace(/-/g, '');
    const filtered = parcels.filter((p) => {
      if (listFilter === 'today' && p.date !== today) return false;
      if (sortMode === 'cod' && p.type !== 'COD') return false;
      if (sortMode === 'non' && p.type !== 'NON') return false;
      if (!q) return true;
      const cnicNorm = (p.cnic || '').toLowerCase();
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.tracking || '').toLowerCase().includes(q) ||
        cnicNorm.includes(q) ||
        (qDigits.length > 0 && cnicNorm.replace(/-/g, '').includes(qDigits)) ||
        String(p.amount).includes(q)
      );
    });
    return [...filtered].sort((a, b) => {
      if (sortMode === 'highest') return b.amount - a.amount || b.date.localeCompare(a.date);
      return b.date.localeCompare(a.date) || b.id.localeCompare(a.id);
    });
  }, [parcels, listFilter, listQuery, sortMode, today]);

  const parcelSummary = useMemo(() => {
    let codTotal = 0;
    let cashTotal = 0;
    let onlineTotal = 0;
    let nonCodCount = 0;
    for (const p of sortedParcels) {
      if (p.type === 'COD') {
        codTotal += p.amount;
        if (p.pay === 'CASH') cashTotal += p.amount;
        else if (p.pay === 'ONLINE') onlineTotal += p.amount;
      } else {
        nonCodCount += 1;
      }
    }
    return { codTotal, cashTotal, onlineTotal, nonCodCount };
  }, [sortedParcels]);

  const duplicateParcel = useMemo(() => {
    const t = tracking.trim().toLowerCase();
    if (!t) return null;
    return (
      parcels.find(
        (p) =>
          p.id !== editingParcel?.id &&
          (p.tracking || '').trim().toLowerCase() === t,
      ) || null
    );
  }, [parcels, tracking, editingParcel]);

  const isDateLocked = lockedDays.includes(date);
  const hasActiveFilters = listFilter === 'today' || sortMode === 'cod' || sortMode === 'non' || listQuery.trim().length > 0;

  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      {/* Form */}
      <section
        ref={formSectionRef}
        className="no-print flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[680px]"
      >
        <div className="flex min-h-[72px] shrink-0 items-center justify-between border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              {editingParcel ? 'Edit Parcel' : 'Add Parcel'}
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

        <form id="parcel-form" onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          <div className="space-y-4">
            <div>
              <label htmlFor="parcel-date" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Date
              </label>
              <DatePickerDropdown
                id="parcel-date"
                value={date}
                maxDate={today}
                lockedDays={lockedDays}
                onChange={handleDateChange}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="parcel-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Receiver Name
                  </label>
                  {suggestedNameFromCnic && (
                    <button
                      type="button"
                      onClick={() => {
                        setName(suggestedNameFromCnic);
                        if (!editingParcel) onDraftChange({ pName: suggestedNameFromCnic });
                      }}
                      className="inline-flex items-center gap-1 truncate text-[11px] font-semibold text-sky-600 transition-colors hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
                    >
                      Fill {suggestedNameFromCnic}
                    </button>
                  )}
                  {name && (
                    <button
                      type="button"
                      onClick={() => {
                        setName('');
                        if (!editingParcel) onDraftChange({ pName: '' });
                        nameInputRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  ref={nameInputRef}
                  id="parcel-name"
                  type="text"
                  list="parcel-receiver-suggestions"
                  placeholder="Receiver name..."
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editingParcel) onDraftChange({ pName: e.target.value });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:focus:bg-slate-900"
                />
                <datalist id="parcel-receiver-suggestions">
                  {receiverSuggestions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="parcel-tracking" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Tracking Number
                  </label>
                  {tracking && (
                    <button
                      type="button"
                      onClick={() => {
                        setTracking('');
                        if (!editingParcel) onDraftChange({ pTrack: '' });
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  ref={trackingInputRef}
                  id="parcel-tracking"
                  type="text"
                  placeholder="TRK-000000"
                  value={tracking}
                  onChange={(e) => {
                    setTracking(e.target.value);
                    if (!editingParcel) onDraftChange({ pTrack: e.target.value });
                  }}
                  className={`w-full rounded-lg border bg-slate-50/90 px-3.5 py-2.5 font-mono text-base sm:text-sm text-slate-900 outline-none transition-colors focus:bg-white dark:bg-slate-950/90 dark:text-slate-100 dark:focus:bg-slate-900 ${
                    duplicateParcel
                      ? 'border-amber-400 focus:border-amber-500 dark:border-amber-600'
                      : 'border-slate-200 focus:border-sky-500 dark:border-slate-700'
                  }`}
                />
                {duplicateParcel && (
                  <p className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Already logged on {formatNiceDate(duplicateParcel.date)}
                    {duplicateParcel.name ? ` (${duplicateParcel.name})` : ''}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="parcel-cnic" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Receiver CNIC <span className="font-normal text-slate-400 dark:text-slate-500">(Optional)</span>
                </label>
                {suggestedCnic && (
                  <button
                    type="button"
                    onClick={() => {
                      setCnic(suggestedCnic);
                      if (!editingParcel) onDraftChange({ pCnic: suggestedCnic });
                    }}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-sky-600 transition-colors hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    Fill {suggestedCnic}
                  </button>
                )}
                {cnic && (
                  <button
                    type="button"
                    onClick={() => {
                      setCnic('');
                      if (!editingParcel) onDraftChange({ pCnic: '' });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>
              <div className="relative">
                <IdCard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="parcel-cnic"
                  type="text"
                  inputMode="numeric"
                  maxLength={15}
                  placeholder="XXXXX-XXXXXXX-X"
                  value={cnic}
                  onChange={(e) => {
                    const formatted = formatCnicInput(e.target.value);
                    setCnic(formatted);
                    if (!editingParcel) onDraftChange({ pCnic: formatted });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/90 py-2.5 pl-10 pr-3.5 font-mono text-base sm:text-sm text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                Parcel Type
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-slate-950/90">
                {(['COD', 'NON'] as const).map((t) => {
                  const active = parcelType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleTypeChange(t)}
                      className={`relative rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="parcelTypePill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-md bg-slate-900 shadow-xs dark:bg-sky-600 dark:shadow-[0_0_14px_-3px_rgba(14,165,233,0.5)]"
                        />
                      )}
                      <span className="relative z-10">{t === 'COD' ? 'COD' : 'Non-COD'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {parcelType === 'COD' && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label htmlFor="parcel-amount" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                          COD Amount (Rs)
                        </label>
                        {amount && (
                          <button
                            type="button"
                            onClick={() => {
                              setAmount('');
                              if (!editingParcel) onDraftChange({ pAmt: '' });
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reset
                          </button>
                        )}
                      </div>
                      <input
                        id="parcel-amount"
                        type="number"
                        inputMode="decimal"
                        min="1"
                        step="any"
                        placeholder="0"
                        value={amount}
                        onChange={(e) => {
                          setAmount(e.target.value);
                          if (!editingParcel) onDraftChange({ pAmt: e.target.value });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 font-mono text-base font-bold tabular-nums text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950/90 dark:text-slate-100 dark:focus:bg-slate-900"
                      />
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
                                  layoutId="parcelPayPill"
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

                  <div className="grid grid-cols-3 gap-2">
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
                </motion.div>
              )}
            </AnimatePresence>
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
                : editingParcel
                ? 'Update Parcel'
                : 'Save Parcel'}
            </motion.button>
            {editingParcel && (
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
      <section className="print-expand flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800/90 dark:bg-slate-900/75 lg:h-[680px]">
        <div className="flex min-h-[72px] shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 px-4 py-4 sm:px-6 dark:border-slate-800/80">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 dark:text-slate-100">
              Parcels List
            </h2>
            <p className="truncate font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {sortedParcels.length} records · COD {formatCurrency(parcelSummary.codTotal)}
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <div className="w-[138px]">
              <SelectDropdown
                compact
                align="right"
                ariaLabel="Filter and sort parcels"
                value={sortMode}
                onChange={setSortMode}
                icon={<ArrowUpDown className="h-3 w-3" />}
                options={[
                  { value: 'newest', label: 'Newest' },
                  { value: 'cod', label: 'COD Only' },
                  { value: 'non', label: 'Non-COD' },
                  { value: 'highest', label: 'Highest COD' },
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
                        layoutId="parcelFilterPill"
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

        <div className="no-print shrink-0 border-b border-slate-200/80 px-4 py-2.5 sm:px-6 dark:border-slate-800/80">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder="Quick filter parcels by name, tracking, or CNIC..."
              className="w-full rounded-lg border border-slate-200/90 bg-slate-50/80 py-1.5 pl-8 pr-8 text-xs text-slate-900 outline-none transition-colors focus:border-sky-500 focus:bg-white dark:border-slate-700/80 dark:bg-slate-950/70 dark:text-slate-100 dark:focus:bg-slate-900"
            />
            {listQuery && (
              <button
                type="button"
                onClick={() => setListQuery('')}
                aria-label="Clear parcel filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 divide-x divide-y divide-slate-200/80 border-b border-slate-200/80 bg-slate-50/70 sm:grid-cols-4 sm:divide-y-0 dark:divide-slate-800/80 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="min-w-0 px-4 py-2.5 sm:px-5">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">COD Total</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-violet-600 dark:text-violet-400">
              {formatCurrency(parcelSummary.codTotal)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-2.5 sm:px-4">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Cash</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {formatCurrency(parcelSummary.cashTotal)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-2.5 sm:px-4">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Online</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(parcelSummary.onlineTotal)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-2.5 sm:px-5">
            <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Non-COD</p>
            <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
              {parcelSummary.nonCodCount} prepaid
            </p>
          </div>
        </div>

        {sortedParcels.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {parcels.length === 0 ? 'No parcels yet' : 'No matching parcels'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {parcels.length === 0
                ? 'Add a COD or Non-COD parcel to track shipments.'
                : 'Clear active search or type filters to view all parcels.'}
            </p>
            {parcels.length > 0 && hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setListFilter('all');
                  setSortMode('newest');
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
              {sortedParcels.map((item) => {
                const isRowLocked = lockedDays.includes(item.date);
                const isEditingRow = editingParcel?.id === item.id;
                const trackCopyKey = `${item.id}-track`;
                const cnicCopyKey = `${item.id}-cnic`;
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
                        <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {item.name || 'No Name'}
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
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                        {item.tracking ? (
                          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono">
                            <span className="truncate max-w-[140px] sm:max-w-none">{item.tracking}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopy(trackCopyKey, item.tracking, 'Tracking number');
                              }}
                              className="no-print inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[11px] font-sans font-medium text-slate-600 transition-colors hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:text-slate-300 dark:hover:text-sky-400"
                            >
                              {copiedId === trackCopyKey ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </span>
                        ) : (
                          <span>No tracking</span>
                        )}
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {item.type === 'COD' ? `COD ${formatCurrency(item.amount)}` : 'Non-COD'}
                        </span>
                        {item.type === 'COD' && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span
                              className={`font-mono font-semibold ${
                                item.pay === 'CASH'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {item.pay}
                            </span>
                          </>
                        )}
                        {item.cnic && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              <span>CNIC {item.cnic}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopy(cnicCopyKey, item.cnic || '', 'CNIC');
                                }}
                                aria-label="Copy CNIC"
                                className="no-print inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-sans font-medium text-slate-600 transition-colors hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:text-slate-300 dark:hover:text-sky-400"
                              >
                                {copiedId === cnicCopyKey ? (
                                  <>
                                    <Check className="h-2.5 w-2.5 text-emerald-500" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-2.5 w-2.5" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="no-print flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(item)}
                        aria-label="Duplicate parcel for today"
                        title="Duplicate receiver details for today"
                        className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-sky-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-400"
                      >
                        <CopyPlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isRowLocked}
                        onClick={() => onEdit(item)}
                        aria-label="Edit parcel"
                        title={isRowLocked ? 'Unlock day to edit' : 'Edit parcel'}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isRowLocked}
                        onClick={() => onRequestDelete(item)}
                        aria-label="Delete parcel"
                        title={isRowLocked ? 'Unlock day to delete' : 'Delete parcel'}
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
