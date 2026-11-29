import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const rawMsg = error?.message || 'Terjadi kesalahan tidak terduga.';
    let readable = rawMsg;
    let isQuota = rawMsg.includes('Quota exceeded');

    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; operationType?: string };
      if (parsed && typeof parsed.error === 'string') {
        isQuota = parsed.error.includes('Quota exceeded');
        if (parsed.error.includes('Missing or insufficient permissions')) {
          readable =
            'Akses ditolak oleh aturan keamanan database. Pastikan peran akun Anda sesuai untuk tindakan ini.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // Non-JSON error message
    }

    return {
      hasError: true,
      message: readable,
      isQuotaError: isQuota,
    };
  }

  render() {
    if (this.state.hasError) {
      const quotaUpgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Terjadi Kendala Aplikasi
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {this.state.isQuotaError
                  ? 'Kuota harian gratis database Firestore telah tercapai. Kuota akan direset keesokan harinya.'
                  : this.state.message}
              </p>
              {this.state.isQuotaError && (
                <a
                  href={quotaUpgradeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Lihat detail kuota database di Firebase Console
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
