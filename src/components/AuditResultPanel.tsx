import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileCheck2,
  FileDown,
  ClipboardCheck,
  Store,
  Calendar,
  Banknote,
  MessageSquarePlus,
  Clock,
  ShieldCheck,
  ReceiptText,
} from 'lucide-react';
import type {
  AuditHistoryItem,
  AuditStatus,
  CheckStatus,
  UserRole,
} from '../types/audit';
import {
  formatRupiah,
  formatTerbilang,
  formatTimestamp,
  getAuditStatusLabel,
  getDocumentTypeLabel,
} from '../utils/formatters';
import { exportBpkkVoucherToPdf, exportSingleAuditToPdf } from '../utils/pdfExport';
import { RupiahInput } from './RupiahInput';

interface AuditResultPanelProps {
  currentAudit: AuditHistoryItem | null;
  isAuditing: boolean;
  viewMode: UserRole;
  defaultApproverName?: string;
  onResetInput?: () => void;
  onVerifyException: (
    auditId: string,
    note: string,
    correction?: { correctedAmount: number; routeToApproval: boolean },
  ) => void;
  onSupervisorApprove: (auditId: string, approverName: string, note: string) => void;
}

function getStatusVisuals(status: AuditStatus) {
  switch (status) {
    case 'WAJAR':
    case 'DISETUJUI_ATASAN':
      return {
        bannerClasses: 'bg-emerald-50/80 border-emerald-200 text-emerald-950',
        badgeClasses: 'bg-emerald-600 text-white',
        scoreColor: 'text-emerald-700',
        barColor: 'bg-emerald-600',
        Icon: status === 'DISETUJUI_ATASAN' ? ShieldCheck : CheckCircle2,
        iconColor: 'text-emerald-600',
      };
    case 'PERLU_KLARIFIKASI':
      return {
        bannerClasses: 'bg-amber-50/80 border-amber-200 text-amber-950',
        badgeClasses: 'bg-amber-600 text-white',
        scoreColor: 'text-amber-700',
        barColor: 'bg-amber-500',
        Icon: AlertTriangle,
        iconColor: 'text-amber-600',
      };
    case 'PENDING_APPROVAL':
      return {
        bannerClasses: 'bg-amber-50/80 border-amber-200 text-amber-950',
        badgeClasses: 'bg-amber-600 text-white',
        scoreColor: 'text-amber-700',
        barColor: 'bg-amber-500',
        Icon: Clock,
        iconColor: 'text-amber-600',
      };
    case 'TIDAK_WAJAR':
      return {
        bannerClasses: 'bg-red-50/80 border-red-200 text-red-950',
        badgeClasses: 'bg-red-600 text-white',
        scoreColor: 'text-red-700',
        barColor: 'bg-red-600',
        Icon: XCircle,
        iconColor: 'text-red-600',
      };
    case 'WAJAR_DENGAN_CATATAN':
      return {
        bannerClasses: 'bg-indigo-50/80 border-indigo-200 text-indigo-950',
        badgeClasses: 'bg-indigo-600 text-white',
        scoreColor: 'text-indigo-700',
        barColor: 'bg-indigo-600',
        Icon: FileCheck2,
        iconColor: 'text-indigo-600',
      };
  }
}

function getCheckBadge(status: CheckStatus) {
  switch (status) {
    case 'OK':
      return {
        label: 'OK',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        Icon: CheckCircle2,
      };
    case 'WARNING':
      return {
        label: 'WARNING',
        classes: 'bg-amber-50 text-amber-700 border-amber-200',
        Icon: AlertTriangle,
      };
    case 'ERROR':
      return {
        label: 'ERROR',
        classes: 'bg-red-50 text-red-700 border-red-200',
        Icon: XCircle,
      };
  }
}

