import React, { useState } from 'react';
import { X, UserPlus, Trash2, Users } from 'lucide-react';
import type { TeamMemberAccount, UserRole } from '../types/audit';

interface TeamManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUid: string;
  members: TeamMemberAccount[];
  onAddOrUpdateMember: (params: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => Promise<void>;
  onRemoveMember: (uid: string) => Promise<void>;
}

export const TeamManagementModal: React.FC<TeamManagementModalProps> = ({
  isOpen,
  onClose,
  currentUid,
  members,
  onAddOrUpdateMember,
  onRemoveMember,
}) => {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('admin');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUser = username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanedUser)) {
      setFormError('Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).');
      return;
    }
    if (password.length < 6) {
      setFormError('Password minimal 6 karakter.');
      return;
    }

    setIsSaving(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      await onAddOrUpdateMember({
        username: cleanedUser,
        password,
        displayName: displayName.trim() || (role === 'atasan' ? 'Atasan' : 'Staf Admin'),
        role,
      });
      setUsername('');
      setDisplayName('');
      setPassword('');
      setFormSuccess(
        `Akun ${cleanedUser} (${role === 'atasan' ? 'Atasan' : 'Admin Input'}) berhasil disimpan.`,
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan akun tim.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-indigo-600 shrink-0" />
            <h2 id="team-modal-title" className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              Kelola Akun Tim (Admin & Atasan)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kelola tim"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Tambah / Perbarui Akun Pengguna
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="member-username"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Username
                </label>
                <input
                  id="member-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: staf_kasir"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label
                  htmlFor="member-displayname"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nama Tampilan
                </label>
                <input
                  id="member-displayname"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Contoh: Budi (Kasir)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label
                  htmlFor="member-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Password (min 6 karakter)
                </label>
                <input
                  id="member-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <div>
                <label
                  htmlFor="member-role"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Peran Akses
                </label>
                <select
                  id="member-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="admin">Admin (Input Saja)</option>
                  <option value="atasan">Atasan (Approval & Dasbor)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-indigo-300 transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Simpan Akun
              </button>
            </div>
          </form>

          {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}
          {formSuccess && <p className="text-xs text-emerald-700 font-medium">{formSuccess}</p>}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Daftar Akun Terdaftar ({members.length})
            </h3>
            {members.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Belum ada akun tersimpan di daftar.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {m.displayName}{' '}
                        <span className="font-mono text-slate-500">(@{m.username})</span>
                      </p>
                      <p className="text-slate-500">
                        Peran:{' '}
                        <span className="font-semibold text-slate-700">
                          {m.role === 'atasan' ? 'Atasan (Review & Approve)' : 'Admin (Input Saja)'}
                        </span>
                      </p>
                    </div>
                    {m.uid !== currentUid && (
                      <button
                        type="button"
                        onClick={() => void onRemoveMember(m.uid)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                        aria-label={`Hapus akun ${m.username}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
