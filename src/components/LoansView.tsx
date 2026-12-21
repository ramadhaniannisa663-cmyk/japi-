import React, { useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import { ArrowRight, CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import { Lang, Loan } from '../types/library';
import { getCopy } from '../i18n/translations';
import { MAX_ACTIVE_LOANS } from './BookDetailModal';

interface LoansViewProps {
  lang: Lang;
  isSignedIn: boolean;
  loans: Loan[];
  loading: boolean;
  onReturnLoan: (loan: Loan) => Promise<void>;
  onRenewLoan: (loan: Loan, extraDays?: 7 | 14) => Promise<void>;
  onBrowseCatalog: () => void;
  onOpenAuth: () => void;
}

function toDate(val: Timestamp | Date | undefined): Date {
  if (!val) return new Date();
  return val instanceof Timestamp ? val.toDate() : new Date(val);
}

export const LoansView: React.FC<LoansViewProps> = ({
  lang,
  isSignedIn,
  loans,
  loading,
  onReturnLoan,
  onRenewLoan,
  onBrowseCatalog,
  onOpenAuth,
}) => {
  const t = getCopy(lang);
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [busyLoanId, setBusyLoanId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  const formatDate = (val: Timestamp | Date | undefined) =>
    toDate(val).toLocaleDateString(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  if (!isSignedIn) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-10 text-center space-y-4">
          <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {t.loans.title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {t.loans.loginRequired}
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

  const activeLoans = loans.filter((l) => l.status !== 'returned');
  const historyLoans = loans.filter((l) => l.status === 'returned');
  const displayed = tab === 'active' ? activeLoans : historyLoans;
  const reachedMaxQuota = activeLoans.length >= MAX_ACTIVE_LOANS;

  const handleReturn = async (loan: Loan) => {
    setActionError('');
    setActionSuccess('');
    setBusyLoanId(loan.id);
    try {
      await onReturnLoan(loan);
      setActionSuccess(
        lang === 'id'
          ? `Buku "${loan.bookTitle}" berhasil dikembalikan.`
          : `"${loan.bookTitleEn}" has been returned.`
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.startsWith('{') && raw.includes('authInfo')) {
        setActionError(
          lang === 'id'
            ? 'Pengembalian ditolak oleh izin database. Muat ulang halaman lalu coba lagi.'
            : 'Return was denied by database permissions. Please reload the page and try again.'
        );
      } else {
        setActionError(raw || (lang === 'id' ? 'Pengembalian gagal.' : 'Return failed.'));
      }
    } finally {
      setBusyLoanId(null);
    }
  };

  const handleRenew = async (loan: Loan, extraDays: 7 | 14) => {
    setActionError('');
    setActionSuccess('');
    setBusyLoanId(loan.id);
    try {
      await onRenewLoan(loan, extraDays);
      setActionSuccess(
        `${t.loans.renewSuccessMsg} (+${extraDays} ${t.loans.days})`
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.startsWith('{') && raw.includes('authInfo')) {
        setActionError(
          lang === 'id'
            ? 'Perpanjangan ditolak oleh izin database. Pastikan buku belum melewati jatuh tempo dan kuota perpanjangan masih tersedia.'
            : 'Renewal was denied by database permissions. Make sure the book is not overdue and renewals remain.'
        );
      } else {
        setActionError(raw || (lang === 'id' ? 'Perpanjangan gagal.' : 'Renewal failed.'));
      }
    } finally {
      setBusyLoanId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[var(--text-primary)]">
            {t.loans.title}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">{t.loans.subtitle}</p>
        </div>

        <div className="inline-flex p-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] self-start">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'active'
                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.loans.activeTab} ({activeLoans.length}/{MAX_ACTIVE_LOANS})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'history'
                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.loans.historyTab} ({historyLoans.length})
          </button>
        </div>
      </div>

      {/* Active Loan Quota Summary Bar */}
      <div
        className={`rounded-lg border p-5 space-y-2.5 ${
          reachedMaxQuota
            ? 'border-amber-500/35 bg-amber-500/10'
            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[var(--text-primary)]">
            {t.loans.quotaSummary}
          </span>
          <span
            className={`font-mono-tabular font-semibold ${
              reachedMaxQuota
                ? 'text-amber-800 dark:text-amber-300'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {Math.min(activeLoans.length, MAX_ACTIVE_LOANS)} / {MAX_ACTIVE_LOANS}{' '}
            {lang === 'id' ? 'buku' : 'books'}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${
              reachedMaxQuota
                ? 'bg-amber-600 dark:bg-amber-500'
                : 'bg-[var(--text-primary)]'
            }`}
            style={{
              width: `${Math.min(100, (activeLoans.length / MAX_ACTIVE_LOANS) * 100)}%`,
            }}
          />
        </div>
        {reachedMaxQuota && (
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {t.loans.quotaLimitNote}
          </p>
        )}
      </div>

      {actionError && (
        <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 break-words leading-relaxed">
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-center gap-2 p-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-28 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] animate-pulse"
            />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-12 text-center space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            {tab === 'active' ? t.loans.emptyActive : t.loans.emptyHistory}
          </p>
          {tab === 'active' && (
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <span>{t.loans.emptyActiveCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-surface)]">
          {displayed.map((loan) => {
            const due = toDate(loan.dueDate);
            const diffDays = Math.ceil((due.getTime() - Date.now()) / 86400_000);
            const isOverdue = loan.status !== 'returned' && diffDays < 0;
            const isDueSoon = loan.status !== 'returned' && diffDays >= 0 && diffDays <= 3;
            const canRenew =
              loan.status === 'borrowed' && !isOverdue && loan.renewCount < 2;
            const isBusy = busyLoanId === loan.id;
            const title = lang === 'en' ? loan.bookTitleEn : loan.bookTitle;

            return (
              <div
                key={loan.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                      {loan.loanCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{loan.bookCallNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${
                        loan.status === 'returned'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : isOverdue
                          ? 'text-red-600 dark:text-red-400'
                          : isDueSoon
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {loan.status === 'returned'
                        ? t.loans.statusReturned
                        : isOverdue
                        ? `${t.loans.statusOverdue} (${Math.abs(diffDays)} ${t.loans.days})`
                        : diffDays === 0
                        ? t.loans.dueToday
                        : `${diffDays} ${t.loans.daysLeft}`}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)] truncate">
                    {title}
                  </h3>

                  <p className="text-xs text-[var(--text-secondary)]">{loan.bookAuthor}</p>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pt-1 text-xs text-[var(--text-muted)] font-mono-tabular">
                    <span>
                      {t.loans.borrowedOn}: {formatDate(loan.borrowedAt)}
                    </span>
                    <span>
                      {t.loans.dueOn}: {formatDate(loan.dueDate)}
                    </span>
                    {loan.returnedAt && (
                      <span>
                        {t.loans.returnedOn}: {formatDate(loan.returnedAt)}
                      </span>
                    )}
                    <span>
                      {t.loans.renewals}: {loan.renewCount}/2
                    </span>
                  </div>
                </div>

                {loan.status !== 'returned' ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                    {canRenew ? (
                      <div className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden">
                        <span className="inline-flex items-center gap-1.5 pl-3 pr-2 py-2 text-xs text-[var(--text-muted)] border-r border-[var(--border-hairline)]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{t.loans.renewBtn}</span>
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRenew(loan, 7)}
                          className="px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 whitespace-nowrap cursor-pointer border-r border-[var(--border-hairline)]"
                        >
                          {t.loans.renewOption7}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRenew(loan, 14)}
                          className="px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          {t.loans.renewOption14}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                        {isOverdue || loan.status === 'overdue'
                          ? t.loans.renewOverdueBlocked
                          : t.loans.renewLimitReached}
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReturn(loan)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t.actions.returnBook}</span>
                    </button>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t.loans.statusReturned}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
