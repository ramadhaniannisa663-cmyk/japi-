import React, { useEffect, useState } from 'react';
import { Book, Lang } from '../types/library';
import { CATEGORY_LABELS } from '../i18n/translations';

export interface CoverAdjustConfig {
  fit: 'cover' | 'contain';
  zoom: number;
  x: number;
  y: number;
}

export const DEFAULT_COVER_ADJUST: CoverAdjustConfig = {
  fit: 'cover',
  zoom: 100,
  x: 50,
  y: 50,
};

export function parseCoverAdjust(raw?: string): CoverAdjustConfig {
  if (!raw) return DEFAULT_COVER_ADJUST;
  const parts = raw.split('|');
  if (parts.length !== 4) return DEFAULT_COVER_ADJUST;
  const fit = parts[0] === 'contain' ? 'contain' : 'cover';
  const zoom = Math.min(220, Math.max(80, Number(parts[1]) || 100));
  const x = Math.min(100, Math.max(0, Number(parts[2]) ?? 50));
  const y = Math.min(100, Math.max(0, Number(parts[3]) ?? 50));
  return {
    fit,
    zoom: Number.isFinite(zoom) ? Math.round(zoom) : 100,
    x: Number.isFinite(x) ? Math.round(x) : 50,
    y: Number.isFinite(y) ? Math.round(y) : 50,
  };
}

export function formatCoverAdjust(cfg: CoverAdjustConfig): string {
  const fit = cfg.fit === 'contain' ? 'contain' : 'cover';
  const zoom = Math.min(220, Math.max(80, Math.round(cfg.zoom)));
  const x = Math.min(100, Math.max(0, Math.round(cfg.x)));
  const y = Math.min(100, Math.max(0, Math.round(cfg.y)));
  return `${fit}|${zoom}|${x}|${y}`;
}

export function isSafeCoverSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return true;
  }
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

/**
 * Resizes and compresses an uploaded cover image into a compact JPEG Data URL
 * preserving aspect ratio so the admin can adjust zoom/pan cleanly in-app.
 */
export function resizeBookCoverFile(file: File, maxDim = 560): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (JPG, PNG, atau WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(120, Math.round(img.width * scale));
        const targetH = Math.max(120, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.fillStyle = '#0C1B33';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        if (dataUrl.length > 180_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }
        if (dataUrl.length > 190_000) {
          reject(new Error('Ukuran gambar terlalu besar. Gunakan gambar yang lebih kecil.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const COVER_VARIANT_OPTIONS: {
  id: string;
  labelId: string;
  labelEn: string;
  bg: string;
  fg: string;
  line: string;
  pattern: 'grid' | 'rings' | 'lines' | 'blocks';
}[] = [
  { id: 'navy-grid', labelId: 'Navy Grid', labelEn: 'Navy Grid', bg: '#0C1B33', fg: '#F1F5F9', line: '#334E7B', pattern: 'grid' },
  { id: 'obsidian-rings', labelId: 'Obsidian Rings', labelEn: 'Obsidian Rings', bg: '#121215', fg: '#FAFAFA', line: '#3F3F46', pattern: 'rings' },
  { id: 'navy-wave', labelId: 'Deep Navy Rings', labelEn: 'Deep Navy Rings', bg: '#0A192F', fg: '#E2E8F0', line: '#2A4365', pattern: 'rings' },
  { id: 'slate-blocks', labelId: 'Slate Blocks', labelEn: 'Slate Blocks', bg: '#1E293B', fg: '#F8FAFC', line: '#475569', pattern: 'blocks' },
  { id: 'editorial-serif-navy', labelId: 'Editorial Navy', labelEn: 'Editorial Navy', bg: '#0F172A', fg: '#F8FAFC', line: '#334155', pattern: 'lines' },
  { id: 'ledger-black', labelId: 'Ledger Black', labelEn: 'Ledger Black', bg: '#09090B', fg: '#F4F4F5', line: '#27272A', pattern: 'grid' },
  { id: 'cipher-mono', labelId: 'Cipher Mono', labelEn: 'Cipher Mono', bg: '#111827', fg: '#F9FAFB', line: '#374151', pattern: 'blocks' },
  { id: 'archival-slate', labelId: 'Archival Slate', labelEn: 'Archival Slate', bg: '#18181B', fg: '#FAFAFA', line: '#3F3F46', pattern: 'lines' },
  { id: 'navy-geometric', labelId: 'Navy Geometric', labelEn: 'Navy Geometric', bg: '#081426', fg: '#E2E8F0', line: '#1E3A5F', pattern: 'grid' },
  { id: 'swiss-lines', labelId: 'Swiss Lines', labelEn: 'Swiss Lines', bg: '#171717', fg: '#FAFAFA', line: '#404040', pattern: 'lines' },
];

const VARIANT_PALETTES = Object.fromEntries(
  COVER_VARIANT_OPTIONS.map((opt) => [opt.id, opt])
);

interface BookCoverProps {
  book: Pick<
    Book,
    | 'title'
    | 'titleEn'
    | 'author'
    | 'callNumber'
    | 'category'
    | 'coverImage'
    | 'coverVariant'
    | 'coverAdjust'
    | 'publishedYear'
  >;
  lang: Lang;
  className?: string;
}

export const BookCover: React.FC<BookCoverProps> = ({ book, lang, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [book.coverImage]);

  const title = lang === 'en' ? book.titleEn : book.title;
  const palette = VARIANT_PALETTES[book.coverVariant] || VARIANT_PALETTES['navy-grid'];
  const catLabel = CATEGORY_LABELS[book.category]?.[lang] || book.category;
  const safeImage = isSafeCoverSrc(book.coverImage) ? book.coverImage.trim() : '';

  if (safeImage && !imgFailed) {
    const adj = parseCoverAdjust(book.coverAdjust);
    return (
      <div className={`relative overflow-hidden bg-[#081326] ${className}`}>
        <img
          src={safeImage}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={{
            objectPosition: `${adj.x}% ${adj.y}%`,
            transform: `scale(${adj.zoom / 100})`,
            transformOrigin: `${adj.x}% ${adj.y}%`,
          }}
          className={`w-full h-full transition-transform duration-300 ${
            adj.fit === 'contain' ? 'object-contain' : 'object-cover'
          }`}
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
