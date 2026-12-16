import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail } from 'lucide-react';
import { Lang } from '../types/library';

export interface EmailChangeResult {
  status: 'updated' | 'verification_sent';
  message: string;
}

interface AccountSecuritySectionProps {
  lang: Lang;
  currentEmail: string;
  hasPasswordProvider: boolean;
  onChangeEmail: (newEmail: string, currentPassword?: string) => Promise<EmailChangeResult>;
  onChangePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
}

export const AccountSecuritySection: React.FC<AccountSecuritySectionProps> = ({
  lang,
  currentEmail,
  hasPasswordProvider,
  onChangeEmail,
  onChangePassword,
}) => {
  // Change Email state
  const [newEmail, setNewEmail] = useState('');
  const [emailConfirmPw, setEmailConfirmPw] = useState('');
  const [showEmailPw, setShowEmailPw] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailErr, setEmailErr] = useState('');
  const [emailSuccess, setEmailSuccess] = useState('');

  // Change Password state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwErr, setPwErr] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailErr('');
    setEmailSuccess('');

    const cleanEmail = newEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailErr(
        lang === 'id' ? 'Masukkan alamat email yang valid.' : 'Enter a valid email address.'
      );
      return;
    }
    if (cleanEmail.toLowerCase() === currentEmail.toLowerCase()) {
      setEmailErr(
        lang === 'id'
          ? 'Email baru tidak boleh sama dengan email saat ini.'
          : 'New email must be different from your current email.'
      );
      return;
    }
    if (hasPasswordProvider && emailConfirmPw.length < 6) {
      setEmailErr(
        lang === 'id'
          ? 'Masukkan kata sandi saat ini untuk memverifikasi pergantian email.'
          : 'Enter your current password to verify email change.'
      );
      return;
    }

    setEmailBusy(true);
    try {
      const res = await onChangeEmail(
        cleanEmail,
        hasPasswordProvider ? emailConfirmPw : undefined
      );
      setEmailSuccess(res.message);
      setNewEmail('');
      setEmailConfirmPw('');
    } catch (err) {
      setEmailErr(
        err instanceof Error
          ? err.message
          : lang === 'id'
          ? 'Gagal mengubah alamat email.'
          : 'Failed to update email address.'
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr('');
    setPwSuccess('');

    if (hasPasswordProvider && currentPw.length < 6) {
      setPwErr(
        lang === 'id'
          ? 'Masukkan kata sandi saat ini (minimal 6 karakter).'
          : 'Enter your current password (min. 6 characters).'
      );
      return;
    }
    if (newPw.length < 6) {
      setPwErr(
        lang === 'id'
          ? 'Kata sandi baru minimal 6 karakter.'
          : 'New password must be at least 6 characters.'
      );
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwErr(
        lang === 'id'
          ? 'Konfirmasi kata sandi baru tidak cocok.'
          : 'New password confirmation does not match.'
      );
      return;
    }
    if (hasPasswordProvider && newPw === currentPw) {
      setPwErr(
        lang === 'id'
          ? 'Kata sandi baru harus berbeda dari kata sandi saat ini.'
          : 'New password must be different from your current password.'
      );
      return;
    }

    setPwBusy(true);
    try {
      await onChangePassword(newPw, hasPasswordProvider ? currentPw : undefined);
      setPwSuccess(
        lang === 'id'
          ? hasPasswordProvider
            ? 'Kata sandi akun berhasil diperbarui.'
            : 'Kata sandi berhasil ditambahkan. Anda kini juga dapat masuk dengan Email & Kata Sandi.'
          : hasPasswordProvider
          ? 'Account password updated successfully.'
          : 'Password added successfully. You can now also sign in with Email & Password.'
      );
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
    } catch (err) {
      setPwErr(
        err instanceof Error
          ? err.message
          : lang === 'id'
          ? 'Gagal memperbarui kata sandi.'
          : 'Failed to update password.'
      );
    } finally {
      setPwBusy(false);
    }
  };

  const isInternalAdminEmail = currentEmail.endsWith('@admin.aksara.local');

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Change Email Form */}
      <form
        onSubmit={handleSubmitEmail}
        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4 flex flex-col justify-between"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
            <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {lang === 'id' ? 'Ganti Email Akun' : 'Change Account Email'}
            </h3>
          </div>

          <div className="text-xs text-[var(--text-secondary)] space-y-1">
            <p>
              {lang === 'id' ? 'Email saat ini:' : 'Current email:'}{' '}
              <span className="font-mono-tabular font-medium text-[var(--text-primary)] break-all">
                {currentEmail || '-'}
              </span>
            </p>
            {isInternalAdminEmail && (
              <p className="text-[11px] text-[var(--text-muted)]">
                {lang === 'id'
                  ? 'Anda dapat mengganti alamat internal ini dengan email pribadi aktif Anda.'
                  : 'You can replace this internal address with your personal active email.'}
              </p>
            )}
          </div>

          {emailErr && (
            <p className="text-xs text-red-600 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-3 py-2">
              {emailErr}
            </p>
          )}
          {emailSuccess && (
            <p className="flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{emailSuccess}</span>
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'id' ? 'Alamat Email Baru' : 'New Email Address'}
            </label>
            <input
              type="email"
              required
              maxLength={160}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>

          {hasPasswordProvider ? (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {lang === 'id' ? 'Kata Sandi Saat Ini' : 'Current Password'}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showEmailPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={emailConfirmPw}
                  onChange={(e) => setEmailConfirmPw(e.target.value)}
                  placeholder={lang === 'id' ? 'Verifikasi kata sandi' : 'Verify password'}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowEmailPw((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showEmailPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              {lang === 'id'
                ? 'Verifikasi ulang melalui jendela Google akan diminta saat menyimpan email baru.'
                : 'Google popup verification will be requested when saving your new email.'}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={emailBusy}
          className="w-full px-4 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
        >
          {emailBusy
            ? '...'
            : lang === 'id'
            ? 'Simpan Email Baru'
            : 'Update Email'}
        </button>
      </form>

      {/* Change Password Form */}
      <form
        onSubmit={handleSubmitPassword}
        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4 flex flex-col justify-between"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
            <h3 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {lang === 'id'
                ? hasPasswordProvider
                  ? 'Ubah Kata Sandi'
                  : 'Tambah Kata Sandi Akun'
                : hasPasswordProvider
                ? 'Change Password'
                : 'Add Account Password'}
            </h3>
          </div>

          {!hasPasswordProvider && (
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              {lang === 'id'
                ? 'Akun Google Anda belum memiliki kata sandi. Tambahkan kata sandi agar bisa masuk lewat Email & Kata Sandi juga.'
                : 'Your Google account does not have a password yet. Add one to also sign in with Email & Password.'}
            </p>
          )}

          {pwErr && (
            <p className="text-xs text-red-600 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-3 py-2">
              {pwErr}
            </p>
          )}
          {pwSuccess && (
            <p className="flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded px-3 py-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{pwSuccess}</span>
            </p>
          )}

          {hasPasswordProvider && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {lang === 'id' ? 'Kata Sandi Saat Ini' : 'Current Password'}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  placeholder={lang === 'id' ? 'Kata sandi lama' : 'Current password'}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((p) => !p)}
                  aria-label="Toggle current password visibility"
                  className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'id' ? 'Kata Sandi Baru (min. 6 karakter)' : 'New Password (min. 6 chars)'}
            </label>
            <div className="relative flex items-center">
              <input
                type={showNewPw ? 'text' : 'password'}
                required
                minLength={6}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder={lang === 'id' ? 'Masukkan kata sandi baru' : 'Enter new password'}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((p) => !p)}
                aria-label="Toggle new password visibility"
                className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'id' ? 'Konfirmasi Kata Sandi Baru' : 'Confirm New Password'}
            </label>
            <input
              type={showNewPw ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmNewPw}
              onChange={(e) => setConfirmNewPw(e.target.value)}
              placeholder={lang === 'id' ? 'Ulangi kata sandi baru' : 'Repeat new password'}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={pwBusy}
          className="w-full px-4 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
        >
          {pwBusy
            ? '...'
            : lang === 'id'
            ? hasPasswordProvider
              ? 'Simpan Kata Sandi Baru'
              : 'Tambahkan Kata Sandi'
            : hasPasswordProvider
            ? 'Update Password'
            : 'Add Password'}
        </button>
      </form>
    </div>
  );
};
