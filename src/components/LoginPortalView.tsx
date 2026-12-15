import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { hashMasterKeyPBKDF2 } from '../lib/adminCrypto';
import { Lang, Member } from '../types/library';
import { getCopy } from '../i18n/translations';

interface LoginPortalViewProps {
  mode: 'login' | 'admin-login';
  lang: Lang;
  user: User | null;
  isAdmin: boolean;
  member: Member | null;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (data: {
    username: string;
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchMode: (mode: 'login' | 'admin-login') => void;
  onGoAdminRegister: () => void;
  onGoAdminPortal: () => void;
  onGoCatalog: () => void;
  onSuperAdminClaimed: () => Promise<void>;
}

function mapPortalAuthError(err: unknown, lang: Lang): string {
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
      ? 'Email tersebut sudah terdaftar. Silakan masuk dengan kata sandi akun tersebut.'
      : 'This email is already registered. Please sign in with its password.';
  }
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return lang === 'id'
      ? 'Email atau kata sandi tidak sesuai.'
      : 'Invalid email or password.';
  }
  if (msg.includes('auth/weak-password')) {
    return lang === 'id'
      ? 'Kata sandi terlalu lemah (minimal 6 karakter).'
      : 'Password is too weak (minimum 6 characters).';
  }
  if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
    return lang === 'id'
      ? 'Aktivasi Super Admin ditolak karena akun Super Admin sudah pernah diklaim sebelumnya. Silakan masuk dengan akun admin atau ajukan pendaftaran 4 lapis.'
      : 'Super Admin activation was denied because a Super Admin lock has already been claimed.';
  }
  return msg;
}

