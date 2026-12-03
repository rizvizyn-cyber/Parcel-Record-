import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BookingRecord, ParcelRecord } from '../types';
import { saveBlobSafe, SaveBlobResult } from './fileSave';
import { formatCurrency } from './format';

interface PdfExportOptions {
  title: string;
  subtitle: string;
  filename: string;
  bookings: BookingRecord[];
  parcels: ParcelRecord[];
  isAutoTriggered?: boolean;
}

export function exportLedgerPdf({
  title,
  subtitle,
  filename,
  bookings,
  parcels,
  isAutoTriggered = false,
}: PdfExportOptions): Promise<SaveBlobResult> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const totalBooking = bookings.reduce((s, b) => s + b.amount, 0);
  const codParcels = parcels.filter((p) => p.type === 'COD');
  const nonCodCount = parcels.length - codParcels.length;
  const totalCod = codParcels.reduce((s, p) => s + p.amount, 0);
  const totalCash = [...bookings, ...codParcels]
    .filter((x) => x.pay === 'CASH')
    .reduce((s, x) => s + x.amount, 0);
  const totalOnline = [...bookings, ...codParcels]
    .filter((x) => x.pay === 'ONLINE')
    .reduce((s, x) => s + x.amount, 0);
  const totalIncome = totalBooking + totalCod;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 84, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Parcel Pro', 40, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(148, 163, 184);
  doc.text(title, 40, 56);

  doc.setFontSize(10);
  doc.text(subtitle, pageWidth - 40, 46, { align: 'right' });

  // Summary Metrics Table
  autoTable(doc, {
    startY: 102,
    head: [['Total Income', 'Bookings', 'COD Parcels', 'Cash', 'Online']],
    body: [
      [
        formatCurrency(totalIncome),
        `${formatCurrency(totalBooking)} (${bookings.length})`,
        nonCodCount > 0
          ? `${formatCurrency(totalCod)} (${codParcels.length} COD · ${nonCodCount} Non-COD)`
          : `${formatCurrency(totalCod)} (${codParcels.length})`,
        formatCurrency(totalCash),
        formatCurrency(totalOnline),
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 8,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [71, 85, 105],
      fontStyle: 'bold',
    },
    margin: { left: 40, right: 40 },
  });

  const lastSummaryY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 170;

  let nextY = lastSummaryY + 22;

  // Bookings Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Bookings (${bookings.length})`, 40, nextY);

  if (bookings.length > 0) {
    const sortedBookings = [...bookings].sort((a, b) => b.date.localeCompare(a.date));
    autoTable(doc, {
      startY: nextY + 8,
      head: [['Date', 'Customer / Note', 'Payment', 'Amount']],
      body: sortedBookings.map((b) => [
        b.date,
        b.note || 'No note',
        b.pay,
        formatCurrency(b.amount),
      ]),
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 9,
        cellPadding: 6,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [2, 132, 199],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        3: { halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: 40, right: 40 },
    });
    nextY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
        nextY + 40) + 24;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No bookings recorded for this period.', 40, nextY + 18);
    nextY += 38;
  }

  // Parcels Section
  if (nextY > doc.internal.pageSize.getHeight() - 100) {
    doc.addPage();
    nextY = 48;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Parcels (${parcels.length})`, 40, nextY);

  if (parcels.length > 0) {
    const sortedParcels = [...parcels].sort((a, b) => b.date.localeCompare(a.date));
    autoTable(doc, {
      startY: nextY + 8,
      head: [['Date', 'Receiver', 'CNIC', 'Tracking', 'Type', 'Payment', 'Amount']],
      body: sortedParcels.map((p) => [
        p.date,
        p.name || 'No Name',
        p.cnic || '-',
        p.tracking || '-',
        p.type === 'COD' ? 'COD' : 'Non-COD',
        p.type === 'COD' ? p.pay : 'PREPAID',
        p.type === 'COD' ? formatCurrency(p.amount) : '-',
      ]),
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 5,
        textColor: [15, 23, 42],
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        6: { halign: 'right', fontStyle: 'bold' },
      },
      margin: { left: 40, right: 40 },
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No parcels recorded for this period.', 40, nextY + 18);
  }

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Parcel Pro Ledger Statement', 40, pageHeight - 24);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 40, pageHeight - 24, { align: 'right' });
  }

  const pdfBlob = doc.output('blob');
  return saveBlobSafe({
    blob: pdfBlob,
    filename,
    mimeType: 'application/pdf',
    title,
    isAutoTriggered,
  });
}
