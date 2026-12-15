import React, { useState } from 'react';
import { Book, Lang } from '../types/library';
import { CATEGORY_LABELS } from '../i18n/translations';

interface BookCoverProps {
  book: Pick<Book, 'title' | 'titleEn' | 'author' | 'callNumber' | 'category' | 'coverImage' | 'coverVariant' | 'publishedYear'>;
  lang: Lang;
  className?: string;
}

const VARIANT_PALETTES: Record<
  string,
  { bg: string; fg: string; line: string; pattern: 'grid' | 'rings' | 'lines' | 'blocks' }
> = {
  'navy-grid': { bg: '#0C1B33', fg: '#F1F5F9', line: '#334E7B', pattern: 'grid' },
  'obsidian-rings': { bg: '#121215', fg: '#FAFAFA', line: '#3F3F46', pattern: 'rings' },
  'navy-wave': { bg: '#0A192F', fg: '#E2E8F0', line: '#2A4365', pattern: 'rings' },
  'slate-blocks': { bg: '#1E293B', fg: '#F8FAFC', line: '#475569', pattern: 'blocks' },
  'editorial-serif-navy': { bg: '#0F172A', fg: '#F8FAFC', line: '#334155', pattern: 'lines' },
  'ledger-black': { bg: '#09090B', fg: '#F4F4F5', line: '#27272A', pattern: 'grid' },
  'cipher-mono': { bg: '#111827', fg: '#F9FAFB', line: '#374151', pattern: 'blocks' },
  'archival-slate': { bg: '#18181B', fg: '#FAFAFA', line: '#3F3F46', pattern: 'lines' },
  'navy-geometric': { bg: '#081426', fg: '#E2E8F0', line: '#1E3A5F', pattern: 'grid' },
  'swiss-lines': { bg: '#171717', fg: '#FAFAFA', line: '#404040', pattern: 'lines' },
};

export const BookCover: React.FC<BookCoverProps> = ({ book, lang, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const title = lang === 'en' ? book.titleEn : book.title;
  const palette = VARIANT_PALETTES[book.coverVariant] || VARIANT_PALETTES['navy-grid'];
  const catLabel = CATEGORY_LABELS[book.category]?.[lang] || book.category;

  if (book.coverImage && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[var(--bg-elevated)] ${className}`}>
        <img
          src={book.coverImage}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between p-5 select-none ${className}`}
      style={{ backgroundColor: palette.bg, color: palette.fg }}
    >
      {/* Subtle architectural geometric SVG motif */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 320"
        className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
      >
        {palette.pattern === 'grid' && (
          <g stroke={palette.line} strokeWidth="0.8" fill="none">
            <rect x="20" y="20" width="200" height="280" />
            <line x1="20" y1="90" x2="220" y2="90" />
            <line x1="20" y1="230" x2="220" y2="230" />
            <line x1="90" y1="90" x2="90" y2="230" />
            <line x1="150" y1="90" x2="150" y2="230" />
            <line x1="20" y1="160" x2="220" y2="160" />
          </g>
        )}
        {palette.pattern === 'rings' && (
          <g stroke={palette.line} strokeWidth="0.9" fill="none">
            <circle cx="120" cy="175" r="32" />
            <circle cx="120" cy="175" r="54" />
            <circle cx="120" cy="175" r="76" />
            <circle cx="120" cy="175" r="98" />
          </g>
        )}
        {palette.pattern === 'lines' && (
          <g stroke={palette.line} strokeWidth="0.8" fill="none">
            <line x1="24" y1="48" x2="216" y2="48" />
            <line x1="24" y1="54" x2="216" y2="54" />
            <line x1="24" y1="248" x2="216" y2="248" />
            <line x1="24" y1="276" x2="216" y2="276" />
            <line x1="120" y1="248" x2="120" y2="276" />
          </g>
        )}
        {palette.pattern === 'blocks' && (
          <g stroke={palette.line} strokeWidth="0.8" fill="none">
            <rect x="24" y="130" width="88" height="100" />
            <rect x="124" y="130" width="92" height="46" />
            <rect x="124" y="184" width="92" height="46" />
          </g>
        )}
      </svg>

      {/* Book spine binding shadow */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/35 to-transparent pointer-events-none"
      />

      <div className="relative z-10 flex items-center justify-between text-[10px] font-mono-tabular tracking-wider opacity-75">
        <span className="truncate max-w-[140px]">{book.callNumber}</span>
        <span>{book.publishedYear}</span>
      </div>

      <div className="relative z-10 my-auto py-4">
        <p className="text-[10px] tracking-widest uppercase opacity-65 mb-2 truncate">
          {catLabel}
        </p>
        <h4 className="font-display text-xl font-semibold leading-snug line-clamp-4">
          {title}
        </h4>
      </div>

      <div className="relative z-10 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs opacity-85">
        <span className="truncate">{book.author}</span>
      </div>
    </div>
  );
};
