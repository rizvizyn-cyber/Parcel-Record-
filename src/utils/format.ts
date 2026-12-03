export function formatCurrency(amount: number): string {
  return `Rs ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export function getTodayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const base = isValidIsoDate(dateStr) ? new Date(`${dateStr}T00:00:00`) : new Date();
  base.setDate(base.getDate() + deltaDays);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const day = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatNiceDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function calculateTrend(
  current: number,
  previous: number,
  periodLabel = 'last wk',
): {
  label: string;
  direction: 'up' | 'down' | 'neutral';
} {
  if (previous === 0 && current === 0) {
    return { label: `0% vs ${periodLabel}`, direction: 'neutral' };
  }
  if (previous === 0) {
    return { label: `New vs ${periodLabel}`, direction: 'up' };
  }
  const pct = ((current - previous) / previous) * 100;
  if (pct > 0) {
    return { label: `+${Math.round(pct)}% vs ${periodLabel}`, direction: 'up' };
  }
  if (pct < 0) {
    return { label: `-${Math.abs(Math.round(pct))}% vs ${periodLabel}`, direction: 'down' };
  }
  return { label: `0% vs ${periodLabel}`, direction: 'neutral' };
}

export function getCnicDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 13);
}

export function formatCnicInput(value: string): string {
  const digits = getCnicDigits(value);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

