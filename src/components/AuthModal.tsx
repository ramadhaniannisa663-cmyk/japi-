import React, { useState } from 'react';
import { ShieldAlert, UserCheck, X } from 'lucide-react';
import { Lang } from '../types/library';
import { getCopy } from '../i18n/translations';

interface AuthModalProps {
  open: boolean;
  lang: Lang;
  needsProfileCompletion: boolean;
  defaultFullName?: string;
  defaultEmail?: string;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onCompleteMemberProfile: (data: {
    fullName: string;
    phone: string;
    institution: string;
  }) => Promise<void>;
  onGoAdminRegister: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  lang,
  needsProfileCompletion,
  defaultFullName = '',
  defaultEmail = '',
  onClose,
  onGoogleSignIn,
  onCompleteMemberProfile,
  onGoAdminRegister,
}) => {
  const t = getCopy(lang);
  const [tab, setTab] = useState<'signin' | 'register' | 'admin'>(
    needsProfileCompletion ? 'register' : 'signin'
  );
  const [fullName, setFullName] = useState(defaultFullName);
  const [phone, setPhone] = useState('');
  const [institution, setInstitution] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const activeTab = needsProfileCompletion ? 'register' : tab;

  const handleGoogle = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setErrorMsg(lang === 'id' ? 'Nama lengkap minimal 2 karakter.' : 'Full name must be at least 2 characters.');
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      await onCompleteMemberProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        institution: institution.trim(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Profile setup failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t.auth.welcomeTitle}
    >
      <div className="relative w-full max-w-lg rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6 sm:p-8 space-y-6">
        {!needsProfileCompletion && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="absolute top-4 right-4 p-2 rounded-md border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-1 pr-8">
          <h2 className="font-display text-3xl font-semibold">{t.auth.welcomeTitle}</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {needsProfileCompletion ? t.auth.registerDesc : t.auth.welcomeDesc}
          </p>
        </div>

        {!needsProfileCompletion && (
          <div className="flex border-b border-[var(--border-hairline)] gap-4 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab('signin')}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'signin'
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {t.auth.signInTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'register'
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {t.auth.registerTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('admin')}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'admin'
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {t.auth.adminEnrollTab}
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400">
            {errorMsg}
          </div>
        )}

        {activeTab === 'signin' && (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-3 px-4 rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.auth.googleBtn}
            </button>
          </div>
        )}

        {activeTab === 'register' && !needsProfileCompletion && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {t.auth.registerDesc}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-3 px-4 rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.auth.googleBtn}
            </button>
          </div>
        )}

        {activeTab === 'register' && needsProfileCompletion && (
          <form onSubmit={handleSubmitProfile} className="space-y-4">
            <div className="p-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <UserCheck className="w-4 h-4 shrink-0 text-[var(--text-primary)]" />
              <span className="truncate font-mono-tabular">{defaultEmail}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.auth.fullName} *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.auth.phone}
              </label>
              <input
                type="tel"
                maxLength={32}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.auth.institution}
              </label>
              <input
                type="text"
                maxLength={140}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 px-4 rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.auth.completeProfile}
            </button>
          </form>
        )}

        {activeTab === 'admin' && (
          <div className="space-y-4">
            <div className="p-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{t.auth.adminPortalRestricted}</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {t.auth.adminPortalDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoAdminRegister();
              }}
              className="w-full py-3 px-4 rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors cursor-pointer"
            >
              {t.auth.startAdminVerify}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
