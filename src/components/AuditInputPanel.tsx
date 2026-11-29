import React, { useRef, useState } from 'react';
import {
  Upload,
  X,
  FileImage,
  FileText,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Receipt,
  Store,
} from 'lucide-react';
import type { AuditInputMode, BpkkDraftInput } from '../types/audit';
import { formatRupiah } from '../utils/formatters';
import { SAMPLE_PRESETS, type SamplePreset } from '../utils/sampleReceipts';
import { RupiahInput } from './RupiahInput';

export interface SelectedImage {
  dataUrl: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

interface AuditInputPanelProps {
  inputMode: AuditInputMode;
  onInputModeChange: (mode: AuditInputMode) => void;
  bpkkDraft: BpkkDraftInput;
  onBpkkDraftChange: (draft: BpkkDraftInput) => void;
  selectedImage: SelectedImage | null;
  onImageChange: (img: SelectedImage | null) => void;
  fieldContext: string;
  onFieldContextChange: (val: string) => void;
  generalCap: number;
  onGeneralCapChange: (val: number) => void;
  noReceiptCap: number;
  onNoReceiptCapChange: (val: number) => void;
  monthlyBudget: number;
  onMonthlyBudgetChange: (val: number) => void;
  monthlyNoReceiptMaxPercent: number;
  onMonthlyNoReceiptMaxPercentChange: (val: number) => void;
  currentMonthNoReceiptTotal: number;
  onSubmitAudit: () => void;
  isAuditing: boolean;
  errorMessage: string | null;
}

const ACCEPTED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

function resolveFileMimeType(file: File): string | null {
  const lowerType = file.type.toLowerCase();
  if (ACCEPTED_TYPES.includes(lowerType) || lowerType.startsWith('image/')) {
    return lowerType || 'image/jpeg';
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  return null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AuditInputPanel: React.FC<AuditInputPanelProps> = ({
  inputMode,
  onInputModeChange,
  bpkkDraft,
  onBpkkDraftChange,
  selectedImage,
  onImageChange,
  fieldContext,
  onFieldContextChange,
  generalCap,
  onGeneralCapChange,
  noReceiptCap,
  onNoReceiptCapChange,
  monthlyBudget,
  onMonthlyBudgetChange,
  monthlyNoReceiptMaxPercent,
  onMonthlyNoReceiptMaxPercentChange,
  currentMonthNoReceiptTotal,
  onSubmitAudit,
  isAuditing,
  errorMessage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localFileError, setLocalFileError] = useState<string | null>(null);

  const handleFile = (file: File) => {
    setLocalFileError(null);
    const resolvedMime = resolveFileMimeType(file);
    if (!resolvedMime) {
      setLocalFileError('Format file harus berupa PDF atau gambar (JPEG/JPG, PNG, WebP).');
      return;
    }
    if (file.size > 7.5 * 1024 * 1024) {
      setLocalFileError('Ukuran file maksimal 7,5 MB agar proses audit tetap cepat.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImageChange({
          dataUrl: reader.result,
          mimeType: resolvedMime,
          fileName: file.name,
          sizeBytes: file.size,
        });
      }
    };
    reader.onerror = () => {
      setLocalFileError('Gagal membaca file. Coba pilih file lain.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleSelectSample = (preset: SamplePreset) => {
    setLocalFileError(null);
    const dataUrl = preset.generateDataUrl();
    if (!dataUrl) return;
    const approxBytes = Math.round((dataUrl.length * 3) / 4);
    onImageChange({
      dataUrl,
      mimeType: 'image/jpeg',
      fileName: preset.fileName,
      sizeBytes: approxBytes,
    });
    onFieldContextChange(preset.defaultContext);
    if (preset.id === 'warung-tanpa-nota') {
      onBpkkDraftChange({
        warungName: 'Warung Bu Siti',
        description: 'Beli 1 galon air minum isi ulang 19L untuk kebutuhan kantor',
        claimedAmount: 20000,
        requesterName: bpkkDraft.requesterName || 'Staf Operasional',
      });
    }
  };

  const monthlyCapAmount = Math.round((monthlyBudget * monthlyNoReceiptMaxPercent) / 100);
  const monthlyRatio = monthlyCapAmount > 0 ? currentMonthNoReceiptTotal / monthlyCapAmount : 0;
  const monthlyPercentOfBudget =
    monthlyBudget > 0 ? ((currentMonthNoReceiptTotal / monthlyBudget) * 100).toFixed(1) : '0.0';

  const isBpkkIncomplete =
    inputMode === 'BPKK_WARUNG' &&
    (!bpkkDraft.warungName.trim() ||
      !bpkkDraft.description.trim() ||
      !bpkkDraft.requesterName.trim() ||
      bpkkDraft.claimedAmount <= 0);

  const displayedError = localFileError || errorMessage;

  return (
    <section
      aria-label="Panel Input Bukti Transaksi"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200">
        <h2 className="text-base font-semibold text-slate-900">
          Unggah Bukti & Kebijakan Audit
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Pilih mode unggah struk/nota atau buat BPKK digital pengganti struk untuk transaksi warung kecil.
        </p>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6 space-y-6">
        {/* Segmented Mode Toggle */}
        <div>
          <span className="block text-xs font-medium text-slate-600 mb-2">
            Jenis Pengajuan Bukti
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => onInputModeChange('UPLOAD')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'UPLOAD'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5 shrink-0" />
              Unggah Struk / Nota
            </button>
            <button
              type="button"
              onClick={() => onInputModeChange('BPKK_WARUNG')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'BPKK_WARUNG'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="w-3.5 h-3.5 shrink-0" />
              Warung Kecil (BPKK)
            </button>
          </div>
        </div>

        {/* BPKK Digital Quick Form */}
        {inputMode === 'BPKK_WARUNG' && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 space-y-3.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Buat Pengganti Struk (BPKK Digital)
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Lengkapi formulir kilat ini dan unggah foto barang/kondisi lapangan di bawah. Otomatis berstatus Pending Approval hingga disetujui atasan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bpkk-warung"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Warung / Lokasi
                </label>
                <input
                  id="bpkk-warung"
                  type="text"
                  value={bpkkDraft.warungName}
                  onChange={(e) =>
                    onBpkkDraftChange({ ...bpkkDraft, warungName: e.target.value })
                  }
                  placeholder="Contoh: Warung Bu Siti"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="bpkk-requester"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Pemohon / Staf
                </label>
                <input
                  id="bpkk-requester"
                  type="text"
                  value={bpkkDraft.requesterName}
                  onChange={(e) =>
                    onBpkkDraftChange({ ...bpkkDraft, requesterName: e.target.value })
                  }
                  placeholder="Contoh: Budi Santoso"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bpkk-amount"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nominal Klaim (Rp)
                </label>
                <RupiahInput
                  id="bpkk-amount"
                  value={bpkkDraft.claimedAmount}
                  onChange={(val) =>
                    onBpkkDraftChange({
                      ...bpkkDraft,
                      claimedAmount: val,
                    })
                  }
                  placeholder="20.000"
                  className="text-xs"
                />
              </div>

              <div>
                <label
                  htmlFor="bpkk-desc"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Keperluan / Rincian Barang
                </label>
                <input
                  id="bpkk-desc"
                  type="text"
                  value={bpkkDraft.description}
                  onChange={(e) =>
                    onBpkkDraftChange({ ...bpkkDraft, description: e.target.value })
                  }
                  placeholder="Misal: 1 galon air minum isi ulang"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>
          </div>
        )}

        {/* Upload Area */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="text-sm font-medium text-slate-800">
              {inputMode === 'BPKK_WARUNG'
                ? 'Foto Barang / Kondisi Lapangan (Pendukung BPKK)'
                : 'Foto / Dokumen Bukti Transaksi'}
            </label>
            {selectedImage && (
              <button
                type="button"
                onClick={() => {
                  onImageChange(null);
                  setLocalFileError(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-red-600 transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                Hapus File
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
          />

          {!selectedImage ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border border-dashed rounded-lg px-5 py-7 text-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
              }`}
            >
              <div className="mx-auto w-10 h-10 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-2.5">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-800">
                Tarik & lepas file di sini, atau{' '}
                <span className="text-indigo-600 underline underline-offset-2">
                  pilih file
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                PDF, JPEG/JPG, PNG, WebP · Maksimal 7,5 MB
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
              {selectedImage.mimeType === 'application/pdf' ||
              selectedImage.dataUrl.startsWith('data:application/pdf') ? (
                <div className="bg-slate-100 h-64 w-full flex items-center justify-center">
                  <object
                    data={selectedImage.dataUrl}
                    type="application/pdf"
                    aria-label={`Preview dokumen PDF ${selectedImage.fileName}`}
                    className="w-full h-full"
                  >
                    <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center bg-slate-50">
                      <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-3">
                        <FileText className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800 break-all">
                        {selectedImage.fileName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Dokumen PDF siap diperiksa oleh CekNota AI
                      </p>
                    </div>
                  </object>
                </div>
              ) : (
                <div className="relative bg-slate-900/5 flex items-center justify-center max-h-64 overflow-hidden">
                  <img
                    src={selectedImage.dataUrl}
                    alt={`Preview bukti transaksi ${selectedImage.fileName}`}
                    referrerPolicy="no-referrer"
                    className="max-h-64 w-full object-contain"
                  />
                </div>
              )}
              <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
                  {selectedImage.mimeType === 'application/pdf' ? (
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  ) : (
                    <FileImage className="w-4 h-4 text-indigo-600 shrink-0" />
                  )}
                  <span className="font-medium text-slate-800 truncate">
                    {selectedImage.fileName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums shrink-0">
                    {formatFileSize(selectedImage.sizeBytes)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
                >
                  Ganti File
                </button>
              </div>
            </div>
          )}

          {/* Quick Test Presets */}
          <div className="mt-3">
            <p className="text-xs text-slate-500 mb-2">
              Atau uji cepat dengan contoh bukti transaksi UMKM:
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_PRESETS.filter((p) =>
                inputMode === 'BPKK_WARUNG' ? p.id === 'warung-tanpa-nota' : true,
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectSample(preset)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Konteks Lapangan */}
        <div className="pt-5 border-t border-slate-200">
          <label
            htmlFor="field-context"
            className="block text-sm font-medium text-slate-800 mb-1.5"
          >
            Konteks Lapangan <span className="text-slate-400 font-normal">(Opsional)</span>
          </label>
          <textarea
            id="field-context"
            rows={2}
            value={fieldContext}
            onChange={(e) => onFieldContextChange(e.target.value)}
            placeholder='Contoh: "Beli galon di warung Rp20.000" atau "Konsumsi lembur tim gudang"'
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none"
          />
        </div>

        {/* Pengaturan Kebijakan */}
        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <h3 className="text-sm font-medium text-slate-800">
              Pengaturan Kebijakan Plafon Petty Cash
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="general-cap"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Plafon Maksimal Umum (Rp)
              </label>
              <RupiahInput
                id="general-cap"
                value={generalCap}
                onChange={onGeneralCapChange}
                placeholder="150.000"
              />
            </div>

            <div>
              <label
                htmlFor="no-receipt-cap"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Batas Maksimal Tanpa Nota (Rp)
              </label>
              <RupiahInput
                id="no-receipt-cap"
                value={noReceiptCap}
                onChange={onNoReceiptCapChange}
                placeholder="100.000"
              />
            </div>

            <div>
              <label
                htmlFor="monthly-budget"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Total Pengeluaran Bulanan (Rp)
              </label>
              <RupiahInput
                id="monthly-budget"
                value={monthlyBudget}
                onChange={onMonthlyBudgetChange}
                placeholder="10.000.000"
              />
            </div>

            <div>
              <label
                htmlFor="monthly-percent"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Batas Akumulasi Tanpa Nota (%)
              </label>
              <div className="relative">
                <input
                  id="monthly-percent"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  value={monthlyNoReceiptMaxPercent}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    onMonthlyNoReceiptMaxPercentChange(
                      Number.isFinite(parsed) && parsed >= 0
                        ? Math.min(100, parsed)
                        : 5,
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-8 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  %
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Accumulation Progress */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700">
                Akumulasi Tanpa Nota Bulan Ini
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatRupiah(currentMonthNoReceiptTotal)} / {formatRupiah(monthlyCapAmount)}{' '}
                <span className="text-slate-500 font-normal">
                  ({monthlyPercentOfBudget}% dr maks {monthlyNoReceiptMaxPercent}%)
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  monthlyRatio > 1
                    ? 'bg-red-600'
                    : monthlyRatio >= 0.8
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.min(100, Math.round(monthlyRatio * 100))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Error Display */}
        {displayedError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{displayedError}</span>
          </div>
        )}

        {/* Submit CTA */}
        <button
          type="button"
          disabled={!selectedImage || isBpkkIncomplete || isAuditing}
          onClick={onSubmitAudit}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 sm:px-5 py-3 text-sm font-semibold text-white text-center hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          {isAuditing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Memeriksa Bukti Transaksi...</span>
            </>
          ) : inputMode === 'BPKK_WARUNG' ? (
            'Terbitkan BPKK & Periksa Kewajaran'
          ) : (
            'Periksa Kewajaran Sekarang'
          )}
        </button>
      </div>
    </section>
  );
};
