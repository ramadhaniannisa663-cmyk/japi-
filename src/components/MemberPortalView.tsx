import React, { useEffect, useState } from 'react';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { Lang, Member } from '../types/library';
import { getCopy } from '../i18n/translations';

interface MemberPortalViewProps {
  lang: Lang;
  isSignedIn: boolean;
  emailVerified: boolean;
  member: Member | null;
  onUpdateProfile: (data: {
    username: string;
    fullName: string;
    phone: string;
    institution: string;
    preferredLang: Lang;
  }) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onOpenAuth: () => void;
}

export const MemberPortalView: React.FC<MemberPortalViewProps> = ({
  lang,
  isSignedIn,
  emailVerified,
  member,
  onUpdateProfile,
  onResendVerification,
  onRefreshVerification,
  onOpenAuth,
}) => {
  const t = getCopy(lang);
  const [verifyNotice, setVerifyNotice] = useState('');
  const [username, setUsername] = useState(member?.username || '');
  const [fullName, setFullName] = useState(member?.fullName || '');
  const [phone, setPhone] = useState(member?.phone || '');
  const [institution, setInstitution] = useState(member?.institution || '');
  const [preferredLang, setPreferredLang] = useState<Lang>(member?.preferredLang || lang);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (member) {
      setUsername(member.username || '');
      setFullName(member.fullName);
      setPhone(member.phone);
      setInstitution(member.institution);
      setPreferredLang(member.preferredLang);
    }
  }, [member]);

  if (!isSignedIn || !member) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-10 text-center space-y-4">
          <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {t.memberPortal.title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {t.memberPortal.subtitle}
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-2 px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            {t.actions.signIn}
          </button>
        </div>
      </div>
    );
  }

  const tierMap = {
    standard: t.memberPortal.tierStandard,
    researcher: t.memberPortal.tierResearcher,
    faculty: t.memberPortal.tierFaculty,
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaved(false);
    setSaving(true);
    try {
      await onUpdateProfile({
        username: username.trim(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        institution: institution.trim(),
        preferredLang,
      });
      setSaved(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-[var(--border-hairline)] pb-6">
        <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)]">
          {t.memberPortal.title}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">{t.memberPortal.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Digital Library Card */}
        <div className="lg:col-span-5">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[#081326] text-slate-100 p-7 space-y-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono-tabular tracking-widest uppercase text-slate-400">
                  {t.brand} · {t.memberPortal.cardTitle}
                </p>
                <h2 className="font-display text-3xl font-semibold mt-1">{member.fullName}</h2>
                {member.username && (
                  <p className="font-mono-tabular text-xs text-slate-300 mt-0.5">@{member.username}</p>
                )}
                <p className="text-xs text-slate-400 mt-0.5 truncate">{member.email}</p>
              </div>
              <span
                className={`text-xs font-medium px-2.5 py-1 rounded border ${
                  member.status === 'active'
                    ? 'border-emerald-400/30 text-emerald-300 bg-emerald-500/10'
                    : 'border-red-400/30 text-red-300 bg-red-500/10'
                }`}
              >
                {member.status === 'active'
                  ? t.memberPortal.activeStatus
                  : t.memberPortal.suspendedStatus}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-6 border-t border-white/15 text-xs">
              <div>
                <p className="text-slate-400">{t.memberPortal.memberCode}</p>
                <p className="font-mono-tabular text-sm font-semibold mt-1">{member.memberCode}</p>
              </div>
              <div>
                <p className="text-slate-400">{t.memberPortal.tier}</p>
                <p className="text-sm font-semibold mt-1">{tierMap[member.membershipTier]}</p>
              </div>
              <div>
                <p className="text-slate-400">{t.memberPortal.activeLoans}</p>
                <p className="font-mono-tabular text-xl font-semibold mt-1">
                  {member.activeLoansCount}
                </p>
              </div>
              <div>
                <p className="text-slate-400">{t.memberPortal.totalBorrowed}</p>
                <p className="font-mono-tabular text-xl font-semibold mt-1">
                  {member.totalBorrowedCount}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                <MailCheck className="w-4 h-4" />
                <span>
                  {lang === 'id' ? 'Status Verifikasi Email' : 'Email Verification Status'}
                </span>
              </span>
              <span
                className={`font-medium ${
                  emailVerified
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {emailVerified
                  ? lang === 'id'
                    ? 'Terverifikasi'
                    : 'Verified'
                  : lang === 'id'
                  ? 'Belum Diverifikasi'
                  : 'Pending Verification'}
              </span>
            </div>

            {verifyNotice && (
              <p className="text-[var(--text-secondary)]">{verifyNotice}</p>
            )}

            {!emailVerified && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await onResendVerification();
                    setVerifyNotice(t.auth.verifyResent);
                  }}
                  className="px-3 py-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] font-medium cursor-pointer"
                >
                  {t.auth.resendVerifyBtn}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onRefreshVerification();
                    setVerifyNotice(
                      ok
                        ? lang === 'id'
                          ? 'Email berhasil diverifikasi.'
                          : 'Email verified.'
                        : lang === 'id'
                        ? 'Belum terdeteksi terverifikasi. Periksa tautan di kotak masuk.'
                        : 'Not verified yet. Please check your inbox link.'
                    );
                  }}
                  className="px-3 py-1.5 rounded bg-[var(--accent-bg)] text-[var(--accent-fg)] font-medium cursor-pointer"
                >
                  {t.auth.iVerifiedBtn}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Profile Edit Form */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSave}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5"
          >
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              {t.memberPortal.profileForm}
            </h2>

            {err && (
              <p className="text-xs text-red-600 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-3 py-2">
                {err}
              </p>
            )}
            {saved && (
              <p className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded px-3 py-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.memberPortal.savedSuccess}</span>
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t.auth.username}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="^[a-zA-Z0-9_.-]+$"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t.auth.fullName}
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
                  {t.auth.phone}
                </label>
                <input
                  type="tel"
                  maxLength={32}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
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
                  className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {lang === 'id' ? 'Bahasa Pilihan' : 'Preferred Language'}
                </label>
                <select
                  value={preferredLang}
                  onChange={(e) => setPreferredLang(e.target.value as Lang)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                >
                  <option value="id">Bahasa Indonesia</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving ? '...' : t.actions.save}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
