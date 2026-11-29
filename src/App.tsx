import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  LogOut,
  Users,
} from 'lucide-react';
import { AuditInputPanel, type SelectedImage } from './components/AuditInputPanel';
import { AuditResultPanel } from './components/AuditResultPanel';
import { AuditHistorySection } from './components/AuditHistorySection';
import { LoginScreen } from './components/LoginScreen';
import { TeamManagementModal } from './components/TeamManagementModal';
import type {
  AuditHistoryItem,
  AuditInputMode,
  BpkkDraftInput,
  TeamMemberAccount,
  UserProfile,
  UserRole,
} from './types/audit';
import {
  exportAuditHistoryToCsv,
  formatRupiah,
  formatTimestamp,
  getDocumentTypeLabel,
} from './utils/formatters';
import { parseApiJson } from './utils/api';

export default function App() {
  // Auth token & user held strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [inputMode, setInputMode] = useState<AuditInputMode>('UPLOAD');
  const [bpkkDraft, setBpkkDraft] = useState<BpkkDraftInput>({
    warungName: '',
    description: '',
    claimedAmount: 0,
    requesterName: '',
  });

  const [selectedImage, setSelectedImage] = useState<SelectedImage | null>(null);
  const [fieldContext, setFieldContext] = useState('');
  const [generalCap, setGeneralCap] = useState(150000);
  const [noReceiptCap, setNoReceiptCap] = useState(100000);
  const [monthlyBudget, setMonthlyBudget] = useState(10000000);
  const [monthlyNoReceiptMaxPercent, setMonthlyNoReceiptMaxPercent] = useState(5);

  const [isAuditing, setIsAuditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [history, setHistory] = useState<AuditHistoryItem[]>([]);
  const [currentAuditId, setCurrentAuditId] = useState<string | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMemberAccount[]>([]);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);

  const loadAuditsAndSettings = useCallback(async (token: string) => {
    const res = await fetch('/api/audits', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      setAuthToken(null);
      setUserProfile(null);
      return;
    }
    if (!res.ok) return;
    const data = await parseApiJson<{
      audits?: AuditHistoryItem[];
      settings?: {
        generalCap?: number;
        noReceiptCap?: number;
        monthlyBudget?: number;
        monthlyNoReceiptMaxPercent?: number;
      };
    }>(res);
    const loaded = Array.isArray(data.audits) ? data.audits : [];
    setHistory(loaded);
    setCurrentAuditId((prev) =>
      prev && loaded.some((item) => item.id === prev) ? prev : loaded[0]?.id ?? null,
    );
    if (data.settings) {
      if (typeof data.settings.generalCap === 'number') setGeneralCap(data.settings.generalCap);
      if (typeof data.settings.noReceiptCap === 'number') setNoReceiptCap(data.settings.noReceiptCap);
      if (typeof data.settings.monthlyBudget === 'number') setMonthlyBudget(data.settings.monthlyBudget);
      if (typeof data.settings.monthlyNoReceiptMaxPercent === 'number') {
        setMonthlyNoReceiptMaxPercent(data.settings.monthlyNoReceiptMaxPercent);
      }
    }
  }, []);

  const loadTeamMembers = useCallback(async (token: string) => {
    const res = await fetch('/api/users', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const data = await parseApiJson<{ users?: TeamMemberAccount[] }>(res);
    if (Array.isArray(data.users)) {
      setTeamMembers(data.users);
    }
  }, []);

  useEffect(() => {
    if (!authToken || !userProfile) return;
    void loadAuditsAndSettings(authToken);
    if (userProfile.role === 'atasan' && !userProfile.isDemoSandbox) {
      void loadTeamMembers(authToken);
    }
  }, [authToken, userProfile, loadAuditsAndSettings, loadTeamMembers]);

  const effectiveViewMode: UserRole = userProfile?.role === 'atasan' ? 'atasan' : 'admin';

  const currentMonthNoReceiptTotal = useMemo(() => {
    const nowMonth = new Date().toISOString().slice(0, 7);
    return history.reduce((sum, item) => {
      if (
        item.auditedAt.slice(0, 7) === nowMonth &&
        item.result.documentType === 'TANPA_NOTA_WARUNG' &&
        item.result.status !== 'TIDAK_WAJAR'
      ) {
        return sum + item.result.totalAmount;
      }
      return sum;
    }, 0);
  }, [history]);

  const currentAudit = useMemo(
    () => history.find((item) => item.id === currentAuditId) ?? null,
    [history, currentAuditId],
  );

  const pendingQueue = useMemo(
    () =>
      history.filter(
        (item) =>
          item.result.status === 'PENDING_APPROVAL' ||
          item.result.status === 'PERLU_KLARIFIKASI' ||
          item.result.status === 'TIDAK_WAJAR',
      ),
    [history],
  );

  const atasanStats = useMemo(() => {
    const pendingCount = history.filter(
      (i) => i.result.status === 'PENDING_APPROVAL',
    ).length;
    const approvedCount = history.filter(
      (i) => i.result.status === 'DISETUJUI_ATASAN',
    ).length;
    const flaggedCount = history.filter(
      (i) =>
        i.result.status === 'PERLU_KLARIFIKASI' ||
        i.result.status === 'TIDAK_WAJAR',
    ).length;
    const totalAmount = history.reduce((s, i) => s + i.result.totalAmount, 0);
    return { pendingCount, approvedCount, flaggedCount, totalAmount };
  }, [history]);

  const adminStats = useMemo(() => {
    const sentToSupervisorCount = history.filter(
      (i) => i.result.status === 'PENDING_APPROVAL',
    ).length;
    const validCount = history.filter(
      (i) =>
        i.result.status === 'WAJAR' ||
        i.result.status === 'WAJAR_DENGAN_CATATAN' ||
        i.result.status === 'DISETUJUI_ATASAN',
    ).length;
    const flaggedCount = history.filter(
      (i) =>
        i.result.status === 'PERLU_KLARIFIKASI' ||
        i.result.status === 'TIDAK_WAJAR',
    ).length;
    const totalAmount = history.reduce((s, i) => s + i.result.totalAmount, 0);
    return { sentToSupervisorCount, validCount, flaggedCount, totalAmount };
  }, [history]);

  const handleLoginSuccess = (token: string, user: UserProfile) => {
    setAuthError(null);
    setErrorMessage(null);
    setAuthToken(token);
    setUserProfile(user);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUserProfile(null);
    setHistory([]);
    setTeamMembers([]);
    setCurrentAuditId(null);
    setSelectedImage(null);
    setFieldContext('');
    setErrorMessage(null);
  };

  const handleRunAudit = async () => {
    if (!selectedImage || !authToken) return;
    setIsAuditing(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          imageBase64: selectedImage.dataUrl,
          mimeType: selectedImage.mimeType,
          fileName: selectedImage.fileName,
          fieldContext,
          generalCap,
          noReceiptCap,
          monthlyBudget,
          monthlyNoReceiptMaxPercent,
          inputMode,
          bpkkDraft: inputMode === 'BPKK_WARUNG' ? bpkkDraft : undefined,
        }),
      });

      const payload = await parseApiJson<{
        audit?: AuditHistoryItem;
        error?: string;
      }>(response);
      if (response.status === 401) {
        handleLogout();
        return;
      }
      if (!response.ok || !payload.audit) {
        throw new Error(payload.error || 'Gagal memeriksa bukti transaksi.');
      }

      const savedAudit = payload.audit;
      setHistory((prev) => [savedAudit, ...prev]);
      setCurrentAuditId(savedAudit.id);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan koneksi saat menghubungi layanan audit.',
      );
    } finally {
      setIsAuditing(false);
    }
  };

  const handleVerifyException = async (
    auditId: string,
    note: string,
    correction?: { correctedAmount: number; routeToApproval: boolean },
  ) => {
    if (!authToken) return;
    try {
      const response = await fetch(`/api/audits/${encodeURIComponent(auditId)}/clarify`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ note, correction }),
      });
      const payload = await parseApiJson<{
        audit?: AuditHistoryItem;
        error?: string;
      }>(response);
      if (!response.ok || !payload.audit) {
        throw new Error(payload.error || 'Gagal menyimpan klarifikasi.');
      }
      const updated = payload.audit;
      setHistory((prev) => prev.map((item) => (item.id === auditId ? updated : item)));
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Gagal menyimpan klarifikasi nominal.',
      );
    }
  };

  const handleSupervisorApprove = async (
    auditId: string,
    approverName: string,
    note: string,
  ) => {
    if (!authToken || userProfile?.role !== 'atasan') return;
    try {
      const response = await fetch(`/api/audits/${encodeURIComponent(auditId)}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ approverName, note }),
      });
      const payload = await parseApiJson<{
        audit?: AuditHistoryItem;
        error?: string;
      }>(response);
      if (!response.ok || !payload.audit) {
        throw new Error(payload.error || 'Gagal menyetujui transaksi.');
      }
      const updated = payload.audit;
      setHistory((prev) => prev.map((item) => (item.id === auditId ? updated : item)));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal memproses otorisasi.');
    }
  };

  const handleDeleteAudit = async (auditId: string) => {
    if (!authToken || userProfile?.role !== 'atasan') return;
    try {
      const response = await fetch(`/api/audits/${encodeURIComponent(auditId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!response.ok) {
        const payload = await parseApiJson<{ error?: string }>(response);
        throw new Error(payload.error || 'Gagal menghapus riwayat.');
      }
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== auditId);
        if (currentAuditId === auditId) {
          setCurrentAuditId(next[0]?.id ?? null);
        }
        return next;
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal menghapus data audit.');
    }
  };

  const handleAddOrUpdateMember = async (params: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => {
    if (!authToken || userProfile?.role !== 'atasan') return;
    const response = await fetch('/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(params),
    });
    const payload = await parseApiJson<{
      users?: TeamMemberAccount[];
      error?: string;
    }>(response);
    if (!response.ok) {
      throw new Error(payload.error || 'Gagal menyimpan akun tim.');
    }
    if (Array.isArray(payload.users)) {
      setTeamMembers(payload.users);
    }
  };

  const handleRemoveMember = async (uid: string) => {
    if (!authToken || userProfile?.role !== 'atasan') return;
    const response = await fetch(`/api/users/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!response.ok) {
      const payload = await parseApiJson<{ error?: string }>(response);
      setAuthError(payload.error || 'Gagal menghapus akun tim.');
      return;
    }
    setTeamMembers((prev) => prev.filter((m) => m.uid !== uid));
  };

  const handleResetAdminInput = () => {
    setSelectedImage(null);
    setFieldContext('');
    setBpkkDraft({
      warungName: '',
      description: '',
      claimedAmount: 0,
      requesterName: userProfile?.displayName || '',
    });
    setErrorMessage(null);
    setCurrentAuditId(null);
  };

  if (!authToken || !userProfile) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand logo */}
          <a
            href="#pemeriksaan"
            aria-label="CekNota AI — Beranda"
            className="inline-flex items-center shrink-0"
          >
            <img
              src="/assets/aistudio/image_34381f7e.png"
              alt="CekNota AI"
              referrerPolicy="no-referrer"
              className="h-14 sm:h-16 w-auto object-contain"
            />
          </a>

          {/* Zone 2: Desktop Navigation */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 shrink-0"
          >
            <a
              href="#pemeriksaan"
              className="hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              {effectiveViewMode === 'atasan' ? 'Antrean Approval' : 'Dasbor & Input'}
            </a>
            <a
              href="#riwayat-audit"
              className="hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              Riwayat & Ekspor
            </a>
          </nav>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {effectiveViewMode === 'atasan' && (
              <>
                {!userProfile.isDemoSandbox && (
                  <button
                    type="button"
                    onClick={() => setIsTeamModalOpen(true)}
                    aria-label="Kelola Tim"
                    title="Kelola Tim"
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="hidden sm:inline">Kelola Tim</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={() => exportAuditHistoryToCsv(history)}
                  aria-label="Ekspor CSV"
                  title="Ekspor CSV"
                  className="inline-flex items-center gap-2 px-2.5 sm:px-4 py-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Ekspor CSV</span>
                </button>
              </>
            )}

            <div className="hidden xl:flex flex-col items-end text-right pl-2.5 border-l border-slate-200">
              <span className="text-xs font-semibold text-slate-800 max-w-[140px] truncate">
                {userProfile.displayName}
              </span>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">
                @{userProfile.username} · {userProfile.role === 'atasan' ? 'Atasan' : 'Admin'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar dari akun"
              aria-label="Keluar dari akun"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>

        {/* Compact Mobile Sub-Navigation (<= 15% viewport height combined) */}
        <nav
          aria-label="Navigasi Cepat Mobile"
          className="md:hidden border-t border-slate-100 bg-slate-50/80 px-4 h-9 flex items-center justify-between gap-4 text-xs font-medium text-slate-600"
        >
          <div className="flex items-center gap-5 shrink-0">
            <a
              href="#pemeriksaan"
              className="hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              {effectiveViewMode === 'atasan' ? 'Antrean Approval' : 'Dasbor & Input'}
            </a>
            <a
              href="#riwayat-audit"
              className="hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0"
            >
              Riwayat & Ekspor
            </a>
          </div>
          <span className="text-[11px] text-slate-500 truncate">
            {effectiveViewMode === 'atasan' ? 'Web Atasan' : 'Web Admin'}
          </span>
        </nav>
      </header>

      {userProfile.isDemoSandbox && (
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-900">
            <span className="font-semibold">Mode Demo Sandbox Aktif</span> · Anda sedang mencoba data simulasi yang terpisah dari akun utama dan database operasional.
          </div>
        </div>
      )}

      {authError && (
        <div className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 font-medium">
            {authError}
          </div>
        </div>
      )}

      {/* ADMIN VIEW: DASBOR ADMIN (KPI + INPUT + HASIL AUDIT + RIWAYAT) */}
      {effectiveViewMode === 'admin' ? (
        <main
          id="pemeriksaan"
          className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 scroll-mt-24 md:scroll-mt-16"
        >
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 mb-1.5">
              <span>Web Admin</span>
              <span aria-hidden="true">·</span>
              <span className="text-indigo-700 font-semibold">
                CekNota AI — Audit &amp; Validasi Kas Kecil UMKM
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700">
                {userProfile.displayName} (@{userProfile.username})
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Dasbor Admin — Input & Audit Petty Cash
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600">
              Unggah struk kasir, nota manual, atau buat BPKK digital untuk diperiksa. Persetujuan atasan dikelola secara terpisah di Web Atasan.
            </p>
          </div>

          {/* Summary KPI Strip (Admin) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Terkirim ke Atasan</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600">
                {adminStats.sentToSupervisorCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Bukti Wajar</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600">
                {adminStats.validCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Perlu Klarifikasi / Tidak Wajar</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-indigo-700">
                {adminStats.flaggedCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Total Nominal Pengajuan</p>
              <p className="mt-1 text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums text-slate-900 break-words">
                {formatRupiah(adminStats.totalAmount)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 min-w-0">
              <AuditInputPanel
                inputMode={inputMode}
                onInputModeChange={setInputMode}
                bpkkDraft={bpkkDraft}
                onBpkkDraftChange={setBpkkDraft}
                selectedImage={selectedImage}
                onImageChange={setSelectedImage}
                fieldContext={fieldContext}
                onFieldContextChange={setFieldContext}
                generalCap={generalCap}
                onGeneralCapChange={setGeneralCap}
                noReceiptCap={noReceiptCap}
                onNoReceiptCapChange={setNoReceiptCap}
                monthlyBudget={monthlyBudget}
                onMonthlyBudgetChange={setMonthlyBudget}
                monthlyNoReceiptMaxPercent={monthlyNoReceiptMaxPercent}
                onMonthlyNoReceiptMaxPercentChange={setMonthlyNoReceiptMaxPercent}
                currentMonthNoReceiptTotal={currentMonthNoReceiptTotal}
                onSubmitAudit={handleRunAudit}
                isAuditing={isAuditing}
                errorMessage={errorMessage}
              />
            </div>

            <div className="lg:col-span-7 min-w-0">
              <AuditResultPanel
                currentAudit={currentAudit}
                isAuditing={isAuditing}
                viewMode="admin"
                onResetInput={handleResetAdminInput}
                onVerifyException={handleVerifyException}
                onSupervisorApprove={handleSupervisorApprove}
              />
            </div>
          </div>

          <AuditHistorySection
            history={history}
            activeAuditId={currentAuditId}
            viewMode="admin"
            onSelectAudit={(item) => {
              setCurrentAuditId(item.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </main>
      ) : (
        /* ATASAN VIEW: APPROVAL QUEUE, DISETUJUI ATASAN, FULL HISTORY & EXPORTS */
        <main
          id="pemeriksaan"
          className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 scroll-mt-24 md:scroll-mt-16"
        >
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 mb-1.5">
              <span>Web Atasan</span>
              <span aria-hidden="true">·</span>
              <span className="text-indigo-700 font-semibold">
                CekNota AI — Audit &amp; Validasi Kas Kecil UMKM
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-700">
                {userProfile.displayName} (@{userProfile.username})
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Dasbor Atasan — Persetujuan & Audit Petty Cash
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600">
              Tinjau pengajuan bukti transaksi dari Admin, berikan status Disetujui Atasan, kelola akun tim, dan ekspor laporan.
            </p>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Menunggu Approval Atasan</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600">
                {atasanStats.pendingCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Disetujui Atasan</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600">
                {atasanStats.approvedCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Perlu Klarifikasi / Tidak Wajar</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-indigo-700">
                {atasanStats.flaggedCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 min-w-0">
              <p className="text-xs font-medium text-slate-500">Total Nominal Pengajuan</p>
              <p className="mt-1 text-lg sm:text-xl xl:text-2xl font-bold font-mono tabular-nums text-slate-900 break-words">
                {formatRupiah(atasanStats.totalAmount)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              aria-label="Antrean Persetujuan Atasan"
              className="lg:col-span-5 min-w-0 bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">
                    Antrean Tinjauan Atasan
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih transaksi untuk diperiksa atau disetujui
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-indigo-700 tabular-nums shrink-0">
                  {pendingQueue.length} antrean
                </span>
              </div>

              {pendingQueue.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <div className="mx-auto w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-800">
                    Semua pengajuan sudah ditinjau
                  </p>
                  <p className="text-xs text-slate-500">
                    Pilih transaksi mana saja di tabel riwayat di bawah untuk melihat detail atau status Disetujui Atasan.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 max-h-[520px] overflow-y-auto">
                  {pendingQueue.map((item) => {
                    const isSelected = item.id === currentAuditId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setCurrentAuditId(item.id)}
                        className={`w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 transition-colors flex items-start justify-between gap-3 ${
                          isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {item.result.merchantName}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            Penginput: {item.ownerName || item.ownerUsername || 'Staf'} ·{' '}
                            {getDocumentTypeLabel(item.result.documentType)}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {formatTimestamp(item.auditedAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <p className="text-sm font-bold font-mono tabular-nums text-indigo-700">
                            {formatRupiah(item.result.totalAmount)}
                          </p>
                          <span className="inline-block text-[11px] font-mono font-semibold text-amber-700">
                            {item.result.status === 'PENDING_APPROVAL'
                              ? 'Pending Approval'
                              : item.result.status === 'TIDAK_WAJAR'
                                ? 'Tidak Wajar'
                                : 'Perlu Klarifikasi'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <div className="lg:col-span-7 min-w-0">
              <AuditResultPanel
                currentAudit={currentAudit}
                isAuditing={isAuditing}
                viewMode="atasan"
                defaultApproverName={userProfile.displayName}
                onVerifyException={handleVerifyException}
                onSupervisorApprove={handleSupervisorApprove}
              />
            </div>
          </div>

          <AuditHistorySection
            history={history}
            activeAuditId={currentAuditId}
            onSelectAudit={(item) => {
              setCurrentAuditId(item.id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onDeleteAudit={handleDeleteAudit}
          />
        </main>
      )}

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-slate-500">
          <span>CekNota AI — Audit &amp; Validasi Kas Kecil UMKM · Copyright © 2026 by NH</span>
          <span>Data tersimpan aman di server aplikasi</span>
        </div>
      </footer>

      {userProfile.role === 'atasan' && !userProfile.isDemoSandbox && (
        <TeamManagementModal
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
          currentUid={userProfile.uid}
          members={teamMembers}
          onAddOrUpdateMember={handleAddOrUpdateMember}
          onRemoveMember={handleRemoveMember}
        />
      )}
    </div>
  );
}
