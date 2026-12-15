import React from 'react';
import { Bell, Globe, Moon, ShieldCheck, Sun } from 'lucide-react';
import { Lang, ThemeMode } from '../types/library';
import { getCopy } from '../i18n/translations';

interface UtilityToolbarProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  unreadNotifications: number;
  urgentDueCount: number;
  onOpenNotifications: () => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  onOpenAdminRegister: () => void;
}

export const UtilityToolbar: React.FC<UtilityToolbarProps> = ({
  lang,
  onChangeLang,
  theme,
  onChangeTheme,
  unreadNotifications,
  urgentDueCount,
  onOpenNotifications,
  isSignedIn,
  isAdmin,
  onOpenAdminRegister,
}) => {
  const t = getCopy(lang);

  return (
    <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Language & Theme Monotone Switchers */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Language Switcher (ID / EN) */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center p-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
          >
            <span className="px-2 text-[var(--text-muted)] flex items-center" aria-hidden="true">
              <Globe className="w-3.5 h-3.5" />
            </span>
            {(['id', 'en'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLang(code)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === code
                    ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Monotone Theme Switcher (Light / Deep Navy / Obsidian Black) */}
          <div
            role="group"
            aria-label={t.themes.label}
            className="inline-flex items-center p-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
          >
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                theme === 'light'
                  ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{t.themes.light}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('navy')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                theme === 'navy'
                  ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0F294E] border border-slate-400/50 inline-block" />
              <span>{t.themes.navy}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('black')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                theme === 'black'
                  ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{t.themes.black}</span>
            </button>
          </div>
        </div>

        {/* Right: Return Notifications Trigger & Admin Enrollment Link */}
        <div className="flex items-center gap-2.5">
          {!isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminRegister}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.portal.adminLoginLink}</span>
            </button>
          )}

          {isSignedIn && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{t.notifications.title}</span>
              {(unreadNotifications > 0 || urgentDueCount > 0) && (
                <span className="font-mono-tabular px-1.5 py-0.5 text-[11px] rounded bg-[var(--accent-bg)] text-[var(--accent-fg)]">
                  {unreadNotifications || urgentDueCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
