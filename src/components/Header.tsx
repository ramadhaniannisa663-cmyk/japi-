import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Lang } from '../types/library';
import { getCopy } from '../i18n/translations';

import { ProfileAvatar } from './ProfileAvatar';

export type AppView =
  | 'catalog'
  | 'loans'
  | 'member'
  | 'admin'
  | 'admin-register'
  | 'login'
  | 'admin-login';

interface HeaderProps {
  lang: Lang;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  isSignedIn: boolean;
  isAdmin: boolean;
  userDisplayName?: string;
  avatarUrl?: string;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  activeView,
  onNavigate,
  isSignedIn,
  isAdmin,
  userDisplayName,
  avatarUrl,
  onOpenAuth,
  onSignOut,
}) => {
  const t = getCopy(lang);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'catalog', label: t.nav.catalog },
    { id: 'loans', label: t.nav.loans },
    { id: 'member', label: t.nav.member },
    ...(isAdmin ? [{ id: 'admin' as AppView, label: t.nav.admin }] : []),
  ];

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title (Single element wordmark) */}
        <button
          type="button"
          onClick={() => handleNav('catalog')}
          className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] rounded"
        >
          {t.brand}
        </button>

        {/* Zone 2: Clean Single-Line Nav Links (Admin link hidden for regular users) */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'admin' && activeView === 'admin-register');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] ${
                  isActive
                    ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.id === 'member' && isSignedIn && (
                  <ProfileAvatar
                    name={userDisplayName || 'A'}
                    avatarUrl={avatarUrl}
                    size="xs"
                  />
                )}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              title={userDisplayName}
              className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[180px] truncate"
            >
              {t.actions.signOut}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.actions.signIn}
            </button>
          )}

          <button
            type="button"
            aria-label="Menu"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                activeView === item.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              {item.label}
            </button>
          ))}
          {isSignedIn && (
            <button
              type="button"
              onClick={() => {
                onSignOut();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 rounded-md text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] pt-3 mt-2"
            >
              {t.actions.signOut}
            </button>
          )}
        </div>
      )}
    </header>
  );
};
