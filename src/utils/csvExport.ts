import { BookingRecord, ParcelRecord } from '../types';
import { saveBlobSafe } from './fileSave';

interface CsvExportOptions {
  filename: string;
  bookings: BookingRecord[];
  parcels: ParcelRecord[];
}

function escapeCsvCell(value: string | number | undefined): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLedgerCsv({ filename, bookings, parcels }: CsvExportOptions): void {
  const rows: string[][] = [
    ['Record Type', 'Date', 'Name / Note', 'Tracking Number', 'CNIC', 'Parcel Type', 'Payment Method', 'Amount (Rs)'],
  ];

  const sortedBookings = [...bookings].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  let bookingTotal = 0;
  let cashTotal = 0;
  let onlineTotal = 0;

  for (const b of sortedBookings) {
    bookingTotal += b.amount;
    if (b.pay === 'CASH') cashTotal += b.amount;
    else if (b.pay === 'ONLINE') onlineTotal += b.amount;
    rows.push([
      'Booking',
      b.date,
      b.note || 'No note',
      '',
      '',
      '',
      b.pay,
      String(b.amount),
    ]);
  }

  const sortedParcels = [...parcels].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  let codTotal = 0;
  for (const p of sortedParcels) {
    if (p.type === 'COD') {
      codTotal += p.amount;
      if (p.pay === 'CASH') cashTotal += p.amount;
      else if (p.pay === 'ONLINE') onlineTotal += p.amount;
    }
    rows.push([
      'Parcel',
      p.date,
      p.name || 'No Name',
      p.tracking || '',
      p.cnic || '',
      p.type === 'COD' ? 'COD' : 'Non-COD',
      p.type === 'COD' ? p.pay : 'PREPAID',
      p.type === 'COD' ? String(p.amount) : '0',
    ]);
  }

  rows.push([]);
  rows.push([
    'SUMMARY',
    '',
    `Bookings: ${sortedBookings.length} (Rs ${bookingTotal}) | Parcels: ${sortedParcels.length} (COD Rs ${codTotal})`,
    '',
    '',
    `Cash: Rs ${cashTotal}`,
    `Online: Rs ${onlineTotal}`,
    String(bookingTotal + codTotal),
  ]);

  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  saveBlobSafe({
    blob,
    filename,
    mimeType: 'text/csv',
    title: 'Parcel Pro CSV Export',
  });
}
