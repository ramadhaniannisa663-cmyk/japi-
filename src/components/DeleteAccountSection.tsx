import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Trash2 } from 'lucide-react';
import { Lang } from '../types/library';

interface DeleteAccountSectionProps {
  lang: Lang;
  accountType: 'member' | 'admin';
  activeLoansCount: number;
  hasPasswordProvider: boolean;
  onDeleteAccount: (currentPassword?: string) => Promise<void>;
}

export const DeleteAccountSection: React.FC<DeleteAccountSectionProps> = ({
  lang,
  accountType,
  activeLoansCount,
  hasPasswordProvider,
  onDeleteAccount,
}) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const expectedWord = lang === 'id' ? 'HAPUS' : 'DELETE';
  const hasActiveLoans = activeLoansCount > 0;

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (hasActiveLoans) {
      setErrorMsg(
        lang === 'id'
          ? 'Kembalikan seluruh pinjaman buku aktif terlebih dahulu sebelum menghapus akun.'
          : 'Please return all active book loans before deleting your account.'
      );
      return;
    }

    if (confirmWord.trim().toUpperCase() !== expectedWord) {
      setErrorMsg(
        lang === 'id'
          ? `Ketik "${expectedWord}" dengan benar untuk mengonfirmasi penghapusan.`
          : `Type "${expectedWord}" accurately to confirm deletion.`
      );
      return;
    }

    if (hasPasswordProvider && currentPassword.length < 6) {
      setErrorMsg(
        lang === 'id'
          ? 'Masukkan kata sandi Anda saat ini untuk verifikasi keamanan.'
          : 'Enter your current password for security verification.'
      );
      return;
    }

    setDeleting(true);
    try {
      await onDeleteAccount(hasPasswordProvider ? currentPassword : undefined);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
          ? 'Gagal menghapus akun. Silakan coba lagi.'
          : 'Failed to delete account. Please try again.'
      );
      setDeleting(false);
    }
  };

  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-6 sm:p-8 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <h3 className="font-display text-xl font-semibold">
              {lang === 'id'
                ? accountType === 'admin'
                  ? 'Hapus Akun Admin Saya'
                  : 'Hapus Akun Saya'
                : accountType === 'admin'
                ? 'Delete My Admin Account'
                : 'Delete My Account'}
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            {lang === 'id'
              ? accountType === 'admin'
                ? 'Menghapus akun ini akan menghapus hak akses administrator, profil keanggotaan, dan notifikasi Anda secara permanen. Tindakan ini tidak dapat dibatalkan.'
                : 'Menghapus akun ini akan menghapus profil keanggotaan, kartu digital, dan notifikasi Anda secara permanen. Tindakan ini tidak dapat dibatalkan.'
              : accountType === 'admin'
              ? 'Deleting this account permanently removes your administrator access, member profile, and notifications. This action cannot be undone.'
              : 'Deleting this account permanently removes your member profile, digital card, and notifications. This action cannot be undone.'}
          </p>
        </div>

        {!confirmOpen && (
          <button
            type="button"
            disabled={hasActiveLoans}
            onClick={() => {
              setErrorMsg('');
              setConfirmWord('');
              setCurrentPassword('');
              setConfirmOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-red-500/40 text-red-700 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Hapus Akun Saya' : 'Delete My Account'}</span>
          </button>
        )}
      </div>

      {hasActiveLoans && (
        <p className="text-xs font-medium text-amber-800 dark:text-amber-300 border border-amber-500/30 bg-amber-500/10 rounded px-3.5 py-2.5">
          {lang === 'id'
            ? `Anda masih memiliki ${activeLoansCount} buku yang belum dikembalikan. Kembalikan semua buku di menu Pinjaman terlebih dahulu sebelum menghapus akun.`
            : `You still have ${activeLoansCount} active loan(s). Please return all borrowed books in My Loans before deleting your account.`}
        </p>
      )}

      {confirmOpen && !hasActiveLoans && (
        <form
          onSubmit={handleConfirmDelete}
          className="pt-4 border-t border-red-500/20 space-y-4 max-w-lg"
        >
          {errorMsg && (
            <p className="text-xs text-red-700 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'id'
                ? `Ketik "${expectedWord}" untuk konfirmasi penghapusan permanen`
                : `Type "${expectedWord}" to confirm permanent deletion`}
            </label>
            <input
              type="text"
              required
              value={confirmWord}
              onChange={(e) => setConfirmWord(e.target.value)}
              placeholder={expectedWord}
              className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-md border border-red-500/35 bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>

          {hasPasswordProvider ? (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {lang === 'id' ? 'Kata Sandi Saat Ini' : 'Current Password'}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={
                    lang === 'id' ? 'Masukkan kata sandi akun Anda' : 'Enter your account password'
                  }
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-md border border-red-500/35 bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">
              {lang === 'id'
                ? 'Saat menekan tombol konfirmasi, jendela verifikasi Google akan muncul sekali untuk memastikan keamanan akun.'
                : 'Clicking confirm will open Google verification once to confirm account ownership.'}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={deleting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {deleting
                  ? '...'
                  : lang === 'id'
                  ? 'Ya, Hapus Akun Permanen'
                  : 'Yes, Permanently Delete'}
              </span>
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setConfirmOpen(false);
                setErrorMsg('');
              }}
              className="px-4 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              {lang === 'id' ? 'Batal' : 'Cancel'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
