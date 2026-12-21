import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ShieldCheck, Trash2 } from 'lucide-react';
import { Lang, Member } from '../types/library';
import { getCopy } from '../i18n/translations';
import { ProfileAvatar, resizeAvatarFile } from './ProfileAvatar';
import { AccountSecuritySection, EmailChangeResult } from './AccountSecuritySection';
import { DeleteAccountSection } from './DeleteAccountSection';

interface MemberPortalViewProps {
  lang: Lang;
  isSignedIn: boolean;
  isAdmin: boolean;
  hasPasswordProvider: boolean;
  member: Member | null;
  onUpdateProfile: (data: {
    username: string;
    fullName: string;
    phone: string;
    institution: string;
    preferredLang: Lang;
    avatarUrl?: string;
  }) => Promise<void>;
  onChangeEmail: (newEmail: string, currentPassword?: string) => Promise<EmailChangeResult>;
  onChangePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  onDeleteAccount: (currentPassword?: string) => Promise<void>;
  onOpenAuth: () => void;
  onOpenAdminPortal: () => void;
}

export const MemberPortalView: React.FC<MemberPortalViewProps> = ({
  lang,
  isSignedIn,
  isAdmin,
  hasPasswordProvider,
  member,
  onUpdateProfile,
  onChangeEmail,
  onChangePassword,
  onDeleteAccount,
  onOpenAuth,
  onOpenAdminPortal,
}) => {
  const t = getCopy(lang);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState(member?.username || '');
  const [fullName, setFullName] = useState(member?.fullName || '');
  const [phone, setPhone] = useState(member?.phone || '');
  const [institution, setInstitution] = useState(member?.institution || '');
  const [preferredLang, setPreferredLang] = useState<Lang>(member?.preferredLang || lang);
  const [avatarUrl, setAvatarUrl] = useState(member?.avatarUrl || '');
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
      setAvatarUrl(member.avatarUrl || '');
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

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setSaved(false);
    try {
      const resized = await resizeAvatarFile(file, 160);
      setAvatarUrl(resized);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to process image.');
    } finally {
      e.target.value = '';
    }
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
        avatarUrl,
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)]">
            {t.memberPortal.title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">{t.memberPortal.subtitle}</p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdminPortal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{t.nav.admin}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Digital Library Card */}
        <div className="lg:col-span-5">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[#081326] text-slate-100 p-7 space-y-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <ProfileAvatar
                  name={fullName || member.fullName}
                  avatarUrl={avatarUrl}
                  size="lg"
                  className="border-white/25"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-mono-tabular tracking-widest uppercase text-slate-400">
                    {t.brand} · {t.memberPortal.cardTitle}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-1 truncate">
                    {fullName || member.fullName}
                  </h2>
                  {(username || member.username) && (
                    <p className="font-mono-tabular text-xs text-slate-300 mt-0.5 truncate">
                      @{username || member.username}
                    </p>
                  )}
                </div>
              </div>
              <span
                className={`text-xs font-medium px-2.5 py-1 rounded border shrink-0 ${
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
                  {member.activeLoansCount} <span className="text-sm font-normal text-slate-400">/ 3</span>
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
        </div>

        {/* Profile Edit Form & Delete Account */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleSave}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6"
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

            {/* Avatar Photo Uploader */}
            <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-[var(--border-hairline)]">
              <ProfileAvatar
                name={fullName || member.fullName}
                avatarUrl={avatarUrl}
                size="lg"
              />
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  {lang === 'id' ? 'Foto Profil Akun' : 'Account Profile Photo'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Ganti Foto' : 'Change Photo'}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl('')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-hairline)] text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lang === 'id' ? 'Hapus Foto' : 'Remove'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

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
                  onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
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

          <AccountSecuritySection
            lang={lang}
            currentEmail={member.email}
            hasPasswordProvider={hasPasswordProvider}
            onChangeEmail={onChangeEmail}
            onChangePassword={onChangePassword}
          />

          <DeleteAccountSection
            lang={lang}
            accountType="member"
            activeLoansCount={member.activeLoansCount}
            hasPasswordProvider={hasPasswordProvider}
            onDeleteAccount={onDeleteAccount}
          />
        </div>
      </div>
    </div>
  );
};
