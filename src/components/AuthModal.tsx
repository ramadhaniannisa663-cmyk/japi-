import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MailCheck,
  ShieldAlert,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { Lang } from '../types/library';
import { getCopy } from '../i18n/translations';

interface AuthModalProps {
  open: boolean;
  lang: Lang;
  needsEmailVerification: boolean;
  needsProfileCompletion: boolean;
  defaultFullName?: string;
  defaultEmail?: string;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (data: {
    username: string;
    fullName: string;
    email: string;
    password: string;
    phone: string;
    institution: string;
  }) => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onResendVerification: () => Promise<void>;
  onCompleteMemberProfile: (data: {
    username: string;
    fullName: string;
    phone: string;
    institution: string;
  }) => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onGoAdminRegister: () => void;
}

function mapAuthError(err: unknown, lang: Lang): string {
  const t = getCopy(lang);
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `${t.auth.errUnauthorizedDomain} (${host})`;
  }
  if (msg.includes('auth/operation-not-allowed')) {
    return t.auth.errOperationNotAllowed;
  }
  if (msg.includes('auth/email-already-in-use')) {
    return lang === 'id'
      ? 'Email tersebut sudah terdaftar. Silakan masuk di tab Masuk.'
      : 'This email is already registered. Please sign in instead.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return lang === 'id'
      ? 'Email atau kata sandi tidak sesuai.'
      : 'Invalid email or password.';
  }
  if (msg.includes('auth/weak-password')) {
    return lang === 'id'
      ? 'Kata sandi terlalu lemah (minimal 6 karakter).'
      : 'Password is too weak (minimum 6 characters).';
  }
  return msg;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  lang,
  needsEmailVerification,
  needsProfileCompletion,
  defaultFullName = '',
  defaultEmail = '',
  onClose,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailRegister,
  onRefreshVerification,
  onResendVerification,
  onCompleteMemberProfile,
  onSwitchAccount,
  onGoAdminRegister,
}) => {
  const t = getCopy(lang);
  const [tab, setTab] = useState<'signin' | 'register' | 'admin'>('register');

  // Sign In fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Register fields (clean layout matching user reference)
  const [fullName, setFullName] = useState(defaultFullName);
  const [username, setUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [phone, setPhone] = useState('');
  const [institution, setInstitution] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    setFullName(defaultFullName);
  }, [defaultFullName]);

  if (!open) return null;

  const isOnboarding = needsEmailVerification || needsProfileCompletion;

  const handleGoogle = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onEmailSignIn(loginEmail.trim(), loginPassword);
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanName = fullName.trim();
    const cleanUser = username.trim();

    if (cleanName.length < 2) {
      setErrorMsg(
        lang === 'id'
          ? 'Nama lengkap minimal 2 karakter.'
          : 'Full name must be at least 2 characters.'
      );
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(cleanUser)) {
      setErrorMsg(t.auth.usernameHint);
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg(
        lang === 'id'
          ? 'Kata sandi minimal 6 karakter.'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    if (regPassword !== confirmPassword) {
      setErrorMsg(t.auth.passwordMismatch);
      return;
    }

    setBusy(true);
    try {
      await onEmailRegister({
        username: cleanUser,
        fullName: cleanName,
        email: regEmail.trim(),
        password: regPassword,
        phone: '',
        institution: '',
      });
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      const ok = await onRefreshVerification();
      if (!ok) {
        setErrorMsg(
          lang === 'id'
            ? 'Email Anda belum terverifikasi. Klik tautan di kotak masuk Anda terlebih dahulu.'
            : 'Your email is not verified yet. Please click the verification link in your inbox first.'
        );
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onResendVerification();
      setInfoMsg(t.auth.verifyResent);
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim())) {
      setErrorMsg(t.auth.usernameHint);
      return;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg(
        lang === 'id'
          ? 'Nama lengkap minimal 2 karakter.'
          : 'Full name must be at least 2 characters.'
      );
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      await onCompleteMemberProfile({
        username: username.trim(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        institution: institution.trim(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(mapAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const headingTitle = needsEmailVerification
    ? t.auth.verifyEmailTitle
    : needsProfileCompletion
    ? t.auth.registerTitle
    : tab === 'register'
    ? t.auth.registerTitle
    : tab === 'admin'
    ? t.auth.adminEnrollTab
    : t.auth.welcomeTitle;

  const headingDesc = needsEmailVerification
    ? t.auth.verifyEmailDesc
    : needsProfileCompletion
    ? t.auth.completeDesc
    : tab === 'register'
    ? t.auth.registerDesc
    : tab === 'admin'
    ? t.auth.adminPortalDesc
    : t.auth.welcomeDesc;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={headingTitle}
    >
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6 sm:p-8 space-y-5">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.actions.close}
          className="absolute top-4 right-4 p-2 rounded-md border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {!isOnboarding && (
          <div className="flex border-b border-[var(--border-hairline)] gap-5 text-xs font-medium pr-8">
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === 'register'
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {t.auth.registerTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signin');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === 'signin'
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {t.auth.signInTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('admin');
                setErrorMsg('');
                setInfoMsg('');
              }}
              className={`pb-2.5 border-b-2 transition-colors cursor-pointer ${
                tab === 'admin'
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              {t.auth.adminEnrollTab}
            </button>
          </div>
        )}

        <div className="text-center space-y-1.5 pt-1">
          <h2 className="font-display text-3xl font-semibold">{headingTitle}</h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
            {headingDesc}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
            {infoMsg}
          </div>
        )}

        {/* Email Verification State */}
        {needsEmailVerification && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center gap-2.5 text-xs">
              <MailCheck className="w-4 h-4 shrink-0 text-[var(--text-primary)]" />
              <span className="font-mono-tabular truncate">{defaultEmail}</span>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleCheckVerified}
              className="w-full py-3 px-4 rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.auth.iVerifiedBtn}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={handleResend}
                className="text-[var(--text-primary)] underline cursor-pointer"
              >
                {t.auth.resendVerifyBtn}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onSwitchAccount}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {t.auth.useAnotherAccount}
              </button>
            </div>
          </div>
        )}

        {/* Profile Completion State */}
        {!needsEmailVerification && needsProfileCompletion && (
          <form onSubmit={handleSubmitProfile} className="space-y-3.5">
            <div className="p-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <UserCheck className="w-4 h-4 shrink-0 text-[var(--text-primary)]" />
              <span className="truncate font-mono-tabular">{defaultEmail}</span>
            </div>

            <div className="relative flex items-center">
              <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.auth.fullName}
                aria-label={t.auth.fullName}
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="relative flex items-center">
              <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                pattern="^[a-zA-Z0-9_.-]+$"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                placeholder={t.auth.username}
                aria-label={t.auth.username}
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="tel"
                maxLength={32}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.auth.phone}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <input
                type="text"
                maxLength={140}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder={t.auth.institution}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 px-4 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? '...' : t.auth.completeProfile}
            </button>
          </form>
        )}

        {/* Register Tab (Clean single-column icon-prefixed inputs matching reference) */}
        {!isOnboarding && tab === 'register' && (
          <form onSubmit={handleEmailSignup} className="space-y-3.5">
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.auth.fullName}
                aria-label={t.auth.fullName}
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="relative flex items-center">
              <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                pattern="^[a-zA-Z0-9_.-]+$"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                placeholder={t.auth.username}
                aria-label={t.auth.username}
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder={t.auth.email}
                aria-label={t.auth.email}
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type={showRegPw ? 'text' : 'password'}
                required
                minLength={6}
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder={t.auth.password}
                aria-label={t.auth.password}
                className="w-full pl-10 pr-11 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <button
                type="button"
                onClick={() => setShowRegPw((p) => !p)}
                aria-label="Toggle password visibility"
                className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
              <input
                type={showRegPw ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.auth.confirmPassword}
                aria-label={t.auth.confirmPassword}
                className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>

            <div className="p-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] text-center leading-relaxed">
              {t.auth.registerSyncNote}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{busy ? '...' : t.auth.emailRegisterBtn}</span>
              {!busy && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        )}

        {/* Sign In Tab */}
        {!isOnboarding && tab === 'signin' && (
          <div className="space-y-4">
            <form onSubmit={handleEmailLogin} className="space-y-3.5">
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={t.auth.email}
                  aria-label={t.auth.email}
                  className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                <input
                  type={showLoginPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={t.auth.password}
                  aria-label={t.auth.password}
                  className="w-full pl-10 pr-11 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPw((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{busy ? '...' : t.auth.emailSignInBtn}</span>
                {!busy && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <div className="h-px flex-1 bg-[var(--border-hairline)]" />
              <span>{t.auth.orDivider}</span>
              <div className="h-px flex-1 bg-[var(--border-hairline)]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full py-2.5 px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              {t.auth.googleBtn}
            </button>
          </div>
        )}

        {/* Admin Tab */}
        {!isOnboarding && tab === 'admin' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2">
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
              className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors cursor-pointer"
            >
              {t.auth.startAdminVerify}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
