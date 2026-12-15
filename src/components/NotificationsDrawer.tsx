import React, { useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { Lang, NotificationItem } from '../types/library';
import { getCopy } from '../i18n/translations';

interface NotificationsDrawerProps {
  open: boolean;
  lang: Lang;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  lang,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
}) => {
  const t = getCopy(lang);
  const [browserPerm, setBrowserPerm] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'denied'
  );

  if (!open) return null;

  const requestAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
  };

  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  const formatTime = (val: Timestamp | Date | undefined) => {
    if (!val) return '';
    const d = val instanceof Timestamp ? val.toDate() : new Date(val);
    return d.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={t.notifications.title}
    >
      <div className="w-full max-w-md h-full bg-[var(--bg-canvas)] border-l border-[var(--border-hairline)] flex flex-col">
        <div className="px-6 py-5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
              {t.notifications.title}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
              {unreadCount} {t.notifications.unread}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="p-2 rounded-md border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Actions Bar */}
        <div className="px-6 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2">
          {browserPerm === 'granted' ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              <Check className="w-3.5 h-3.5" />
              <span>{t.notifications.browserEnabled}</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={requestAlerts}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] hover:underline cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{t.actions.enableBrowserAlerts}</span>
            </button>
          )}

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {t.actions.markAllRead}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)]">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">
              {t.notifications.empty}
            </div>
          ) : (
            notifications.map((item) => {
              const title = lang === 'en' ? item.titleEn : item.titleId;
              const message = lang === 'en' ? item.messageEn : item.messageId;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.isRead) onMarkRead(item.id);
                  }}
                  className={`p-5 space-y-1.5 transition-colors cursor-pointer ${
                    item.isRead
                      ? 'bg-[var(--bg-canvas)] opacity-75'
                      : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--text-muted)]">
                    <span>{formatTime(item.createdAt)}</span>
                    {!item.isRead && (
                      <span className="font-sans font-semibold text-[var(--text-primary)]">
                        {lang === 'id' ? 'Baru' : 'New'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{message}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
