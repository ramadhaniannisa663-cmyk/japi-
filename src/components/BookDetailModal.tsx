import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';
import { Book, Lang, Loan, Member } from '../types/library';
import { CATEGORY_LABELS, getCopy } from '../i18n/translations';
import { BookCover } from './BookCover';

export const MAX_ACTIVE_LOANS = 3;

interface BookDetailModalProps {
  book: Book | null;
  lang: Lang;
  isSignedIn: boolean;
  member: Member | null;
  activeLoans: Loan[];
  isPreviewMode: boolean;
  onClose: () => void;
  onBorrow: (book: Book, durationDays: number) => Promise<void>;
  onOpenAuth: () => void;
  onGoLoans: () => void;
}

export const BookDetailModal: React.FC<BookDetailModalProps> = ({
  book,
  lang,
  isSignedIn,
  member,
  activeLoans,
  isPreviewMode,
  onClose,
  onBorrow,
  onOpenAuth,
  onGoLoans,
}) => {
  const t = getCopy(lang);
  const [durationDays, setDurationDays] = useState<number>(14);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successDone, setSuccessDone] = useState(false);

  // Reset modal feedback state whenever a different book is opened
  useEffect(() => {
    setDurationDays(14);
    setErrorMsg('');
    setSuccessDone(false);
    setSubmitting(false);
  }, [book?.id]);

  if (!book) return null;

  const title = lang === 'en' ? book.titleEn : book.title;
  const synopsis = lang === 'en' ? book.synopsisEn : book.synopsisId;
  const currentActiveList = activeLoans.filter((loan) => loan.status !== 'returned');
  const activeCount = Math.max(currentActiveList.length, member?.activeLoansCount ?? 0);
  const alreadyBorrowed = currentActiveList.some((loan) => loan.bookId === book.id);
  const reachedMaxQuota = activeCount >= MAX_ACTIVE_LOANS;
  const isSuspended = member?.status === 'suspended';
  const outOfStock = book.availableCopies <= 0;

  const handleConfirm = async () => {
    setErrorMsg('');
    if (reachedMaxQuota) {
      setErrorMsg(t.bookModal.maxQuotaReachedDesc);
      return;
    }
    setSubmitting(true);
    try {
      await onBorrow(book, durationDays);
      setSuccessDone(true);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.startsWith('{') && raw.includes('authInfo')) {
        setErrorMsg(
          lang === 'id'
            ? 'Peminjaman ditolak oleh izin database. Pastikan kuota pinjaman belum penuh, stok tersedia, atau muat ulang halaman lalu coba lagi.'
            : 'Borrow request was denied by database permissions. Please verify your loan quota, book availability, or reload the page and try again.'
        );
      } else {
        setErrorMsg(
          raw || (lang === 'id' ? 'Gagal meminjam buku.' : 'Failed to borrow book.')
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t.actions.close}
          className="absolute top-4 right-4 z-10 p-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Cover */}
          <div className="md:col-span-5 p-6 border-b md:border-b-0 md:border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-center">
            <BookCover
              book={book}
              lang={lang}
              className="w-full max-w-[240px] aspect-[3/4] rounded border border-[var(--border-hairline)]"
            />
          </div>

          {/* Right Metadata & Automated Borrowing */}
          <div className="md:col-span-7 p-6 sm:p-8 space-y-6">
            <div className="space-y-2 pr-8">
              <p className="text-xs text-[var(--text-muted)]">
                {CATEGORY_LABELS[book.category][lang]} ·{' '}
                <span className="font-mono-tabular">{book.callNumber}</span>
              </p>
              <h2 className="font-display text-3xl font-semibold leading-tight text-balance">
                {title}
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">{book.author}</p>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {synopsis}
            </p>

            {/* Accession Metadata List */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 py-4 border-y border-[var(--border-hairline)] text-xs">
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookModal.isbn}</dt>
                <dd className="font-mono-tabular mt-0.5 font-medium">{book.isbn}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookModal.publisher}</dt>
                <dd className="mt-0.5 font-medium">{book.publisher}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookModal.year}</dt>
                <dd className="font-mono-tabular mt-0.5 font-medium">{book.publishedYear}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookModal.pages}</dt>
                <dd className="font-mono-tabular mt-0.5 font-medium">{book.pages}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookModal.language}</dt>
                <dd className="mt-0.5 font-medium">{book.language}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">{t.bookModal.availability}</dt>
                <dd className="font-mono-tabular mt-0.5 font-medium">
                  {book.availableCopies} / {book.totalCopies} {t.catalog.copiesLeft}
                </dd>
              </div>
            </dl>

            {/* Active Loan Quota Meter for Signed-In Members */}
            {isSignedIn && !isPreviewMode && (
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">{t.bookModal.quotaLabel}</span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      reachedMaxQuota
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {Math.min(activeCount, MAX_ACTIVE_LOANS)} / {MAX_ACTIVE_LOANS}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      reachedMaxQuota
                        ? 'bg-amber-600 dark:bg-amber-500'
                        : 'bg-[var(--text-primary)]'
                    }`}
                    style={{
                      width: `${Math.min(100, (activeCount / MAX_ACTIVE_LOANS) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {successDone ? (
              <div className="p-4 rounded-md border border-emerald-600/30 bg-emerald-500/10 space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-medium text-sm">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.bookModal.borrowSuccessTitle}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t.bookModal.borrowSuccessMsg}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoLoans();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] underline cursor-pointer"
                >
                  <span>{t.bookModal.goToLoansBtn}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {errorMsg && (
                  <p className="text-xs text-red-600 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-3 py-2 break-words leading-relaxed">
                    {errorMsg}
                  </p>
                )}

                {!isSignedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="w-full py-3 px-5 text-sm font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                  >
                    {t.bookModal.loginToBorrow}
                  </button>
                ) : isPreviewMode ? (
                  <p className="text-xs text-[var(--text-muted)]">{t.catalog.previewNotice}</p>
                ) : isSuspended ? (
                  <p className="text-xs text-red-600 dark:text-red-400">
                    {t.bookModal.accountSuspended}
                  </p>
                ) : alreadyBorrowed ? (
                  <div className="p-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-2.5">
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      {t.bookModal.alreadyBorrowed}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoLoans();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
                    >
                      <span>{t.bookModal.goToLoansBtn}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : reachedMaxQuota ? (
                  <div className="p-4 rounded-md border border-amber-500/35 bg-amber-500/10 space-y-2.5">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      {t.bookModal.maxQuotaReachedTitle}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {t.bookModal.maxQuotaReachedDesc}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoLoans();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
                    >
                      <span>{t.bookModal.goToLoansBtn}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : outOfStock ? (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    {t.bookModal.outOfStock}
                  </p>
                ) : (
                  <>
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-[var(--text-secondary)]">
                        {t.bookModal.durationLabel}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { days: 7, label: t.bookModal.days7 },
                          { days: 14, label: t.bookModal.days14 },
                          { days: 21, label: t.bookModal.days21 },
                        ].map((opt) => (
                          <button
                            key={opt.days}
                            type="button"
                            onClick={() => setDurationDays(opt.days)}
                            className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                              durationDays === opt.days
                                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] border-transparent'
                                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleConfirm}
                      className="w-full py-3 px-5 text-sm font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {submitting ? t.actions.borrowing : t.bookModal.confirmBorrow}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
