import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  generateBase32Secret,
  hashMasterKeyPBKDF2,
  sha256Hex,
  verifyMasterKeyPBKDF2,
  verifyTotpWebCrypto,
} from '../lib/adminCrypto';
import { AdminApplication, Lang } from '../types/library';
import { getCopy } from '../i18n/translations';

interface AdminRegisterViewProps {
  lang: Lang;
  user: User | null;
  isAdmin: boolean;
  onOpenAuth: () => void;
  onGoAdminPortal: () => void;
  onSuperAdminClaimed: () => void;
}

interface ChallengePayload {
  mode: 'server' | 'webcrypto';
  challengeId: string;
  totpSecret: string;
  otpauthUri: string;
  matrixSeed: string;
  empPrefix: string;
  challengeHashPreview: string;
  expiresAt: number;
}

export const AdminRegisterView: React.FC<AdminRegisterViewProps> = ({
  lang,
  user,
  isAdmin,
  onOpenAuth,
  onGoAdminPortal,
  onSuperAdminClaimed,
}) => {
  const t = getCopy(lang);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [existingApp, setExistingApp] = useState<AdminApplication | null>(null);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [superAdminClaimed, setSuperAdminClaimed] = useState<boolean | null>(null);

  // One-time Super Admin Bootstrap ('japi')
  const [bootstrapName, setBootstrapName] = useState('japi');
  const [bootstrapDept, setBootstrapDept] = useState('Kepala Perpustakaan');
  const [bootstrapMasterKey, setBootstrapMasterKey] = useState('');

  // Layer 2 inputs
  const [masterKey, setMasterKey] = useState('');
  const [employeeId, setEmployeeId] = useState('');

  // Layer 3 state
  const [challenge, setChallenge] = useState<ChallengePayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [securityToken, setSecurityToken] = useState('');
  const [clearanceSignature, setClearanceSignature] = useState('');

  // Layer 4 dossier
  const [fullName, setFullName] = useState(user?.displayName || '');
  const [department, setDepartment] = useState('');
  const [supervisorEmail, setSupervisorEmail] = useState('');
  const [justification, setJustification] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    setFullName(user.displayName || '');

    const loadStatus = async () => {
      let configured = false;
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/enrollment/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = await res.json();
          configured = Boolean(data.configured);
        }
      } catch {
        // Express backend unavailable (e.g. static hosting)
      }

      try {
        const [lockSnap, cfgSnap, appSnap] = await Promise.all([
          getDoc(doc(db, 'system', 'superAdminLock')),
          getDoc(doc(db, 'system', 'adminEnrollmentConfig')),
          getDoc(doc(db, 'adminApplications', user.uid)),
        ]);
        setSuperAdminClaimed(lockSnap.exists());
        if (cfgSnap.exists()) {
          configured = true;
        }
        setKeyConfigured(configured);
        if (appSnap.exists()) {
          setExistingApp(appSnap.data() as AdminApplication);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `adminApplications/${user.uid}`);
      }
    };

    loadStatus();
  }, [user]);

  if (isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-8 space-y-4">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-sm font-semibold">
            <CheckCircle2 className="w-5 h-5" />
            <span>{t.adminRegister.approvedTitle}</span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">{t.adminRegister.approvedDesc}</p>
          <button
            type="button"
            onClick={onGoAdminPortal}
            className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] cursor-pointer"
          >
            {t.nav.admin}
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-10 text-center space-y-4">
          <Lock className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <h1 className="font-display text-3xl font-semibold">{t.adminRegister.title}</h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {t.adminRegister.subtitle}
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] cursor-pointer"
          >
            {t.actions.signIn}
          </button>
        </div>
      </div>
    );
  }

  // One-time Super Admin Bootstrap Claim (e.g. "japi") when no superAdminLock exists yet
  const handleClaimSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bootstrapMasterKey.trim().length < 12) {
      setErrorMsg(
        lang === 'id'
          ? 'Kunci Master Pendaftaran Admin minimal 12 karakter.'
          : 'Institutional Master Key must be at least 12 characters.'
      );
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      const cleanName = bootstrapName.trim();
      const hashed = await hashMasterKeyPBKDF2(bootstrapMasterKey.trim());
      const batch = writeBatch(db);
      batch.set(doc(db, 'system', 'superAdminLock'), {
        uid: user.uid,
        adminName: cleanName,
        claimed: true,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: user.email || '',
        fullName: cleanName,
        role: 'super_admin',
        department: bootstrapDept.trim() || 'Super Admin',
        approvedBy: user.uid,
        clearanceId: 'BOOTSTRAP-SUPER-ADMIN',
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'system', 'adminEnrollmentConfig'), {
        keyHash: hashed.keyHash,
        salt: hashed.salt,
        iterations: hashed.iterations,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      // Sync to Express server if running
      try {
        const token = await user.getIdToken();
        await fetch('/api/admin/enrollment/set-master-key', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ masterKey: bootstrapMasterKey.trim() }),
        });
      } catch {
        // optional when running static hosting
      }

      onSuperAdminClaimed();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system/superAdminLock');
    } finally {
      setBusy(false);
    }
  };

  if (superAdminClaimed === false) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="border-b border-[var(--border-hairline)] pb-5 space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
            <Crown className="w-4 h-4" />
            <span>Initial Super Admin Setup</span>
          </div>
          <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)]">
            {lang === 'id'
              ? 'Aktivasi Akun Super Admin Pertama'
              : 'Activate Primary Super Admin Account'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {lang === 'id'
              ? 'Belum ada Super Admin yang diklaim. Aktivasi ini hanya dapat dilakukan satu kali oleh pemilik sistem dan otomatis mengunci setelah selesai.'
              : 'No Super Admin has been claimed yet. This one-time setup locks permanently once activated.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleClaimSuperAdmin}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-4"
        >
          <div className="p-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono-tabular">
            {user.email}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'id' ? 'Nama Akun Super Admin' : 'Super Admin Name'} *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={bootstrapName}
              onChange={(e) => setBootstrapName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {t.adminRegister.departmentLabel} *
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={bootstrapDept}
              onChange={(e) => setBootstrapDept(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {lang === 'id'
                ? 'Buat Kunci Master Pendaftaran Admin (min. 12 karakter)'
                : 'Create Admin Enrollment Master Key (min. 12 chars)'}{' '}
              *
            </label>
            <input
              type="password"
              required
              minLength={12}
              maxLength={128}
              value={bootstrapMasterKey}
              onChange={(e) => setBootstrapMasterKey(e.target.value)}
              placeholder="min. 12 karakter..."
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              {lang === 'id'
                ? 'Kunci ini digunakan untuk memverifikasi calon admin baru di masa mendatang.'
                : 'This key will be required for future librarian admin applicants during Layer 2 verification.'}
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 px-5 text-sm font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {busy
              ? '...'
              : lang === 'id'
              ? `Aktifkan Super Admin (${bootstrapName || 'japi'})`
              : `Activate Super Admin (${bootstrapName || 'japi'})`}
          </button>
        </form>
      </div>
    );
  }

  if (existingApp) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-8 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ShieldCheck className="w-5 h-5" />
            <span>
              {existingApp.status === 'pending_review'
                ? t.adminRegister.pendingTitle
                : existingApp.status === 'approved'
                ? t.adminRegister.approvedTitle
                : t.adminRegister.rejectedTitle}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {existingApp.status === 'pending_review'
              ? t.adminRegister.pendingDesc
              : existingApp.status === 'approved'
              ? t.adminRegister.approvedDesc
              : t.adminRegister.rejectedDesc}
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border-hairline)] text-xs">
            <div>
              <dt className="text-[var(--text-muted)]">{t.adminRegister.employeeIdLabel}</dt>
              <dd className="font-mono-tabular mt-0.5 font-medium">{existingApp.employeeId}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{t.adminRegister.departmentLabel}</dt>
              <dd className="mt-0.5 font-medium">{existingApp.department}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[var(--text-muted)]">Clearance Signature</dt>
              <dd className="font-mono-tabular mt-0.5 break-all text-[11px]">
                {existingApp.clearanceSignature}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    );
  }

  const handleRequestChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      // Try Express server verification first
      let usedServer = false;
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/enrollment/challenge', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ masterKey, employeeId }),
        });
        if (res.headers.get('content-type')?.includes('application/json')) {
          usedServer = true;
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Challenge failed.');
          }
          setChallenge({ ...data, mode: 'server' } as ChallengePayload);
          setStep(3);
          return;
        }
      } catch (serverErr) {
        if (usedServer) throw serverErr;
      }

      // Static hosting fallback: verify PBKDF2 hash stored in Firestore /system/adminEnrollmentConfig
      const cfgSnap = await getDoc(doc(db, 'system', 'adminEnrollmentConfig'));
      if (!cfgSnap.exists()) {
        throw new Error(t.adminRegister.unconfiguredWarning);
      }
      const cfg = cfgSnap.data() as { keyHash: string; salt: string; iterations: number };
      const valid = await verifyMasterKeyPBKDF2(
        masterKey.trim(),
        cfg.keyHash,
        cfg.salt,
        cfg.iterations
      );
      if (!valid) {
        throw new Error(
          lang === 'id'
            ? 'Kunci otorisasi master institusi tidak valid.'
            : 'Institutional master authorization key is invalid.'
        );
      }

      const challengeId = toRandomHex(16);
      const totpSecret = generateBase32Secret(20);
      const matrixSeed = toRandomHex(4).toUpperCase();
      const empPrefix =
        employeeId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'LIBR';
      const challengeHashPreview = await sha256Hex(`${challengeId}:${matrixSeed}:${empPrefix}`);
      const issuer = encodeURIComponent('Aksara Library Admin');
      const account = encodeURIComponent(user.email || '');

      setChallenge({
        mode: 'webcrypto',
        challengeId,
        totpSecret,
        otpauthUri: `otpauth://totp/${issuer}:${account}?secret=${totpSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`,
        matrixSeed,
        empPrefix,
        challengeHashPreview,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });
      setStep(3);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  function toRandomHex(bytesLen: number): string {
    const arr = crypto.getRandomValues(new Uint8Array(bytesLen));
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  const handleVerifyLayer3 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setErrorMsg('');
    setBusy(true);
    try {
      if (challenge.mode === 'server') {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/enrollment/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            challengeId: challenge.challengeId,
            totpCode,
            securityToken,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || '2FA verification failed.');
        }
        setClearanceSignature(data.clearanceSignature);
        setStep(4);
        return;
      }

      if (Date.now() > challenge.expiresAt) {
        throw new Error('Challenge expired. Please restart verification.');
      }
      const totpOk = await verifyTotpWebCrypto(challenge.totpSecret, totpCode);
      if (!totpOk) {
        throw new Error(
          lang === 'id'
            ? 'Kode 6-digit autentikator (TOTP) tidak valid.'
            : 'Invalid 6-digit authenticator code (TOTP).'
        );
      }
      const expectedToken = `${challenge.empPrefix}-${challenge.challengeHashPreview
        .slice(0, 6)
        .toUpperCase()}`;
      if (securityToken.trim().toUpperCase() !== expectedToken) {
        throw new Error(
          lang === 'id'
            ? 'Token konfirmasi matriks kriptografis tidak sesuai.'
            : 'Cryptographic matrix confirmation token mismatch.'
        );
      }
      const sig = await sha256Hex(`${user.uid}:${user.email}:${challenge.challengeId}:${Date.now()}`);
      setClearanceSignature(sig);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge || !clearanceSignature) return;
    setErrorMsg('');
    setBusy(true);
    const path = `adminApplications/${user.uid}`;
    try {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email: user.email || '',
        fullName: fullName.trim(),
        department: department.trim(),
        employeeId: employeeId.trim(),
        supervisorEmail: supervisorEmail.trim(),
        justification: justification.trim(),
        clearanceSignature,
        challengeId: challenge.challengeId,
        totpVerified: true,
        masterKeyVerified: true,
        status: 'pending_review',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'adminApplications', user.uid), payload);
      setExistingApp(payload as unknown as AdminApplication);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setBusy(false);
    }
  };

  const expectedMatrixToken = challenge
    ? `${challenge.empPrefix}-${challenge.challengeHashPreview.slice(0, 6).toUpperCase()}`
    : '';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[var(--border-hairline)] pb-6 space-y-2">
        <p className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
          Zero-Trust Admin Gate
        </p>
        <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)]">
          {t.adminRegister.title}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
          {t.adminRegister.subtitle}
        </p>
      </div>

      {/* 4-Layer Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {[
          { num: 1, label: t.adminRegister.layer1 },
          { num: 2, label: t.adminRegister.layer2 },
          { num: 3, label: t.adminRegister.layer3 },
          { num: 4, label: t.adminRegister.layer4 },
        ].map((item) => {
          const done = step > item.num || (item.num === 1 && Boolean(user.emailVerified));
          const active = step === item.num;
          return (
            <div
              key={item.num}
              className={`p-3.5 rounded-md border text-xs ${
                active
                  ? 'border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                  : done
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
              }`}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {keyConfigured === false && (
        <div className="p-4 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
          {t.adminRegister.unconfiguredWarning}
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400">
          {errorMsg}
        </div>
      )}

      {/* Layer 1 */}
      {step === 1 && (
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5">
          <h2 className="font-display text-2xl font-semibold">{t.adminRegister.layer1}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
              <p className="text-[var(--text-muted)]">Email</p>
              <p className="font-mono-tabular font-medium mt-1">{user.email}</p>
            </div>
            <div className="p-3.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
              <p className="text-[var(--text-muted)]">UID</p>
              <p className="font-mono-tabular font-medium mt-1 truncate">{user.uid}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStep(2)}
            className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            {lang === 'id' ? 'Lanjut ke Lapis 2' : 'Proceed to Layer 2'}
          </button>
        </div>
      )}

      {/* Layer 2 */}
      {step === 2 && (
        <form
          onSubmit={handleRequestChallenge}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5" />
            <h2 className="font-display text-2xl font-semibold">{t.adminRegister.layer2}</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {t.adminRegister.employeeIdLabel} *
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={64}
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              placeholder="NIP-LIB-2026-01"
              className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {t.adminRegister.masterKeyLabel} *
            </label>
            <input
              type="password"
              required
              minLength={12}
              value={masterKey}
              onChange={(e) => setMasterKey(e.target.value)}
              placeholder={t.adminRegister.masterKeyPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {busy ? '...' : t.adminRegister.requestChallengeBtn}
          </button>
        </form>
      )}

      {/* Layer 3 */}
      {step === 3 && challenge && (
        <form
          onSubmit={handleVerifyLayer3}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6"
        >
          <h2 className="font-display text-2xl font-semibold">{t.adminRegister.layer3}</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-2">
              <h3 className="text-xs font-semibold">{t.adminRegister.totpSetupTitle}</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {t.adminRegister.totpSetupDesc}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] pt-1">
                {t.adminRegister.totpSecretLabel}
              </p>
              <p className="font-mono-tabular text-xs font-semibold break-all p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] select-all">
                {challenge.totpSecret}
              </p>
            </div>

            <div className="p-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-2">
              <h3 className="text-xs font-semibold">{t.adminRegister.securityMatrixTitle}</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {t.adminRegister.securityMatrixDesc}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] pt-1">
                {t.adminRegister.expectedFormulaLabel}
              </p>
              <p className="font-mono-tabular text-xs font-semibold p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] select-all">
                {expectedMatrixToken}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.adminRegister.totpInputLabel} *
              </label>
              <input
                type="text"
                required
                pattern="\d{6}"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.adminRegister.matrixInputLabel} *
              </label>
              <input
                type="text"
                required
                value={securityToken}
                onChange={(e) => setSecurityToken(e.target.value)}
                placeholder={expectedMatrixToken}
                className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {busy ? '...' : t.adminRegister.verifyLayer3Btn}
          </button>
        </form>
      )}

      {/* Layer 4 */}
      {step === 4 && (
        <form
          onSubmit={handleSubmitDossier}
          className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-display text-2xl font-semibold">{t.adminRegister.layer4}</h2>

          <div className="p-3 rounded border border-emerald-500/30 bg-emerald-500/10 text-xs font-mono-tabular break-all text-emerald-700 dark:text-emerald-300">
            Clearance Signature: {clearanceSignature}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.adminRegister.fullNameLabel} *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.adminRegister.departmentLabel} *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.adminRegister.supervisorEmailLabel} *
              </label>
              <input
                type="email"
                required
                maxLength={160}
                value={supervisorEmail}
                onChange={(e) => setSupervisorEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t.adminRegister.justificationLabel} *
              </label>
              <textarea
                required
                minLength={20}
                maxLength={800}
                rows={4}
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {busy ? '...' : t.adminRegister.submitDossierBtn}
          </button>
        </form>
      )}
    </div>
  );
};
