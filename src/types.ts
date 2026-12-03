export type PaymentMethod = 'CASH' | 'ONLINE';
export type ParcelType = 'COD' | 'NON';
export type TabId = 'dashboard' | 'bookings' | 'parcels' | 'search' | 'reports' | 'settings';

export interface BookingRecord {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note: string;
  pay: PaymentMethod;
}

export interface ParcelRecord {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  tracking: string;
  cnic?: string;
  type: ParcelType;
  amount: number;
  pay: PaymentMethod;
}

export interface ParcelProDB {
  bookings: BookingRecord[];
  parcels: ParcelRecord[];
  lockedDays: string[];
  exportedPdfDays?: string[];
}

export interface AutomationSettings {
  autoPdfOnLock: boolean;
  autoLockPastDays: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
  undoAction?: () => void;
  actionLabel?: string;
}

export interface DraftState {
  bDate: string;
  bAmt: string;
  bNote: string;
  bPay: PaymentMethod | '';
  pDate: string;
  pName: string;
  pTrack: string;
  pCnic: string;
  pType: ParcelType;
  pAmt: string;
  pPay: PaymentMethod | '';
}

export interface WorkspacePrefs {
  dashboardTxFilter: 'all' | 'bookings' | 'parcels' | 'cash' | 'online';
  bookingsListFilter: 'all' | 'today';
  bookingsSort: 'newest' | 'highest' | 'lowest';
  parcelsListFilter: 'all' | 'today';
  parcelsSort: 'newest' | 'cod' | 'non' | 'highest';
  searchFilter: 'all' | 'bookings' | 'parcels' | 'cash' | 'online' | 'cod';
  historyStatus: 'all' | 'unlocked' | 'locked';
  targetBasis?: 'bookings' | 'total';
}

