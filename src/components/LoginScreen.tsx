import React, { useEffect, useState } from 'react';
import {
  Lock,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  UserCheck,
  Info,
} from 'lucide-react';
import type { UserProfile, UserRole } from '../types/audit';
import { parseApiJson } from '../utils/api';

interface LoginScreenProps {
  onLoginSuccess: (token: string, user: UserProfile) => void;
}

interface AuthStatusResponse {
  initialized: boolean;
  hasAdmin: boolean;
  hasAtasan: boolean;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    initialized: true,
    hasAdmin: true,
    hasAtasan: true,
  });
  const [activeTab, setActiveTab] = useState<'login' | 'activate'>('login');

  // Single-user login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDemoLogin = async (role: UserRole) => {
    setErrorMessage(null);
    setDemoLoadingRole(role);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const payload = await parseApiJson<{
        token?: string;
        user?: UserProfile;
        error?: string;
      }>(res);
      if (!res.ok || !payload.token || !payload.user) {
        throw new Error(payload.error || 'Gagal membuka mode demo.');
      }
      onLoginSuccess(payload.token, payload.user);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi layanan demo.',
      );
    } finally {
      setDemoLoadingRole(null);
    }
  };

  // Single-user activation state (only shown if a role slot hasn't been claimed yet)
  const [setupRole, setSetupRole] = useState<UserRole>('admin');
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupPassword, setSetupPassword] = useState('');

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok) {
          const data = await parseApiJson<AuthStatusResponse>(res);
          if (active) {
            setAuthStatus(data);
            if (!data.hasAdmin && !data.hasAtasan) {
              setActiveTab('activate');
              setSetupRole('admin');
              setSetupUsername('admin');
            } else {
              setActiveTab('login');
              if (!data.hasAdmin) {
                setSetupRole('admin');
                setSetupUsername('admin');
              } else if (!data.hasAtasan) {
                setSetupRole('atasan');
                setSetupUsername('atasan');
              }
            }
          }
        }
      } catch {
        // Fallback to standard login tab
      } finally {
        if (active) setStatusLoading(false);
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim() || !password) {
      setErrorMessage('Masukkan username dan password Anda.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          password,
        }),
      });
      const payload = await parseApiJson<{
        token?: string;
        user?: UserProfile;
        error?: string;
      }>(res);
      if (!res.ok || !payload.token || !payload.user) {
        throw new Error(payload.error || 'Username atau password tidak sesuai.');
      }
      onLoginSuccess(payload.token, payload.user);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menghubungi server login.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanedUser = setupUsername.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanedUser)) {
      setErrorMessage(
        'Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).',
      );
      return;
    }
    if (setupPassword.length < 6) {
      setErrorMessage('Password minimal 6 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: setupRole,
          username: cleanedUser,
          password: setupPassword,
        }),
      });
      const payload = await parseApiJson<{
        token?: string;
        user?: UserProfile;
        error?: string;
      }>(res);
      if (!res.ok || !payload.token || !payload.user) {
        throw new Error(payload.error || 'Gagal mengaktifkan akun.');
      }
      onLoginSuccess(payload.token, payload.user);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Terjadi gangguan saat aktivasi akun.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-center shrink-0">
            <img
              src="/assets/aistudio/image_34381f7e.png"
              alt="CekNota AI"
              referrerPolicy="no-referrer"
              className="h-14 sm:h-16 w-auto object-contain"
            />
          </div>
          <span className="hidden sm:inline text-xs font-medium text-slate-500 truncate">
            CekNota AI — Audit &amp; Validasi Kas Kecil UMKM
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 space-y-6">
          {statusLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              <span>Memeriksa kesiapan layanan...</span>
            </div>
          ) : (
            <>
              <div className="space-y-2.5 text-center">
                <img
                  src="/assets/aistudio/image_34381f7e.png"
                  alt="Logo CekNota AI"
                  referrerPolicy="no-referrer"
                  className="h-12 sm:h-14 w-auto mx-auto object-contain"
                />
                <div className="space-y-1">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    Masuk ke CekNota AI
                  </h1>
                  <p className="text-xs font-semibold text-indigo-700">
                    CekNota AI — Audit &amp; Validasi Kas Kecil UMKM
                  </p>
                </div>
                <p className="text-sm text-slate-600">
                  Silakan login menggunakan akun masing-masing (Admin atau Atasan).
                </p>
              </div>

              {!authStatus.initialized && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('login');
                      setErrorMessage(null);
                    }}
                    className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                      activeTab === 'login'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('activate');
                      setErrorMessage(null);
                    }}
                    className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors ${
                      activeTab === 'activate'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Buat Akun Awal
                  </button>
                </div>
              )}

              {activeTab === 'login' || authStatus.initialized ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Username
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Masukkan username"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="Masukkan password"
                        className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-700"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-indigo-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Memverifikasi...
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        Masuk
                      </>
                    )}
                  </button>

                  {/* Akun Demo */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 text-left">
                    <div className="flex items-start gap-2">
                      <Info className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Akun Demo
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">
                          Coba langsung Dasbor Admin atau Dasbor Atasan dalam 1 klik dengan data simulasi terisolasi (tanpa perlu mengetik passcode utama).
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white text-xs">
                      <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">Demo Admin</p>
                          <p className="text-[11px] text-slate-500">
                            User: <span className="font-mono font-semibold text-slate-800">demo_admin</span> · Input & Audit
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSubmitting || demoLoadingRole !== null}
                          onClick={() => void handleDemoLogin('admin')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-indigo-200 bg-indigo-50 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                        >
                          {demoLoadingRole === 'admin' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : null}
                          Masuk Demo
                        </button>
                      </div>

                      <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">Demo Atasan</p>
                          <p className="text-[11px] text-slate-500">
                            User: <span className="font-mono font-semibold text-slate-800">demo_atasan</span> · Approval & Ekspor
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isSubmitting || demoLoadingRole !== null}
                          onClick={() => void handleDemoLogin('atasan')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-indigo-200 bg-indigo-50 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                        >
                          {demoLoadingRole === 'atasan' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : null}
                          Masuk Demo
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Untuk akun utama (<span className="font-mono text-slate-700">admin</span> / <span className="font-mono text-slate-700">atasan</span>), masukkan password dari passcode server pada form di atas.
                    </p>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleActivateSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="setup-role"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Pilih Peran Akun
                    </label>
                    <select
                      id="setup-role"
                      value={setupRole}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        setSetupRole(nextRole);
                        setSetupUsername(nextRole);
                        setErrorMessage(null);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    >
                      {!authStatus.hasAdmin && (
                        <option value="admin">Admin (Khusus Input Bukti)</option>
                      )}
                      {!authStatus.hasAtasan && (
                        <option value="atasan">Atasan (Review & Disetujui Atasan)</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-username"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Username
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      required
                      value={setupUsername}
                      onChange={(e) => {
                        setSetupUsername(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Contoh: admin atau atasan"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="setup-password"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Password (minimal 6 karakter)
                    </label>
                    <div className="relative">
                      <input
                        id="setup-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={setupPassword}
                        onChange={(e) => {
                          setSetupPassword(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="Buat password akun"
                        className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-10 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-700"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-indigo-400 transition-colors"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Mengaktifkan...
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" />
                        Aktifkan & Masuk
                      </>
                    )}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-slate-500">
          <span>CekNota AI — Audit &amp; Validasi Kas Kecil UMKM · Copyright © 2026 by NH</span>
          <span>Akses terpisah untuk Admin dan Atasan</span>
        </div>
      </footer>
    </div>
  );
};
