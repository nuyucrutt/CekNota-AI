import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AuditHistoryItem, AuditStatus } from '../types/audit';
import {
  formatRupiah,
  formatTerbilang,
  formatTimestamp,
  getAuditStatusLabel,
  getDocumentTypeLabel,
} from './formatters';

function getStatusRgb(status: AuditStatus): [number, number, number] {
  switch (status) {
    case 'WAJAR':
    case 'DISETUJUI_ATASAN':
      return [22, 163, 74];
    case 'PERLU_KLARIFIKASI':
    case 'PENDING_APPROVAL':
      return [217, 119, 6];
    case 'TIDAK_WAJAR':
      return [220, 38, 38];
    case 'WAJAR_DENGAN_CATATAN':
      return [79, 70, 229];
  }
}

export function exportAuditHistoryToPdf(items: AuditHistoryItem[]): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  // Indigo Header Band
  doc.setFillColor(67, 56, 202);
  doc.rect(0, 0, pageWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('CekNota AI — Audit & Validasi Kas Kecil UMKM', margin, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const generatedAt = formatTimestamp(new Date().toISOString());
  doc.text(`Dicetak pada: ${generatedAt}`, margin, 18);

  // Summary strip
  const totalNominal = items.reduce((acc, it) => acc + it.result.totalAmount, 0);
  const countWajar = items.filter(
    (it) =>
      it.result.status === 'WAJAR' ||
      it.result.status === 'WAJAR_DENGAN_CATATAN' ||
      it.result.status === 'DISETUJUI_ATASAN',
  ).length;
  const countFlagged = items.length - countWajar;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, 29, pageWidth - margin * 2, 14, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Total Transaksi: ${items.length}`, margin + 5, 37.5);
  doc.text(`Total Nominal: ${formatRupiah(totalNominal)}`, margin + 62, 37.5);
  doc.setTextColor(22, 163, 74);
  doc.text(`Wajar / Disetujui: ${countWajar}`, margin + 145, 37.5);
  doc.setTextColor(217, 119, 6);
  doc.text(`Perlu Tindak Lanjut: ${countFlagged}`, margin + 210, 37.5);

  const tableRows = items.map((item, idx) => {
    const extraNotes: string[] = [item.result.summary];
    if (item.result.bpkkVoucher) {
      extraNotes.push(`[BPKK: ${item.result.bpkkVoucher.voucherNumber}]`);
    }
    if (item.result.amountCorrection) {
      extraNotes.push(
        `[Koreksi Nominal: ${formatRupiah(item.result.amountCorrection.originalAmount)} -> ${formatRupiah(item.result.amountCorrection.correctedAmount)} | ${item.result.amountCorrection.reason}]`,
      );
    }
    if (item.result.manualClarification?.note) {
      extraNotes.push(`[Verified Exception: ${item.result.manualClarification.note}]`);
    }
    if (item.result.supervisorApproval) {
      extraNotes.push(
        `[Disetujui Atasan: ${item.result.supervisorApproval.approverName}]`,
      );
    }

    return [
      String(idx + 1),
      formatTimestamp(item.auditedAt),
      item.result.merchantName,
      getDocumentTypeLabel(item.result.documentType),
      item.result.transactionDate,
      formatRupiah(item.result.totalAmount),
      `${item.result.score}/100`,
      getAuditStatusLabel(item.result.status),
      extraNotes.join('\n'),
    ];
  });

  autoTable(doc, {
    startY: 48,
    margin: { left: margin, right: margin, bottom: 16 },
    head: [
      [
        'No',
        'Waktu Audit',
        'Merchant / Lokasi',
        'Jenis Bukti',
        'Tgl Transaksi',
        'Nominal',
        'Skor',
        'Status',
        'Ringkasan & Catatan',
      ],
    ],
    body: tableRows,
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 28 },
      2: { cellWidth: 35 },
      3: { cellWidth: 26 },
      4: { cellWidth: 23 },
      5: { cellWidth: 27, halign: 'right' },
      6: { cellWidth: 15, halign: 'right' },
      7: { cellWidth: 32 },
      8: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const item = items[data.row.index];
        if (item) {
          data.cell.styles.textColor = getStatusRgb(item.result.status);
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages();
      const currentPage = doc.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        'CekNota AI — Audit & Validasi Kas Kecil UMKM',
        margin,
        pageHeight - 7,
      );
      doc.text(
        `Halaman ${currentPage} dari ${pageCount}`,
        pageWidth - margin,
        pageHeight - 7,
        { align: 'right' },
      );
    },
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`ceknota-petty-cash-${dateStamp}.pdf`);
}

export function exportSingleAuditToPdf(item: AuditHistoryItem): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const { result } = item;

  doc.setFillColor(67, 56, 202);
  doc.rect(0, 0, pageWidth, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('CekNota AI — Laporan Audit Transaksi', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `ID: ${item.id}  |  Waktu Audit: ${formatTimestamp(item.auditedAt)}`,
    margin,
    19,
  );

  const statusRgb = getStatusRgb(result.status);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(statusRgb[0], statusRgb[1], statusRgb[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, 32, contentWidth, 28, 2, 2, 'FD');

  doc.setTextColor(statusRgb[0], statusRgb[1], statusRgb[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(getAuditStatusLabel(result.status), margin + 5, 40);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.text(`Skor: ${result.score}/100`, pageWidth - margin - 5, 40, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  const summaryLines = doc.splitTextToSize(result.summary, contentWidth - 10);
  doc.text(summaryLines.slice(0, 3), margin + 5, 47);

  const metaBody: [string, string][] = [
    ['Jenis Dokumen', getDocumentTypeLabel(result.documentType)],
    ['Nama Merchant / Lokasi', result.merchantName],
    ['Tanggal Transaksi', result.transactionDate],
    [
      'Total Nominal',
      result.amountCorrection
        ? `${formatRupiah(result.totalAmount)} (Dikoreksi dari ${formatRupiah(result.amountCorrection.originalAmount)})`
        : formatRupiah(result.totalAmount),
    ],
    ['Konteks Lapangan', item.fieldContext || '-'],
    [
      'Kebijakan Plafon',
      `Umum: ${formatRupiah(item.policy.generalCap)} | Tanpa Nota: ${formatRupiah(item.policy.noReceiptCap)} | Maks Bulanan: ${item.policy.monthlyNoReceiptMaxPercent}%`,
    ],
  ];

  if (result.amountCorrection) {
    metaBody.push([
      'Jejak Koreksi Nominal',
      `${result.amountCorrection.reason} (${formatTimestamp(result.amountCorrection.correctedAt)})`,
    ]);
  }

  if (result.bpkkVoucher) {
    metaBody.push(['No. BPKK Digital', result.bpkkVoucher.voucherNumber]);
  }

  autoTable(doc, {
    startY: 66,
    margin: { left: margin, right: margin },
    head: [['Informasi Transaksi & Kebijakan', 'Nilai']],
    body: metaBody,
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 58, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
  });

  const afterMetaY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 130;

  autoTable(doc, {
    startY: afterMetaY + 8,
    margin: { left: margin, right: margin, bottom: 20 },
    head: [['Aspek Pemeriksaan', 'Status', 'Detail Temuan']],
    body: result.checks.map((c) => [c.aspect, c.status, c.detail]),
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: [67, 56, 202],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold' },
      1: { cellWidth: 24, halign: 'center' },
      2: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 1) {
        const val = String(data.cell.raw);
        if (val === 'OK') data.cell.styles.textColor = [22, 163, 74];
        else if (val === 'WARNING') data.cell.styles.textColor = [217, 119, 6];
        else if (val === 'ERROR') data.cell.styles.textColor = [220, 38, 38];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  let cursorY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 190) + 8;

  if (result.manualClarification && cursorY < pageHeight - 34) {
    doc.setFillColor(238, 242, 255);
    doc.setDrawColor(165, 180, 252);
    doc.roundedRect(margin, cursorY, contentWidth, 20, 2, 2, 'FD');
    doc.setTextColor(49, 46, 129);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      `Klarifikasi Manual (Verified Exception) — ${formatTimestamp(result.manualClarification.verifiedAt)}`,
      margin + 4,
      cursorY + 6.5,
    );
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    const noteLines = doc.splitTextToSize(
      result.manualClarification.note,
      contentWidth - 8,
    );
    doc.text(noteLines.slice(0, 2), margin + 4, cursorY + 12.5);
    cursorY += 24;
  }

  if (result.supervisorApproval && cursorY < pageHeight - 30) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(134, 239, 172);
    doc.roundedRect(margin, cursorY, contentWidth, 20, 2, 2, 'FD');
    doc.setTextColor(22, 101, 52);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      `Otorisasi Atasan: ${result.supervisorApproval.approverName} — ${formatTimestamp(result.supervisorApproval.approvedAt)}`,
      margin + 4,
      cursorY + 6.5,
    );
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(
      result.supervisorApproval.note || 'Disetujui untuk masuk pembukuan petty cash.',
      margin + 4,
      cursorY + 12.5,
    );
  }

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'CekNota AI — Audit & Validasi Kas Kecil UMKM',
    margin,
    pageHeight - 8,
  );

  const safeSlug = result.merchantName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28);
  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`ceknota-laporan-${safeSlug || 'transaksi'}-${dateStamp}.pdf`);
}

export function exportBpkkVoucherToPdf(item: AuditHistoryItem): void {
  const voucher = item.result.bpkkVoucher;
  if (!voucher) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  // Formal BPKK Header
  doc.setFillColor(30, 41, 59);
  doc.rect(margin, 14, contentWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('BUKTI PENGELUARAN KAS KECIL (BPKK)', margin + 6, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Pengganti Struk Resmi (Transaksi Warung Kecil / Tanpa Nota)  |  No: ${voucher.voucherNumber}`,
    margin + 6,
    31.5,
  );

  // Voucher Metadata Table
  autoTable(doc, {
    startY: 44,
    margin: { left: margin, right: margin },
    body: [
      ['Nomor Voucher BPKK', voucher.voucherNumber],
      ['Tanggal Terbit', formatTimestamp(voucher.createdAt)],
      ['Nama Warung / Lokasi', voucher.warungName],
      ['Nama Pemohon / Staf', voucher.requesterName],
      ['Keperluan / Rincian Barang', voucher.description],
      ['Nominal Pengeluaran', formatRupiah(voucher.claimedAmount)],
      ['Terbilang', formatTerbilang(voucher.claimedAmount)],
      ['Skor Verifikasi Visual AI', `${item.result.score}/100 (${item.result.summary})`],
      ['Status Otorisasi', getAuditStatusLabel(item.result.status)],
    ],
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 3.5,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 55, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
  });

  const afterTableY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 150) + 12;

  // Signature Boxes
  const boxWidth = (contentWidth - 10) / 2;
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, afterTableY, boxWidth, 34);
  doc.rect(margin + boxWidth + 10, afterTableY, boxWidth, 34);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Diajukan Oleh (Pemohon)', margin + 4, afterTableY + 6);
  doc.text('Disetujui Oleh (Atasan / Pihak Kedua)', margin + boxWidth + 14, afterTableY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(voucher.requesterName, margin + 4, afterTableY + 26);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(formatTimestamp(voucher.createdAt), margin + 4, afterTableY + 31);

  if (item.result.supervisorApproval) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(22, 163, 74);
    doc.text(
      `DISETUJUI: ${item.result.supervisorApproval.approverName}`,
      margin + boxWidth + 14,
      afterTableY + 24,
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      formatTimestamp(item.result.supervisorApproval.approvedAt),
      margin + boxWidth + 14,
      afterTableY + 30,
    );
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(217, 119, 6);
    doc.text(
      '[ Menunggu Otorisasi Atasan ]',
      margin + boxWidth + 14,
      afterTableY + 25,
    );
  }

  doc.save(`BPKK-${voucher.voucherNumber}.pdf`);
}
