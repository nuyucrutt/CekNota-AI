import React, { useMemo, useState } from 'react';
import { Download, FileText, Search, Trash2, Eye, History } from 'lucide-react';
import type { AuditHistoryItem, AuditStatus, UserRole } from '../types/audit';
import {
  exportAuditHistoryToCsv,
  formatRupiah,
  formatTimestamp,
  getAuditStatusLabel,
  getDocumentTypeLabel,
} from '../utils/formatters';
import { exportAuditHistoryToPdf } from '../utils/pdfExport';

interface AuditHistorySectionProps {
  history: AuditHistoryItem[];
  activeAuditId: string | null;
  viewMode?: UserRole;
  onSelectAudit: (item: AuditHistoryItem) => void;
  onDeleteAudit?: (id: string) => void;
}

type StatusFilter = 'ALL' | AuditStatus;

function getStatusTextClass(status: AuditStatus): string {
  switch (status) {
    case 'WAJAR':
    case 'DISETUJUI_ATASAN':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'PERLU_KLARIFIKASI':
    case 'PENDING_APPROVAL':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'TIDAK_WAJAR':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'WAJAR_DENGAN_CATATAN':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
}

export const AuditHistorySection: React.FC<AuditHistorySectionProps> = ({
  history,
  activeAuditId,
  viewMode = 'atasan',
  onSelectAudit,
  onDeleteAudit,
}) => {
  const isAtasanView = viewMode === 'atasan';
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (filter !== 'ALL' && item.result.status !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        item.result.merchantName.toLowerCase().includes(q) ||
        item.fieldContext.toLowerCase().includes(q) ||
        item.result.summary.toLowerCase().includes(q) ||
        (item.result.bpkkVoucher?.voucherNumber.toLowerCase().includes(q) ?? false) ||
        (isAtasanView && (item.result.supervisorApproval?.approverName.toLowerCase().includes(q) ?? false)) ||
        (item.result.manualClarification?.note.toLowerCase().includes(q) ?? false)
      );
    });
  }, [history, filter, searchQuery, isAtasanView]);

  const filterOptions: { key: StatusFilter; label: string }[] = isAtasanView
    ? [
        { key: 'ALL', label: 'Semua' },
        { key: 'WAJAR', label: 'Wajar' },
        { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
        { key: 'DISETUJUI_ATASAN', label: 'Disetujui Atasan' },
        { key: 'PERLU_KLARIFIKASI', label: 'Perlu Klarifikasi' },
        { key: 'TIDAK_WAJAR', label: 'Tidak Wajar' },
        { key: 'WAJAR_DENGAN_CATATAN', label: 'Dengan Catatan' },
      ]
    : [
        { key: 'ALL', label: 'Semua' },
        { key: 'WAJAR', label: 'Wajar' },
        { key: 'PENDING_APPROVAL', label: 'Terkirim ke Atasan' },
        { key: 'PERLU_KLARIFIKASI', label: 'Perlu Klarifikasi' },
        { key: 'TIDAK_WAJAR', label: 'Tidak Wajar' },
        { key: 'WAJAR_DENGAN_CATATAN', label: 'Dengan Catatan' },
      ];

  const totalNominalFiltered = useMemo(
    () => filteredHistory.reduce((acc, item) => acc + item.result.totalAmount, 0),
    [filteredHistory],
  );

  return (
    <section
      id="riwayat-audit"
      aria-label="Riwayat Audit Petty Cash"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden scroll-mt-28 md:scroll-mt-20"
    >
      {/* Header & Actions */}
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">
            Riwayat Pemeriksaan Petty Cash
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="tabular-nums">{history.length} transaksi tersimpan di server</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Total tampilan: {formatRupiah(totalNominalFiltered)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={filteredHistory.length === 0}
            onClick={() => exportAuditHistoryToPdf(filteredHistory)}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            Ekspor PDF
          </button>
          <button
            type="button"
            disabled={filteredHistory.length === 0}
            onClick={() => exportAuditHistoryToCsv(filteredHistory)}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Ekspor CSV
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="px-4 sm:px-6 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start max-w-full">
          {filterOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === opt.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari merchant atau catatan..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Table / Mobile Cards or Empty State */}
      {history.length === 0 ? (
        <div className="px-4 sm:px-6 py-12 text-center">
          <div className="mx-auto w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
            <History className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-800">
            Belum ada riwayat pemeriksaan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Setiap bukti transaksi yang selesai diaudit akan tersimpan otomatis di sini dan siap diekspor ke CSV.
          </p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="px-4 sm:px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            Tidak ada riwayat yang cocok dengan filter pencarian.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card List (< sm) */}
          <div className="sm:hidden divide-y divide-slate-200">
            {filteredHistory.map((item) => {
              const isActive = item.id === activeAuditId;
              const statusClass = getStatusTextClass(
                !isAtasanView && item.result.status === 'DISETUJUI_ATASAN'
                  ? 'WAJAR'
                  : item.result.status,
              );
              const statusLabel =
                !isAtasanView && item.result.status === 'PENDING_APPROVAL'
                  ? 'TERKIRIM KE ATASAN'
                  : !isAtasanView && item.result.status === 'DISETUJUI_ATASAN'
                    ? 'WAJAR'
                    : getAuditStatusLabel(item.result.status);
              return (
                <div
                  key={item.id}
                  className={`p-4 space-y-2.5 ${isActive ? 'bg-indigo-50/50' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {item.result.merchantName}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {formatTimestamp(item.auditedAt)} · {getDocumentTypeLabel(item.result.documentType)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono tabular-nums text-indigo-700">
                        {formatRupiah(item.result.totalAmount)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        Skor {item.result.score}/100
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-mono font-medium ${statusClass}`}
                    >
                      {statusLabel}
                    </span>

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectAudit(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                      {isAtasanView && onDeleteAudit && (
                        <button
                          type="button"
                          onClick={() => onDeleteAudit(item.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          aria-label={`Hapus riwayat ${item.result.merchantName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tablet & Desktop Table (>= sm) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-6 whitespace-nowrap">Waktu Audit</th>
                  <th className="py-3 px-4 whitespace-nowrap">Merchant / Lokasi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Jenis Bukti</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Nominal</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Skor</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-6 whitespace-nowrap text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredHistory.map((item) => {
                  const isActive = item.id === activeAuditId;
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isActive ? 'bg-indigo-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-6 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatTimestamp(item.auditedAt)}
                      </td>
                      <td className="py-3 px-4 max-w-[260px]">
                        <p className="font-medium text-slate-900 truncate">
                          {item.result.merchantName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.ownerName ? `${item.ownerName} · ` : ''}
                          {item.result.manualClarification?.note ||
                            item.fieldContext ||
                            item.result.transactionDate}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {getDocumentTypeLabel(item.result.documentType)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 text-right whitespace-nowrap tabular-nums">
                        <div>{formatRupiah(item.result.totalAmount)}</div>
                        {item.result.amountCorrection && (
                          <div className="text-[11px] font-normal text-slate-400 line-through">
                            {formatRupiah(item.result.amountCorrection.originalAmount)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 text-right whitespace-nowrap tabular-nums">
                        {item.result.score}/100
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-mono font-medium ${getStatusTextClass(
                            !isAtasanView && item.result.status === 'DISETUJUI_ATASAN'
                              ? 'WAJAR'
                              : item.result.status,
                          )}`}
                        >
                          {!isAtasanView && item.result.status === 'PENDING_APPROVAL'
                            ? 'TERKIRIM KE ATASAN'
                            : !isAtasanView && item.result.status === 'DISETUJUI_ATASAN'
                              ? 'WAJAR'
                              : getAuditStatusLabel(item.result.status)}
                        </span>
                      </td>
                      <td className="py-3 px-6 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectAudit(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-indigo-600 hover:bg-indigo-50 transition-colors"
                            title="Lihat detail audit"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Detail
                          </button>
                          {isAtasanView && onDeleteAudit && (
                            <button
                              type="button"
                              onClick={() => onDeleteAudit(item.id)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                              aria-label={`Hapus riwayat ${item.result.merchantName}`}
                              title="Hapus item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