export const LoginPortalView: React.FC<LoginPortalViewProps> = ({
  mode,
  lang,
  user,
  isAdmin,
  member,
  onEmailSignIn,
  onEmailRegister,
  onGoogleSignIn,
  onPasswordReset,
  onSignOut,
  onSwitchMode,
  onGoAdminRegister,
  onGoAdminPortal,
  onGoCatalog,
  onSuperAdminClaimed,
}) => {
  const t = getCopy(lang);
  const [memberTab, setMemberTab] = useState<'signin' | 'register'>('signin');
  const [adminTab, setAdminTab] = useState<'admin-signin' | 'super-bootstrap' | 'admin-4layer'>(
    'admin-signin'
  );

  // Member Sign In
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Member Register
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);

  // Admin Sign In
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPw, setShowAdminPw] = useState(false);

  // One-time Super Admin Bootstrap ('japi')
  const [superAdminClaimed, setSuperAdminClaimed] = useState<boolean | null>(null);
  const [claimedOwnerName, setClaimedOwnerName] = useState<string>('');
  const [japiName, setJapiName] = useState('japi');
  const [japiDept, setJapiDept] = useState('Kepala Perpustakaan');
  const [japiEmail, setJapiEmail] = useState('');
  const [japiPassword, setJapiPassword] = useState('');
  const [showJapiPw, setShowJapiPw] = useState(false);
  const [japiMasterKey, setJapiMasterKey] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    setErrorMsg('');
    setInfoMsg('');
  }, [mode, memberTab, adminTab]);

  useEffect(() => {
    if (!user) {
      setSuperAdminClaimed(null);
      setClaimedOwnerName('');
      return;
    }
    const checkLock = async () => {
      try {
        const lockSnap = await getDoc(doc(db, 'system', 'superAdminLock'));
        if (lockSnap.exists()) {
          setSuperAdminClaimed(true);
          const data = lockSnap.data() as { adminName?: string };
          setClaimedOwnerName(data.adminName || 'Super Admin');
        } else {
          setSuperAdminClaimed(false);
        }
      } catch {
        setSuperAdminClaimed(null);
      }
    };
    checkLock();
  }, [user, mode]);

  const handleMemberSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onEmailSignIn(loginEmail.trim(), loginPassword);
      onGoCatalog();
    } catch (err) {
      setErrorMsg(mapPortalAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleMemberRegister = async (e: React.FormEvent) => {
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
      });
      onGoCatalog();
    } catch (err) {
      setErrorMsg(mapPortalAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async (redirectToAdmin = false) => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onGoogleSignIn();
      if (!redirectToAdmin) {
        onGoCatalog();
      }
    } catch (err) {
      setErrorMsg(mapPortalAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (emailVal: string) => {
    setErrorMsg('');
    setInfoMsg('');
    const target = emailVal.trim();
    if (!target || !target.includes('@')) {
      setErrorMsg(
        lang === 'id'
          ? 'Masukkan alamat email Anda terlebih dahulu untuk mengirim tautan reset kata sandi.'
          : 'Please enter your email address first to send a password reset link.'
      );
      return;
    }
    setBusy(true);
    try {
      await onPasswordReset(target);
      setInfoMsg(
        lang === 'id'
          ? `Tautan atur ulang kata sandi telah dikirim ke ${target}. Periksa kotak masuk atau folder spam Anda.`
          : `Password reset link sent to ${target}. Check your inbox or spam folder.`
      );
    } catch (err) {
      setErrorMsg(mapPortalAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleAdminEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onEmailSignIn(adminEmail.trim(), adminPassword);
      const current = auth.currentUser;
      if (current) {
        const admSnap = await getDoc(doc(db, 'admins', current.uid));
        if (admSnap.exists()) {
          await onSuperAdminClaimed();
          onGoAdminPortal();
          return;
        }
      }
    } catch (err) {
      setErrorMsg(mapPortalAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  const handleActivateJapiSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanName = japiName.trim() || 'japi';
    const cleanDept = japiDept.trim() || 'Kepala Perpustakaan';
    const cleanMaster = japiMasterKey.trim();

    if (cleanName.length < 2) {
      setErrorMsg(
        lang === 'id'
          ? 'Nama Super Admin minimal 2 karakter.'
          : 'Super Admin name must be at least 2 characters.'
      );
      return;
    }
    if (cleanMaster.length < 12) {
      setErrorMsg(
        lang === 'id'
          ? 'Kunci Master Pendaftaran Admin minimal 12 karakter.'
          : 'Master key must be at least 12 characters.'
      );
      return;
    }

    setBusy(true);
    try {
      let activeUser = auth.currentUser;

      // If signed out, create account (or sign in if already registered with matching password)
      if (!activeUser) {
        const cleanEmail = japiEmail.trim();
        if (!cleanEmail || !cleanEmail.includes('@')) {
          throw new Error(
            lang === 'id' ? 'Masukkan alamat email yang valid.' : 'Enter a valid email address.'
          );
        }
        if (japiPassword.length < 6) {
          throw new Error(
            lang === 'id'
              ? 'Kata sandi akun minimal 6 karakter.'
              : 'Account password must be at least 6 characters.'
          );
        }

        try {
          const cred = await createUserWithEmailAndPassword(auth, cleanEmail, japiPassword);
          await updateProfile(cred.user, { displayName: cleanName });
          activeUser = cred.user;
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // Non-blocking
          }
        } catch (createErr) {
          const msg = createErr instanceof Error ? createErr.message : String(createErr);
          if (msg.includes('auth/email-already-in-use')) {
            const signedCred = await signInWithEmailAndPassword(auth, cleanEmail, japiPassword);
            activeUser = signedCred.user;
          } else {
            throw createErr;
          }
        }
      }

      if (!activeUser) {
        throw new Error('Authentication failed.');
      }

      const lockSnap = await getDoc(doc(db, 'system', 'superAdminLock'));
      if (lockSnap.exists()) {
        const existingData = lockSnap.data() as { uid?: string; adminName?: string };
        if (existingData.uid === activeUser.uid) {
          await onSuperAdminClaimed();
          onGoAdminPortal();
          return;
        }
        setSuperAdminClaimed(true);
        setClaimedOwnerName(existingData.adminName || 'Super Admin');
        throw new Error(
          lang === 'id'
            ? `Akun Super Admin sudah diklaim sebelumnya (${existingData.adminName || 'Super Admin'}). Silakan masuk lewat tab Masuk Admin atau daftar melalui Verifikasi 4 Lapis.`
            : `Super Admin was already claimed by ${existingData.adminName || 'Super Admin'}.`
        );
      }

      const hashed = await hashMasterKeyPBKDF2(cleanMaster);
      const batch = writeBatch(db);

      batch.set(doc(db, 'system', 'superAdminLock'), {
        uid: activeUser.uid,
        adminName: cleanName,
        claimed: true,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'admins', activeUser.uid), {
        uid: activeUser.uid,
        email: activeUser.email || '',
        fullName: cleanName,
        role: 'super_admin',
        department: cleanDept,
        approvedBy: activeUser.uid,
        clearanceId: 'BOOTSTRAP-SUPER-ADMIN',
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'system', 'adminEnrollmentConfig'), {
        keyHash: hashed.keyHash,
        salt: hashed.salt,
        iterations: hashed.iterations,
        updatedBy: activeUser.uid,
        updatedAt: serverTimestamp(),
      });

      // Ensure member card also exists so Super Admin can borrow/view member features seamlessly
      const memberSnap = await getDoc(doc(db, 'members', activeUser.uid));
      if (!memberSnap.exists()) {
        const cleanUsername =
          cleanName
            .toLowerCase()
            .replace(/[^a-z0-9_.-]/g, '')
            .slice(0, 24) || 'japi';
        batch.set(doc(db, 'members', activeUser.uid), {
          uid: activeUser.uid,
          username: cleanUsername.length >= 3 ? cleanUsername : `${cleanUsername}_adm`,
          memberCode: `AX-${new Date().getFullYear()}-${String(
            Math.floor(1000 + Math.random() * 9000)
          )}`,
          fullName: cleanName,
          email: activeUser.email || '',
          phone: '',
          institution: cleanDept,
          membershipTier: 'standard',
          status: 'active',
          preferredLang: lang,
          activeLoansCount: 0,
          totalBorrowedCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      try {
        const token = await activeUser.getIdToken();
        await fetch('/api/admin/enrollment/set-master-key', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ masterKey: cleanMaster }),
        });
      } catch {
        // Optional on static hosting
      }

      await onSuperAdminClaimed();
      onGoAdminPortal();
    } catch (err) {
      setErrorMsg(mapPortalAuthError(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Editorial Context Column */}
        <aside className="lg:col-span-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 sm:p-10 flex flex-col justify-between gap-10">
          <div className="space-y-5">
            <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.08] tracking-tight text-[var(--text-primary)]">
              {mode === 'login' ? t.portal.memberHeroTitle : t.portal.adminHeroTitle}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-md">
              {mode === 'login' ? t.portal.memberHeroDesc : t.portal.adminHeroDesc}
            </p>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-6 space-y-3.5 text-xs text-[var(--text-secondary)]">
            {mode === 'login' ? (
              <>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--text-primary)] mt-0.5" />
                  <span>{t.portal.memberNote1}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 shrink-0 text-[var(--text-primary)] mt-0.5" />
                  <span>{t.portal.memberNote2}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--text-primary)] mt-0.5" />
                  <span>{t.portal.adminNote1}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Crown className="w-4 h-4 shrink-0 text-[var(--text-primary)] mt-0.5" />
                  <span>{t.portal.adminNote2}</span>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Right Interactive Auth Form Column */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 sm:p-10 flex flex-col justify-between space-y-6">
          {mode === 'login' ? (
            <>
              <div className="space-y-6">
                {/* Segmented Tab Bar: Masuk Anggota | Daftar Anggota Baru */}
                <div className="inline-flex p-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <button
                    type="button"
                    onClick={() => setMemberTab('signin')}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      memberTab === 'signin'
                        ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.portal.tabMemberSignIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberTab('register')}
                    className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      memberTab === 'register'
                        ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.portal.tabMemberRegister}
                  </button>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 leading-relaxed">
                    {errorMsg}
                  </div>
                )}

                {infoMsg && (
                  <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                    {infoMsg}
                  </div>
                )}

                {user ? (
                  <div className="p-6 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
                    <div className="space-y-1">
                      <p className="text-xs text-[var(--text-muted)]">
                        {lang === 'id' ? 'Anda sedang masuk sebagai' : 'Currently signed in as'}
                      </p>
                      <p className="font-display text-2xl font-semibold">
                        {member?.fullName || user.displayName || user.email}
                      </p>
                      <p className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                        {user.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={onGoCatalog}
                        className="px-4 py-2.5 text-xs font-medium rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
                      >
                        {t.nav.catalog}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={onGoAdminPortal}
                          className="px-4 py-2.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                        >
                          {t.nav.admin}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="px-4 py-2.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {t.actions.signOut}
                      </button>
                    </div>
                  </div>
                ) : memberTab === 'signin' ? (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-3xl font-semibold">
                        {t.portal.memberSignInHeading}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {t.portal.memberSignInSub}
                      </p>
                    </div>

                    <form onSubmit={handleMemberSignIn} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          {t.auth.email}
                        </label>
                        <input
                          type="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="w-full px-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs font-medium text-[var(--text-secondary)]">
                            {lang === 'id' ? 'Kata Sandi' : 'Password'}
                          </label>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleForgotPassword(loginEmail)}
                            className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
                          >
                            {t.portal.forgotPassword}
                          </button>
                        </div>
                        <div className="relative flex items-center">
                          <input
                            type={showLoginPw ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder={
                              lang === 'id' ? 'Masukkan kata sandi' : 'Enter your password'
                            }
                            className="w-full pl-4 pr-11 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPw((p) => !p)}
                            aria-label="Toggle password visibility"
                            className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            {showLoginPw ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{busy ? '...' : t.auth.signInTab}</span>
                      </button>
                    </form>

                    <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                      <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                      <span>{t.portal.orContinueWith}</span>
                      <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleGoogle(false)}
                      className="w-full py-3 px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2.5 cursor-pointer"
                    >
                      <GoogleMark />
                      <span>{t.portal.continueGoogle}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-3xl font-semibold">
                        {t.auth.registerTitle}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {t.auth.registerDesc}
                      </p>
                    </div>

                    <form onSubmit={handleMemberRegister} className="space-y-3.5">
                      <div className="relative flex items-center">
                        <UserIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={120}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={t.auth.fullName}
                          className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                      </div>

                      <div className="relative flex items-center">
                        <UserIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={32}
                          pattern="^[a-zA-Z0-9_.-]+$"
                          value={username}
                          onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                          placeholder={t.auth.username}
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
                          className="w-full pl-10 pr-11 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPw((p) => !p)}
                          aria-label="Toggle password visibility"
                          className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {showRegPw ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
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
                          className="w-full pl-10 pr-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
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
                  </div>
                )}
              </div>

              {/* Bottom Admin Portal Switch Footer (matches screenshot!) */}
              <div className="border-t border-[var(--border-hairline)] pt-5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-secondary)]">{t.portal.librarianPrompt}</span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('admin-login')}
                  className="font-semibold text-[var(--text-primary)] hover:underline cursor-pointer"
                >
                  {t.portal.adminLoginLink}
                </button>
              </div>
            </>
          ) : (
            /* Admin Login Portal Mode */
            <>
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSwitchMode('login')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t.portal.backToMemberLogin}</span>
                  </button>
                </div>

                {/* Admin Portal Tabs */}
                <div className="inline-flex flex-wrap p-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] gap-1">
                  <button
                    type="button"
                    onClick={() => setAdminTab('admin-signin')}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      adminTab === 'admin-signin'
                        ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.portal.tabAdminSignIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('super-bootstrap')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      adminTab === 'super-bootstrap'
                        ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>{t.portal.tabSuperAdminJapi}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('admin-4layer')}
                    className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      adminTab === 'admin-4layer'
                        ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.portal.tabAdminVerify4Layer}
                  </button>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 leading-relaxed">
                    {errorMsg}
                  </div>
                )}

                {infoMsg && (
                  <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                    {infoMsg}
                  </div>
                )}

                {adminTab === 'admin-signin' && (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-3xl font-semibold">
                        {t.portal.adminSignInHeading}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {t.portal.adminSignInSub}
                      </p>
                    </div>

                    {user && isAdmin ? (
                      <div className="p-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 space-y-4">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            {lang === 'id'
                              ? 'Akses Administrator Terverifikasi'
                              : 'Administrator Access Verified'}
                          </p>
                          <p className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                            {user.email}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onGoAdminPortal}
                          className="w-full py-3 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <span>{t.nav.admin}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    ) : user && !isAdmin ? (
                      <div className="p-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4">
                        <div className="space-y-1">
                          <p className="text-xs text-[var(--text-muted)]">
                            {lang === 'id' ? 'Akun sedang masuk:' : 'Signed in account:'}{' '}
                            <span className="font-mono-tabular text-[var(--text-primary)]">
                              {user.email}
                            </span>
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            {superAdminClaimed === false
                              ? lang === 'id'
                                ? 'Akun ini belum menjadi admin, dan belum ada Super Admin yang diaktifkan. Anda dapat langsung mengaktifkan akun ini sebagai Super Admin (japi).'
                                : 'No Super Admin is active yet. You can activate this account as Super Admin (japi) now.'
                              : lang === 'id'
                              ? 'Akun ini belum terdaftar di direktori admin. Masuk dengan akun admin terdaftar atau ajukan pendaftaran lewat Verifikasi 4 Lapis.'
                              : 'This account is not in the admin directory. Sign in with another admin account or apply via 4-Layer Verification.'}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2.5">
                          {superAdminClaimed === false ? (
                            <button
                              type="button"
                              onClick={() => setAdminTab('super-bootstrap')}
                              className="px-4 py-2.5 text-xs font-medium rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Crown className="w-3.5 h-3.5" />
                              <span>{t.portal.tabSuperAdminJapi}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={onGoAdminRegister}
                              className="px-4 py-2.5 text-xs font-medium rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
                            >
                              {t.auth.startAdminVerify}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={onSignOut}
                            className="px-4 py-2.5 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                          >
                            {t.auth.useAnotherAccount}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <form onSubmit={handleAdminEmailSignIn} className="space-y-4">
                          <div>
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                              {lang === 'id' ? 'Email Administrator' : 'Administrator Email'}
                            </label>
                            <input
                              type="email"
                              required
                              value={adminEmail}
                              onChange={(e) => setAdminEmail(e.target.value)}
                              placeholder="admin@perpustakaan.id"
                              className="w-full px-4 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                                {lang === 'id' ? 'Kata Sandi' : 'Password'}
                              </label>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleForgotPassword(adminEmail)}
                                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
                              >
                                {t.portal.forgotPassword}
                              </button>
                            </div>
                            <div className="relative flex items-center">
                              <input
                                type={showAdminPw ? 'text' : 'password'}
                                required
                                minLength={6}
                                value={adminPassword}
                                onChange={(e) => setAdminPassword(e.target.value)}
                                placeholder={
                                  lang === 'id' ? 'Masukkan kata sandi' : 'Enter your password'
                                }
                                className="w-full pl-4 pr-11 py-3 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowAdminPw((p) => !p)}
                                aria-label="Toggle password visibility"
                                className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                {showAdminPw ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={busy}
                            className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <LogIn className="w-4 h-4" />
                            <span>{busy ? '...' : t.portal.adminSignInBtn}</span>
                          </button>
                        </form>

                        <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                          <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                          <span>{t.portal.orContinueWith}</span>
                          <div className="h-px flex-1 bg-[var(--border-hairline)]" />
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleGoogle(true)}
                          className="w-full py-3 px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2.5 cursor-pointer"
                        >
                          <GoogleMark />
                          <span>{t.portal.continueGoogle}</span>
                        </button>

                        <div className="p-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--text-secondary)]">
                            {lang === 'id'
                              ? 'Belum punya akun Super Admin pertama?'
                              : 'Need to set up the first Super Admin?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setAdminTab('super-bootstrap')}
                            className="font-semibold text-[var(--text-primary)] underline cursor-pointer"
                          >
                            {t.portal.tabSuperAdminJapi}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {adminTab === 'super-bootstrap' && (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-3xl font-semibold">
                        {lang === 'id'
                          ? 'Aktivasi Akun Super Admin (japi)'
                          : 'Activate Super Admin Account (japi)'}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {lang === 'id'
                          ? 'Gunakan formulir satu kali ini untuk membuat atau mengklaim akun Super Admin utama. Setelah diaktifkan, klaim awal akan terkunci secara permanen.'
                          : 'Use this one-time setup to create or claim the primary Super Admin account. Once activated, initial bootstrap locks permanently.'}
                      </p>
                    </div>

                    {superAdminClaimed === true ? (
                      <div className="p-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-3 text-xs">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {lang === 'id'
                            ? `Super Admin telah diklaim (${claimedOwnerName})`
                            : `Super Admin already claimed (${claimedOwnerName})`}
                        </p>
                        <p className="text-[var(--text-secondary)] leading-relaxed">
                          {lang === 'id'
                            ? 'Untuk alasan keamanan, aktivasi Super Admin awal sudah terkunci. Masuk dengan akun admin di tab Masuk Admin atau daftar lewat Verifikasi 4 Lapis.'
                            : 'Initial Super Admin bootstrap is permanently locked. Please sign in or apply via 4-Layer Verification.'}
                        </p>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setAdminTab('admin-signin')}
                            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] cursor-pointer"
                          >
                            {t.portal.tabAdminSignIn}
                          </button>
                          <button
                            type="button"
                            onClick={onGoAdminRegister}
                            className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] cursor-pointer"
                          >
                            {t.portal.tabAdminVerify4Layer}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleActivateJapiSuperAdmin} className="space-y-3.5">
                        {user && (
                          <div className="p-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono-tabular truncate">{user.email}</span>
                            <button
                              type="button"
                              onClick={onSignOut}
                              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline shrink-0 cursor-pointer"
                            >
                              {t.auth.useAnotherAccount}
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                              {lang === 'id' ? 'Nama Super Admin' : 'Super Admin Name'}
                            </label>
                            <input
                              type="text"
                              required
                              minLength={2}
                              maxLength={64}
                              value={japiName}
                              onChange={(e) => setJapiName(e.target.value)}
                              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                              {t.adminRegister.departmentLabel}
                            </label>
                            <input
                              type="text"
                              required
                              minLength={2}
                              maxLength={120}
                              value={japiDept}
                              onChange={(e) => setJapiDept(e.target.value)}
                              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                            />
                          </div>
                        </div>

                        {!user && (
                          <>
                            <div>
                              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                                {lang === 'id' ? 'Email Akun Super Admin' : 'Super Admin Email'}
                              </label>
                              <input
                                type="email"
                                required
                                value={japiEmail}
                                onChange={(e) => setJapiEmail(e.target.value)}
                                placeholder="japi@email.com"
                                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                                {t.auth.password}
                              </label>
                              <div className="relative flex items-center">
                                <input
                                  type={showJapiPw ? 'text' : 'password'}
                                  required
                                  minLength={6}
                                  value={japiPassword}
                                  onChange={(e) => setJapiPassword(e.target.value)}
                                  placeholder={
                                    lang === 'id'
                                      ? 'Minimal 6 karakter'
                                      : 'Minimum 6 characters'
                                  }
                                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowJapiPw((p) => !p)}
                                  aria-label="Toggle password visibility"
                                  className="absolute right-3 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  {showJapiPw ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </>
                        )}

                        <div>
                          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                            {lang === 'id'
                              ? 'Kunci Master Pendaftaran Admin (min. 12 karakter)'
                              : 'Admin Enrollment Master Key (min. 12 chars)'}
                          </label>
                          <div className="relative flex items-center">
                            <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
                            <input
                              type="password"
                              required
                              minLength={12}
                              maxLength={128}
                              value={japiMasterKey}
                              onChange={(e) => setJapiMasterKey(e.target.value)}
                              placeholder="min. 12 karakter rahasia..."
                              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                            />
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-1">
                            {lang === 'id'
                              ? 'Simpan kunci ini untuk menyaring pendaftar pustakawan baru di Portal Daftar Admin.'
                              : 'Keep this key private for verifying future librarian applicants.'}
                          </p>
                        </div>

                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Crown className="w-4 h-4" />
                          <span>
                            {busy
                              ? '...'
                              : lang === 'id'
                              ? `Aktifkan & Masuk Super Admin (${japiName.trim() || 'japi'})`
                              : `Activate & Enter Super Admin (${japiName.trim() || 'japi'})`}
                          </span>
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {adminTab === 'admin-4layer' && (
                  <div className="space-y-4">
                    <div>
                      <h2 className="font-display text-3xl font-semibold">
                        {t.adminRegister.title}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {t.adminRegister.subtitle}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2 text-xs text-[var(--text-secondary)]">
                      <p>1. {t.adminRegister.layer1}</p>
                      <p>2. {t.adminRegister.layer2}</p>
                      <p>3. {t.adminRegister.layer3}</p>
                      <p>4. {t.adminRegister.layer4}</p>
                    </div>
                    <button
                      type="button"
                      onClick={onGoAdminRegister}
                      className="w-full py-3.5 px-5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{t.auth.startAdminVerify}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-secondary)]">
                  {lang === 'id' ? 'Masuk sebagai pemustaka?' : 'Signing in as a member?'}
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('login')}
                  className="font-semibold text-[var(--text-primary)] hover:underline cursor-pointer"
                >
                  {t.portal.tabMemberSignIn}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
