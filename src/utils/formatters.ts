import type { AuditHistoryItem, AuditStatus, DocumentType } from '../types/audit';

export function formatRupiah(value: number): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safeVal);
}

export function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

const SATUAN = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilangCore(n: number): string {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${terbilangCore(n - 10)} Belas`;
  if (n < 100) {
    const puluh = Math.floor(n / 10);
    const sisa = n % 10;
    return `${SATUAN[puluh]} Puluh${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (n < 200) {
    const sisa = n - 100;
    return `Seratus${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (n < 1000) {
    const ratus = Math.floor(n / 100);
    const sisa = n % 100;
    return `${SATUAN[ratus]} Ratus${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (n < 2000) {
    const sisa = n - 1000;
    return `Seribu${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (n < 1_000_000) {
    const ribu = Math.floor(n / 1000);
    const sisa = n % 1000;
    return `${terbilangCore(ribu)} Ribu${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (n < 1_000_000_000) {
    const juta = Math.floor(n / 1_000_000);
    const sisa = n % 1_000_000;
    return `${terbilangCore(juta)} Juta${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  const miliar = Math.floor(n / 1_000_000_000);
  const sisa = n % 1_000_000_000;
  return `${terbilangCore(miliar)} Miliar${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
}

export function formatTerbilang(amount: number): string {
  const num = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  if (num === 0) return 'Nol Rupiah';
  return `${terbilangCore(num).replace(/\s+/g, ' ').trim()} Rupiah`;
}

export function getDocumentTypeLabel(docType: DocumentType): string {
  switch (docType) {
    case 'STRUK_RESMI':
      return 'Struk Resmi';
    case 'NOTA_MANUAL':
      return 'Nota Manual';
    case 'TANPA_NOTA_WARUNG':
      return 'Tanpa Nota / Warung';
  }
}

export function getAuditStatusLabel(status: AuditStatus): string {
  switch (status) {
    case 'WAJAR':
      return 'WAJAR';
    case 'PERLU_KLARIFIKASI':
      return 'PERLU KLARIFIKASI';
    case 'TIDAK_WAJAR':
      return 'TIDAK WAJAR';
    case 'PENDING_APPROVAL':
      return 'PENDING APPROVAL';
    case 'WAJAR_DENGAN_CATATAN':
      return 'WAJAR DENGAN CATATAN';
    case 'DISETUJUI_ATASAN':
      return 'DISETUJUI ATASAN';
  }
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw ?? '');
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safeStr.replace(/"/g, '""')}"`;
}

export function exportAuditHistoryToCsv(items: AuditHistoryItem[]): void {
  const headers = [
    'ID Audit',
    'Waktu Audit',
    'Jenis Dokumen',
    'No. BPKK Digital',
    'Status Akhir',
    'Skor Audit',
    'Merchant / Lokasi',
    'Tanggal Transaksi',
    'Nominal Akhir (Rp)',
    'Nominal Awal Sebelum Koreksi (Rp)',
    'Alasan Koreksi Nominal',
    'Konteks Lapangan',
    'Plafon Umum (Rp)',
    'Batas Tanpa Nota (Rp)',
    'Ringkasan Temuan AI',
    'Catatan Klarifikasi Manual',
    'Otorisasi Atasan',
  ];

  const rows = items.map((item) => [
    item.id,
    formatTimestamp(item.auditedAt),
    getDocumentTypeLabel(item.result.documentType),
    item.result.bpkkVoucher?.voucherNumber || '-',
    getAuditStatusLabel(item.result.status),
    item.result.score,
    item.result.merchantName,
    item.result.transactionDate,
    item.result.totalAmount,
    item.result.amountCorrection ? item.result.amountCorrection.originalAmount : '-',
    item.result.amountCorrection ? item.result.amountCorrection.reason : '-',
    item.fieldContext || '-',
    item.policy.generalCap,
    item.policy.noReceiptCap,
    item.result.summary,
    item.result.manualClarification?.note || '-',
    item.result.supervisorApproval
      ? `${item.result.supervisorApproval.approverName} (${formatTimestamp(item.result.supervisorApproval.approvedAt)})`
      : '-',
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `ceknota-petty-cash-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