export const AuditResultPanel: React.FC<AuditResultPanelProps> = ({
  currentAudit,
  isAuditing,
  viewMode,
  defaultApproverName = '',
  onResetInput,
  onVerifyException,
  onSupervisorApprove,
}) => {
  const [clarificationNote, setClarificationNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [enableAmountCorrection, setEnableAmountCorrection] = useState(false);
  const [correctedAmount, setCorrectedAmount] = useState<number>(0);

  const [approverName, setApproverName] = useState(defaultApproverName);
  const [approvalNote, setApprovalNote] = useState('');
  const [approvalError, setApprovalError] = useState<string | null>(null);

  useEffect(() => {
    setClarificationNote('');
    setNoteError(null);
    setEnableAmountCorrection(false);
    setCorrectedAmount(currentAudit?.result.totalAmount ?? 0);
    setApproverName(defaultApproverName);
    setApprovalNote('');
    setApprovalError(null);
  }, [currentAudit?.id, currentAudit?.result.totalAmount, defaultApproverName]);

  if (isAuditing) {
    return (
      <section
        aria-label="Memuat Hasil Audit"
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="border border-slate-200 rounded-lg p-5 bg-slate-50 animate-pulse space-y-3">
          <div className="flex items-center justify-between">
            <div className="h-6 w-40 bg-slate-200 rounded" />
            <div className="h-8 w-24 bg-slate-200 rounded" />
          </div>
          <div className="h-4 w-full bg-slate-200 rounded" />
          <div className="h-4 w-3/4 bg-slate-200 rounded" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-pulse">
          <div className="h-20 bg-slate-100 rounded-lg border border-slate-200" />
          <div className="h-20 bg-slate-100 rounded-lg border border-slate-200" />
          <div className="h-20 bg-slate-100 rounded-lg border border-slate-200" />
        </div>

        <div className="space-y-3 animate-pulse">
          <div className="h-14 bg-slate-100 rounded-lg border border-slate-200" />
          <div className="h-14 bg-slate-100 rounded-lg border border-slate-200" />
          <div className="h-14 bg-slate-100 rounded-lg border border-slate-200" />
        </div>
      </section>
    );
  }

  if (!currentAudit) {
    return (
      <section
        aria-label="Hasil Pemeriksaan Audit"
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-8 flex flex-col items-center justify-center text-center min-h-[340px] sm:min-h-[460px]"
      >
        <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4">
          <ClipboardCheck className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">
          Siap Memeriksa Bukti Transaksi
        </h2>
        <p className="mt-2 text-sm text-slate-500 max-w-md leading-relaxed">
          Unggah struk/nota atau pilih mode <span className="font-medium text-slate-700">Warung Kecil (BPKK)</span> di panel kiri untuk mendapatkan skor audit dan rincian pemeriksaan.
        </p>
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-lg text-left">
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-800">Struk Resmi</p>
            <p className="mt-1 text-xs text-slate-500">
              Cek hitung ulang total, identitas toko, & item terlarang.
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-800">Nota Manual</p>
            <p className="mt-1 text-xs text-slate-500">
              Tanpa penalti NPWP; cek paraf, tujuan spesifik & harga pasar.
            </p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
            <p className="text-xs font-semibold text-slate-800">BPKK Warung</p>
            <p className="mt-1 text-xs text-slate-500">
              Pengganti struk digital, batas 5% bulanan, & otorisasi atasan.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const { result } = currentAudit;
  const isAtasanView = viewMode === 'atasan';
  const effectiveStatus: AuditStatus =
    !isAtasanView && result.status === 'DISETUJUI_ATASAN'
      ? 'WAJAR'
      : result.status;
  const visuals = getStatusVisuals(effectiveStatus);
  const StatusIcon = visuals.Icon;
  const needsClarification =
    result.status === 'PERLU_KLARIFIKASI' || result.status === 'TIDAK_WAJAR';
  const canSupervisorApprove =
    isAtasanView &&
    (result.status === 'PENDING_APPROVAL' ||
      result.status === 'PERLU_KLARIFIKASI' ||
      result.status === 'WAJAR_DENGAN_CATATAN');

  const handleSubmitClarification = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = clarificationNote.trim();
    if (trimmed.length < 5) {
      setNoteError('Tuliskan alasan bisnis / penjelasan koreksi minimal 5 karakter.');
      return;
    }

    if (enableAmountCorrection) {
      if (!Number.isFinite(correctedAmount) || correctedAmount <= 0) {
        setNoteError('Nominal terkoreksi harus lebih besar dari Rp0.');
        return;
      }
      if (correctedAmount === result.totalAmount) {
        setNoteError('Nominal terkoreksi sama dengan nominal awal. Ubah angka nominal atau matikan centang koreksi.');
        return;
      }
      setNoteError(null);
      onVerifyException(currentAudit.id, trimmed, {
        correctedAmount: Math.round(correctedAmount),
        routeToApproval: result.documentType === 'TANPA_NOTA_WARUNG',
      });
    } else {
      setNoteError(null);
      onVerifyException(currentAudit.id, trimmed);
    }

    setClarificationNote('');
    setEnableAmountCorrection(false);
  };

  const handleSubmitSupervisorApproval = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedApprover = approverName.trim();
    if (trimmedApprover.length < 2) {
      setApprovalError('Masukkan nama atasan / pihak kedua yang menyetujui pengeluaran.');
      return;
    }
    setApprovalError(null);
    onSupervisorApprove(currentAudit.id, trimmedApprover, approvalNote.trim());
    setApproverName('');
    setApprovalNote('');
  };

  return (
    <section
      aria-label="Hasil Pemeriksaan Audit"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
    >
      {/* Header strip */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 min-w-0">
          <span className="font-semibold text-slate-800 text-sm">Laporan Hasil Audit</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatTimestamp(currentAudit.auditedAt)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {getDocumentTypeLabel(result.documentType)}
          </span>
          {onResetInput && !isAtasanView && (
            <button
              type="button"
              onClick={onResetInput}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Input Bukti Baru
            </button>
          )}
          <button
            type="button"
            onClick={() => exportSingleAuditToPdf(currentAudit)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            Unduh PDF
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-6">
        {/* Big Status Banner */}
        <div className={`rounded-lg border p-5 ${visuals.bannerClasses}`}>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusIcon className={`w-5 h-5 shrink-0 ${visuals.iconColor}`} />
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold tracking-wide ${visuals.badgeClasses}`}
                >
                  {!isAtasanView && effectiveStatus === 'PENDING_APPROVAL'
                    ? 'TERKIRIM KE ATASAN'
                    : getAuditStatusLabel(effectiveStatus)}
                </span>
                <span className="text-xs font-medium opacity-75">
                  Jenis: {getDocumentTypeLabel(result.documentType)}
                </span>
              </div>
              <p className="text-sm leading-relaxed font-medium">
                {result.summary}
              </p>
            </div>

            <div className="sm:text-right shrink-0">
              <p className="text-xs font-medium opacity-75">Skor Audit</p>
              <p className={`text-3xl font-bold font-mono tabular-nums ${visuals.scoreColor}`}>
                {result.score}
                <span className="text-base font-medium opacity-60">/100</span>
              </p>
            </div>
          </div>

          <div className="mt-4 h-2 w-full rounded-full bg-white/80 overflow-hidden border border-black/5">
            <div
              className={`h-full rounded-full transition-all duration-300 ${visuals.barColor}`}
              style={{ width: `${Math.max(0, Math.min(100, result.score))}%` }}
            />
          </div>
        </div>

        {/* BPKK Digital Voucher Card (when created via BPKK mode) */}
        {result.bpkkVoucher && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ReceiptText className="w-4 h-4 text-indigo-600 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Bukti Pengeluaran Kas Kecil (BPKK Digital)
                  </h3>
                  <p className="text-xs font-mono text-slate-500">
                    No. {result.bpkkVoucher.voucherNumber} · Pemohon: {result.bpkkVoucher.requesterName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => exportBpkkVoucherToPdf(currentAudit)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <FileDown className="w-3.5 h-3.5 shrink-0" />
                Unduh BPKK (PDF)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 text-xs">
              <div>
                <span className="text-slate-500">Keperluan:</span>
                <p className="font-medium text-slate-800 mt-0.5">
                  {result.bpkkVoucher.description}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Terbilang:</span>
                <p className="font-medium text-slate-800 mt-0.5 italic">
                  {formatTerbilang(result.bpkkVoucher.claimedAmount)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Ringkasan Ekstraksi Data */}
        <div>
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Ringkasan Ekstraksi Transaksi
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/60">
            <div className="p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Nama Merchant / Lokasi</span>
              </div>
              <p className="text-sm font-semibold text-slate-900 break-words">
                {result.merchantName}
              </p>
            </div>

            <div className="p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Tanggal Transaksi</span>
              </div>
              <p className="text-sm font-semibold text-slate-900 tabular-nums">
                {result.transactionDate}
              </p>
            </div>

            <div className="p-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Banknote className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Total Nominal</span>
              </div>
              <p className="text-base font-bold font-mono tabular-nums text-indigo-700">
                {formatRupiah(result.totalAmount)}
              </p>
              {result.amountCorrection && (
                <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-400">
                  Awal: <span className="line-through">{formatRupiah(result.amountCorrection.originalAmount)}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Rincian Pemeriksaan Per Aspek */}
        <div>
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
            Rincian Pemeriksaan Per Aspek
          </h3>
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
            {result.checks.map((check, idx) => {
              const badge = getCheckBadge(check.status);
              const BadgeIcon = badge.Icon;
              return (
                <div
                  key={`${check.aspect}-${idx}`}
                  className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 break-words">{check.aspect}</p>
                    <p className="text-sm text-slate-600 leading-relaxed break-words">{check.detail}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-mono font-semibold whitespace-nowrap shrink-0 self-start ${badge.classes}`}
                  >
                    <BadgeIcon className="w-3.5 h-3.5 shrink-0" />
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Otorisasi Atasan (Khusus Web Atasan) */}
        {canSupervisorApprove && (
          <form
            onSubmit={handleSubmitSupervisorApproval}
            className="rounded-lg border border-amber-200 bg-amber-50/60 p-5 space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Otorisasi Atasan (Wajib Pihak Kedua)
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Transaksi tanpa nota resmi otomatis berstatus Pending Approval hingga disetujui oleh atasan atau manajer keuangan.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="approver-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Atasan / Penyetuju
                </label>
                <input
                  id="approver-name"
                  type="text"
                  value={approverName}
                  onChange={(e) => {
                    setApproverName(e.target.value);
                    if (approvalError) setApprovalError(null);
                  }}
                  placeholder="Contoh: Ibu Rina (Manajer Keuangan)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="approval-note"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Catatan Otorisasi <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  id="approval-note"
                  type="text"
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Contoh: Disetujui untuk operasional harian"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            {approvalError && (
              <p className="text-xs text-red-600 font-medium">{approvalError}</p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white text-center hover:bg-emerald-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Setujui Pengeluaran (Approve)</span>
              </button>
            </div>
          </form>
        )}

        {/* Human-in-the-Loop Klarifikasi Manual & Koreksi Nominal */}
        {needsClarification && (
          <form
            onSubmit={handleSubmitClarification}
            className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-5 space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <MessageSquarePlus className="w-5 h-5 text-indigo-600 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Klarifikasi Manual & Koreksi Nominal (Human-in-the-Loop)
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Jika transaksi sah secara operasional atau terjadi kesalahan input/baca nominal, catat penjelasannya dengan jejak audit tanpa menghapus data awal.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableAmountCorrection}
                onChange={(e) => {
                  setEnableAmountCorrection(e.target.checked);
                  if (e.target.checked) {
                    setCorrectedAmount(result.totalAmount);
                  }
                  if (noteError) setNoteError(null);
                }}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Terjadi kesalahan input/baca nominal (ajukan koreksi nominal)</span>
            </label>

            {enableAmountCorrection && (
              <div className="rounded-lg border border-indigo-200 bg-white p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <span className="block text-xs font-medium text-slate-500 mb-1">
                      Nominal Awal Tercatat
                    </span>
                    <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-sm font-mono tabular-nums text-slate-600">
                      {formatRupiah(result.totalAmount)}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="corrected-amount"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Nominal Seharusnya (Rp)
                    </label>
                    <RupiahInput
                      id="corrected-amount"
                      value={correctedAmount}
                      onChange={(val) => {
                        setCorrectedAmount(val);
                        if (noteError) setNoteError(null);
                      }}
                      placeholder="20.000"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="font-mono tabular-nums text-slate-600">
                    Selisih koreksi:{' '}
                    <strong className="text-slate-900">
                      {correctedAmount - result.totalAmount >= 0 ? '+' : ''}
                      {formatRupiah(correctedAmount - result.totalAmount)}
                    </strong>
                  </span>
                  <span
                    className={`font-medium ${
                      correctedAmount > currentAudit.policy.generalCap ||
                      (result.documentType === 'TANPA_NOTA_WARUNG' &&
                        correctedAmount > currentAudit.policy.noReceiptCap)
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {correctedAmount > currentAudit.policy.generalCap
                      ? `Masih di atas plafon umum (${formatRupiah(currentAudit.policy.generalCap)})`
                      : result.documentType === 'TANPA_NOTA_WARUNG' &&
                          correctedAmount > currentAudit.policy.noReceiptCap
                        ? `Masih di atas batas tanpa nota (${formatRupiah(currentAudit.policy.noReceiptCap)})`
                        : 'Nominal baru mematuhi batas plafon transaksi'}
                  </span>
                </div>
              </div>
            )}

            <textarea
              rows={2}
              value={clarificationNote}
              onChange={(e) => {
                setClarificationNote(e.target.value);
                if (noteError) setNoteError(null);
              }}
              placeholder={
                enableAmountCorrection
                  ? 'Tuliskan alasan koreksi nominal (misal: Kelebihan ketik satu angka nol saat input BPKK; angka di struk fisik Rp20.000)...'
                  : 'Tuliskan alasan bisnis lapangan (misal: Lembur proyek akhir tahun atas persetujuan manajer)...'
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none"
            />

            {noteError && <p className="text-xs text-red-600 font-medium">{noteError}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white text-center hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <FileCheck2 className="w-4 h-4 shrink-0" />
                <span>
                  {enableAmountCorrection && result.documentType === 'TANPA_NOTA_WARUNG'
                    ? 'Simpan Koreksi & Ajukan Approval Atasan'
                    : enableAmountCorrection
                      ? 'Simpan Koreksi & Tandai Wajar dengan Catatan'
                      : 'Tandai Wajar dengan Catatan (Verified Exception)'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Jejak Koreksi Nominal Display */}
        {result.amountCorrection && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900">
                Jejak Koreksi Nominal (Audit Trail)
              </span>
              <span className="text-slate-500 tabular-nums">
                Dikoreksi {formatTimestamp(result.amountCorrection.correctedAt)}
              </span>
            </div>
            <p className="text-xs font-mono tabular-nums text-slate-700">
              Nominal Awal: <span className="line-through text-slate-400">{formatRupiah(result.amountCorrection.originalAmount)}</span>
              {' → '}
              <strong className="text-indigo-700">{formatRupiah(result.amountCorrection.correctedAmount)}</strong>
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">
              {result.amountCorrection.reason}
            </p>
          </div>
        )}

        {/* Verified Exception Note Display */}
        {result.status === 'WAJAR_DENGAN_CATATAN' && result.manualClarification && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-indigo-900">
                Catatan Verifikasi Manual (Verified Exception)
              </span>
              <span className="text-indigo-700 tabular-nums">
                Diverifikasi {formatTimestamp(result.manualClarification.verifiedAt)}
              </span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">
              {result.manualClarification.note}
            </p>
          </div>
        )}

        {/* Supervisor Approval Display (Hanya tampil di Web Atasan) */}
        {isAtasanView && result.status === 'DISETUJUI_ATASAN' && result.supervisorApproval && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-900">
                Disetujui Atasan: {result.supervisorApproval.approverName}
              </span>
              <span className="text-emerald-700 tabular-nums">
                {formatTimestamp(result.supervisorApproval.approvedAt)}
              </span>
            </div>
            {result.supervisorApproval.note && (
              <p className="text-sm text-slate-800 leading-relaxed">
                {result.supervisorApproval.note}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
