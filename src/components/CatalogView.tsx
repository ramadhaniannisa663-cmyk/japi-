import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { Book, BookCategory, Lang } from '../types/library';
import { CATEGORY_LABELS, getCopy } from '../i18n/translations';
import { HERO_LIBRARY_IMAGE } from '../data/seedCatalog';
import { BookCover } from './BookCover';

interface CatalogViewProps {
  lang: Lang;
  books: Book[];
  loading: boolean;
  isPreviewMode: boolean;
  isAdmin: boolean;
  onSyncCatalog: () => Promise<void>;
  onSelectBook: (book: Book) => void;
}

const POPULAR_CATEGORIES: BookCategory[] = [
  'technology',
  'science',
  'history',
  'literature',
  'economics',
  'design',
];

export const CatalogView: React.FC<CatalogViewProps> = ({
  lang,
  books,
  loading,
  isPreviewMode,
  isAdmin,
  onSyncCatalog,
  onSelectBook,
}) => {
  const t = getCopy(lang);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BookCategory | 'all'>('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'title'>('popular');
  const [syncing, setSyncing] = useState(false);

  const totalCopiesCount = useMemo(
    () => books.reduce((sum, b) => sum + (b.totalCopies || 0), 0),
    [books]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: books.length };
    for (const b of books) {
      counts[b.category] = (counts[b.category] || 0) + 1;
    }
    return counts;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = books.filter((book) => {
      if (selectedCategory !== 'all' && book.category !== selectedCategory) return false;
      if (availableOnly && book.availableCopies <= 0) return false;
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        book.titleEn.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.isbn.toLowerCase().includes(q) ||
        book.callNumber.toLowerCase().includes(q) ||
        CATEGORY_LABELS[book.category][lang].toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'popular') return (b.borrowCount || 0) - (a.borrowCount || 0);
      if (sortBy === 'newest') return (b.publishedYear || 0) - (a.publishedYear || 0);
      const tA = lang === 'en' ? a.titleEn : a.title;
      const tB = lang === 'en' ? b.titleEn : b.title;
      return tA.localeCompare(tB);
    });
  }, [books, searchQuery, selectedCategory, availableOnly, sortBy, lang]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncCatalog();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Editorial Hero Split + Integrated Search */}
      <section className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left Column: Editorial Headline + Live Search */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
              <div className="space-y-4">
                <p className="text-xs font-medium tracking-widest uppercase text-[var(--text-muted)]">
                  {t.hero.kicker}
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold leading-[1.08] tracking-tight text-[var(--text-primary)] text-balance">
                  {t.hero.title}
                </h1>
                <p className="text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                  {t.hero.subtitle}
                </p>
              </div>

              {/* Instant Book Search Bar */}
              <div className="space-y-4">
                <div className="relative flex items-center">
                  <Search
                    className="w-5 h-5 text-[var(--text-muted)] absolute left-4 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.hero.searchPlaceholder}
                    aria-label={t.hero.searchPlaceholder}
                    className="w-full pl-12 pr-12 py-3.5 text-sm rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--text-primary)] transition-shadow"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={t.actions.clearFilters}
                      className="absolute right-3 p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Quick Access Popular Categories */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    {t.hero.popularCategories}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === 'all'
                          ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] border-transparent'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {t.hero.allCategories}{' '}
                      <span className="font-mono-tabular opacity-75 ml-1">
                        {categoryCounts.all || 0}
                      </span>
                    </button>
                    {POPULAR_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          selectedCategory === cat
                            ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] border-transparent'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {CATEGORY_LABELS[cat][lang]}{' '}
                        <span className="font-mono-tabular opacity-75 ml-1">
                          {categoryCounts[cat] || 0}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Architectural Library Photography */}
            <div className="lg:col-span-5">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-lg overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                <img
                  src={HERO_LIBRARY_IMAGE}
                  alt="Aksara Digital Library Reading Hall"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white">
                  <div>
                    <p className="font-mono-tabular text-[11px] tracking-wider uppercase text-slate-300">
                      01 · {t.brand}
                    </p>
                    <p className="font-display text-xl font-medium leading-snug mt-0.5">
                      {lang === 'id'
                        ? 'Ruang Baca & Sirkulasi Digital'
                        : 'Reading Hall & Digital Circulation'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column KPI Strip Below Hero Split */}
          <div className="mt-10 pt-8 border-t border-[var(--border-hairline)] grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-[var(--text-muted)]">{t.hero.statTitles}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {books.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">{t.hero.statCopies}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--text-primary)]">
                {totalCopiesCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">{t.hero.statLoanWindow}</p>
              <p className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                {t.hero.statLoanWindowVal}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">{t.hero.statAutoReturn}</p>
              <p className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                {t.hero.statAutoReturnVal}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {isPreviewMode && (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-[var(--text-secondary)]">{t.catalog.previewNotice}</p>
            {isAdmin && (
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {syncing ? '...' : t.catalog.syncCatalogBtn}
              </button>
            )}
          </div>
        )}

        {/* Section Header + Filter / Sort Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
              {t.catalog.sectionTitle}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
              {t.catalog.showing} {filteredBooks.length} {t.catalog.of} {books.length}{' '}
              {t.catalog.booksUnit}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setAvailableOnly((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                availableOnly
                  ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] border-transparent'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t.hero.availableOnly}</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'popular' | 'newest' | 'title')}
              aria-label="Sort catalog"
              className="px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--text-primary)] cursor-pointer"
            >
              <option value="popular">{t.hero.sortPopular}</option>
              <option value="newest">{t.hero.sortNewest}</option>
              <option value="title">{t.hero.sortTitle}</option>
            </select>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-4 space-y-4 animate-pulse"
              >
                <div className="aspect-[3/4] rounded bg-[var(--bg-elevated)]" />
                <div className="h-4 w-3/4 rounded bg-[var(--bg-elevated)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--bg-elevated)]" />
              </div>
            ))}
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-12 text-center space-y-3">
            <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              {t.catalog.emptyTitle}
            </h3>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
              {t.catalog.emptyDesc}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setAvailableOnly(false);
              }}
              className="mt-2 inline-flex px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] cursor-pointer"
            >
              {t.actions.clearFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map((book) => {
              const title = lang === 'en' ? book.titleEn : book.title;
              const isAvail = book.availableCopies > 0;
              return (
                <article
                  key={book.id}
                  onClick={() => onSelectBook(book)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectBook(book);
                    }
                  }}
                  className="group border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg overflow-hidden flex flex-col justify-between hover:border-[var(--text-muted)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]"
                >
                  <div>
                    <BookCover
                      book={book}
                      lang={lang}
                      className="aspect-[3/4] w-full border-b border-[var(--border-hairline)]"
                    />
                    <div className="p-5 space-y-2.5">
                      {/* Zero-pill unboxed metadata with typographic separators */}
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate">
                        <span className="truncate">{CATEGORY_LABELS[book.category][lang]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular shrink-0">{book.publishedYear}</span>
                      </div>

                      <h3 className="font-display text-xl font-semibold leading-snug text-[var(--text-primary)] line-clamp-2 group-hover:underline">
                        {title}
                      </h3>

                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {book.author}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-medium tabular-nums ${
                        isAvail
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isAvail
                        ? `${book.availableCopies}/${book.totalCopies} ${t.catalog.available}`
                        : t.catalog.unavailable}
                    </span>

                    <span className="inline-flex items-center gap-1 text-[var(--text-primary)] font-medium whitespace-nowrap shrink-0">
                      <span>{t.actions.viewDetails}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
