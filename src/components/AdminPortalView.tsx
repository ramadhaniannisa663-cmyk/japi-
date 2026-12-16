import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  ImagePlus,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { hashMasterKeyPBKDF2 } from '../lib/adminCrypto';
import {
  AdminApplication,
  AdminRecord,
  Book,
  BookCategory,
  Lang,
  Loan,
  Member,
  MembershipTier,
} from '../types/library';
import { CATEGORY_LABELS, getCopy } from '../i18n/translations';
import { ProfileAvatar, resizeAvatarFile } from './ProfileAvatar';
import {
  BookCover,
  COVER_VARIANT_OPTIONS,
  CoverAdjustConfig,
  DEFAULT_COVER_ADJUST,
  formatCoverAdjust,
  isSafeCoverSrc,
  parseCoverAdjust,
  resizeBookCoverFile,
} from './BookCover';
import { AccountSecuritySection, EmailChangeResult } from './AccountSecuritySection';
import { DeleteAccountSection } from './DeleteAccountSection';

interface AdminPortalViewProps {
  lang: Lang;
  user: User | null;
  isAdmin: boolean;
  hasPasswordProvider: boolean;
  member: Member | null;
  adminRecord: AdminRecord | null;
  books: Book[];
  onRefreshBooks: () => Promise<void>;
  onSyncInitialCatalog: () => Promise<void>;
  onUpdateProfile: (data: {
    username: string;
    fullName: string;
    department: string;
    phone: string;
    institution: string;
    preferredLang: Lang;
    avatarUrl?: string;
  }) => Promise<void>;
  onChangeEmail: (newEmail: string, currentPassword?: string) => Promise<EmailChangeResult>;
  onChangePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  onDeleteAccount: (currentPassword?: string) => Promise<void>;
  onSwitchToUserView: () => void;
  onBackCatalog: () => void;
}

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  lang,
  user,
  isAdmin,
  hasPasswordProvider,
  member,
  adminRecord,
  books,
  onRefreshBooks,
  onSyncInitialCatalog,
  onUpdateProfile,
  onChangeEmail,
  onChangePassword,
  onDeleteAccount,
  onSwitchToUserView,
  onBackCatalog,
}) => {
  const t = getCopy(lang);
  const adminAvatarInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<
    'overview' | 'books' | 'members' | 'loans' | 'approvals' | 'profile'
  >('overview');
  const [members, setMembers] = useState<Member[]>([]);
  const [allLoans, setAllLoans] = useState<Loan[]>([]);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  // Admin Profile Editor state (synced across Admin & User views)
  const [profileFullName, setProfileFullName] = useState(
    adminRecord?.fullName || member?.fullName || user?.displayName || ''
  );
  const [profileUsername, setProfileUsername] = useState(member?.username || '');
  const [profileDept, setProfileDept] = useState(
    adminRecord?.department || member?.institution || 'Kepala Perpustakaan'
  );
  const [profilePhone, setProfilePhone] = useState(member?.phone || '');
  const [profileInst, setProfileInst] = useState(member?.institution || '');
  const [profileLang, setProfileLang] = useState<Lang>(member?.preferredLang || lang);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(
    adminRecord?.avatarUrl || member?.avatarUrl || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedProfile, setSavedProfile] = useState(false);
  const [profileErr, setProfileErr] = useState('');

  useEffect(() => {
    setProfileFullName(adminRecord?.fullName || member?.fullName || user?.displayName || '');
    setProfileUsername(member?.username || '');
    setProfileDept(adminRecord?.department || member?.institution || 'Kepala Perpustakaan');
    setProfilePhone(member?.phone || '');
    setProfileInst(member?.institution || '');
    setProfileLang(member?.preferredLang || lang);
    setProfileAvatarUrl(adminRecord?.avatarUrl || member?.avatarUrl || '');
  }, [adminRecord, member, user, lang]);

  // Master Key Management (first-run claim when env var unset)
  const [masterKeyStatus, setMasterKeyStatus] = useState<{
    configured: boolean;
    source: string;
    isBootstrappedAdmin: boolean;
  } | null>(null);
  const [newMasterKey, setNewMasterKey] = useState('');
  const [masterKeyMsg, setMasterKeyMsg] = useState('');

  // Book Editor Modal
  const coverFileInputRef = useRef<HTMLInputElement>(null);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [bookForm, setBookForm] = useState({
    title: '',
    titleEn: '',
    author: '',
    isbn: '',
    callNumber: '',
    category: 'technology' as BookCategory,
    publishedYear: 2025,
    publisher: '',
    pages: 250,
    language: 'ID / EN',
    synopsisId: '',
    synopsisEn: '',
    totalCopies: 3,
    availableCopies: 3,
    coverImage: '',
    coverVariant: 'navy-grid',
    coverAdjust: formatCoverAdjust(DEFAULT_COVER_ADJUST),
  });
  const [coverError, setCoverError] = useState('');
  const [savingBook, setSavingBook] = useState(false);
  const [adminError, setAdminError] = useState('');

  const loadAdminCollections = async () => {
    if (!user || !isAdmin) return;
    setLoadingAdminData(true);
    try {
      const [mSnap, lSnap, aSnap] = await Promise.all([
        getDocs(query(collection(db, 'members'), limit(100))),
        getDocs(query(collection(db, 'loans'), limit(100))),
        getDocs(query(collection(db, 'adminApplications'), limit(100))),
      ]);
      setMembers(mSnap.docs.map((d) => d.data() as Member));
      setAllLoans(lSnap.docs.map((d) => d.data() as Loan));
      setApplications(aSnap.docs.map((d) => d.data() as AdminApplication));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_collections');
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    if (!user || !isAdmin) return;
    loadAdminCollections();

    (async () => {
      let configured = false;
      let source = 'none';
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/enrollment/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = await res.json();
          configured = Boolean(data.configured);
          source = data.source || 'server';
        }
      } catch {
        // ignore if static hosting
      }

      try {
        const cfgSnap = await getDoc(doc(db, 'system', 'adminEnrollmentConfig'));
        if (cfgSnap.exists()) {
          configured = true;
          if (source === 'none') source = 'firestore';
        }
      } catch {
        // ignore
      }

      setMasterKeyStatus({
        configured,
        source,
        isBootstrappedAdmin: true,
      });
    })();
  }, [user, isAdmin]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-10 text-center space-y-4">
          <Lock className="w-8 h-8 mx-auto text-[var(--text-muted)]" />
          <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {t.adminPortal.accessDeniedTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            {t.adminPortal.accessDeniedDesc}
          </p>
          <button
            type="button"
            onClick={onBackCatalog}
            className="mt-2 px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            {t.nav.catalog}
          </button>
        </div>
      </div>
    );
  }

  const handleSaveMasterKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setMasterKeyMsg('');
    setAdminError('');
    if (newMasterKey.trim().length < 12) {
      setAdminError(
        lang === 'id'
          ? 'Kunci Master minimal 12 karakter.'
          : 'Master key must be at least 12 characters.'
      );
      return;
    }
    try {
      const hashed = await hashMasterKeyPBKDF2(newMasterKey.trim());
      await setDoc(doc(db, 'system', 'adminEnrollmentConfig'), {
        keyHash: hashed.keyHash,
        salt: hashed.salt,
        iterations: hashed.iterations,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });

      try {
        const token = await user.getIdToken();
        await fetch('/api/admin/enrollment/set-master-key', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ masterKey: newMasterKey.trim() }),
        });
      } catch {
        // optional on static hosting
      }

      setMasterKeyStatus((prev) =>
        prev ? { ...prev, configured: true, source: 'firestore' } : prev
      );
      setNewMasterKey('');
      setMasterKeyMsg(t.adminPortal.masterKeyReady);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Failed to save master key.');
    }
  };

  const openAddBook = () => {
    setEditingBook(null);
    setCoverError('');
    setBookForm({
      title: '',
      titleEn: '',
      author: '',
      isbn: '',
      callNumber: '',
      category: 'technology',
      publishedYear: 2026,
      publisher: '',
      pages: 280,
      language: 'ID / EN',
      synopsisId: '',
      synopsisEn: '',
      totalCopies: 4,
      availableCopies: 4,
      coverImage: '',
      coverVariant: 'navy-grid',
      coverAdjust: formatCoverAdjust(DEFAULT_COVER_ADJUST),
    });
    setBookModalOpen(true);
  };

  const openEditBook = (book: Book) => {
    setEditingBook(book);
    setCoverError('');
    setBookForm({
      title: book.title,
      titleEn: book.titleEn,
      author: book.author,
      isbn: book.isbn,
      callNumber: book.callNumber,
      category: book.category,
      publishedYear: book.publishedYear,
      publisher: book.publisher,
      pages: book.pages,
      language: book.language,
      synopsisId: book.synopsisId,
      synopsisEn: book.synopsisEn,
      totalCopies: book.totalCopies,
      availableCopies: book.availableCopies,
      coverImage: book.coverImage || '',
      coverVariant: book.coverVariant || 'navy-grid',
      coverAdjust: book.coverAdjust || formatCoverAdjust(DEFAULT_COVER_ADJUST),
    });
    setBookModalOpen(true);
  };

  const currentCoverAdjust = parseCoverAdjust(bookForm.coverAdjust);

  const updateCoverAdjust = (patch: Partial<CoverAdjustConfig>) => {
    setBookForm((prev) => ({
      ...prev,
      coverAdjust: formatCoverAdjust({
        ...parseCoverAdjust(prev.coverAdjust),
        ...patch,
      }),
    }));
  };

  const handleCoverFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverError('');
    try {
      const dataUrl = await resizeBookCoverFile(file);
      setBookForm((prev) => ({
        ...prev,
        coverImage: dataUrl,
        coverAdjust: formatCoverAdjust(DEFAULT_COVER_ADJUST),
      }));
    } catch (error) {
      setCoverError(error instanceof Error ? error.message : 'Gagal memproses gambar sampul.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCover = bookForm.coverImage.trim();
    if (trimmedCover && !isSafeCoverSrc(trimmedCover)) {
      setCoverError(
        lang === 'id'
          ? 'URL gambar harus diawali https:// atau unggah berkas gambar JPG/PNG/WebP.'
          : 'Cover URL must start with https:// or be an uploaded JPG/PNG/WebP image.'
      );
      return;
    }

    setSavingBook(true);
    setAdminError('');
    setCoverError('');
    const bookId = editingBook
      ? editingBook.id
      : `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      if (editingBook) {
        await updateDoc(doc(db, 'books', bookId), {
          ...bookForm,
          coverImage: trimmedCover,
          coverAdjust: bookForm.coverAdjust,
          totalCopies: Number(bookForm.totalCopies),
          availableCopies: Math.min(Number(bookForm.availableCopies), Number(bookForm.totalCopies)),
          publishedYear: Number(bookForm.publishedYear),
          pages: Number(bookForm.pages),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'books', bookId), {
          id: bookId,
          ...bookForm,
          coverImage: trimmedCover,
          coverAdjust: bookForm.coverAdjust,
          totalCopies: Number(bookForm.totalCopies),
          availableCopies: Number(bookForm.availableCopies),
          publishedYear: Number(bookForm.publishedYear),
          pages: Number(bookForm.pages),
          borrowCount: 0,
          isPublished: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setBookModalOpen(false);
      await onRefreshBooks();
    } catch (err) {
      handleFirestoreError(err, editingBook ? OperationType.UPDATE : OperationType.CREATE, `books/${bookId}`);
    } finally {
      setSavingBook(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    try {
      await deleteDoc(doc(db, 'books', bookId));
      await onRefreshBooks();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `books/${bookId}`);
    }
  };

  const handleToggleMemberStatus = async (m: Member) => {
    const nextStatus = m.status === 'active' ? 'suspended' : 'active';
    try {
      await updateDoc(doc(db, 'members', m.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setMembers((prev) => prev.map((x) => (x.uid === m.uid ? { ...x, status: nextStatus } : x)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${m.uid}`);
    }
  };

  const handleChangeMemberTier = async (m: Member, tier: MembershipTier) => {
    try {
      await updateDoc(doc(db, 'members', m.uid), {
        membershipTier: tier,
        updatedAt: serverTimestamp(),
      });
      setMembers((prev) =>
        prev.map((x) => (x.uid === m.uid ? { ...x, membershipTier: tier } : x))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${m.uid}`);
    }
  };

  const handleSendReminder = async (loan: Loan) => {
    const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        memberId: loan.memberId,
        loanId: loan.id,
        bookId: loan.bookId,
        bookTitle: loan.bookTitle,
        type: 'due_soon',
        titleId: `Pengingat Admin: Kembalikan "${loan.bookTitle}"`,
        titleEn: `Admin Reminder: Return "${loan.bookTitleEn}"`,
        messageId: `Pustakawan mengingatkan Anda untuk segera mengembalikan pinjaman ${loan.loanCode}.`,
        messageEn: `A librarian reminds you to return loan ${loan.loanCode} promptly.`,
        isRead: false,
        dueDate: loan.dueDate,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
    }
  };

  const handleForceReturn = async (loan: Loan) => {
    const batch = writeBatch(db);
    const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    batch.update(doc(db, 'loans', loan.id), {
      status: 'returned',
      returnedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const book = books.find((b) => b.id === loan.bookId);
    if (book) {
      batch.update(doc(db, 'books', book.id), {
        availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
        updatedAt: serverTimestamp(),
      });
    }
    const mem = members.find((m) => m.uid === loan.memberId);
    if (mem) {
      batch.update(doc(db, 'members', mem.uid), {
        activeLoansCount: Math.max(0, mem.activeLoansCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      memberId: loan.memberId,
      loanId: loan.id,
      bookId: loan.bookId,
      bookTitle: loan.bookTitle,
      type: 'returned',
      titleId: `Pengembalian Dikonfirmasi Admin: ${loan.bookTitle}`,
      titleEn: `Return Processed by Admin: ${loan.bookTitleEn}`,
      messageId: `Pinjaman ${loan.loanCode} telah diselesaikan oleh administrator.`,
      messageEn: `Loan ${loan.loanCode} has been marked returned by an administrator.`,
      isRead: false,
      dueDate: loan.dueDate,
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      await Promise.all([loadAdminCollections(), onRefreshBooks()]);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `loans/${loan.id}`);
    }
  };

  const handleReviewApplication = async (
    app: AdminApplication,
    decision: 'approved' | 'rejected'
  ) => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'adminApplications', app.uid), {
      status: decision,
      reviewedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    if (decision === 'approved') {
      batch.set(doc(db, 'admins', app.uid), {
        uid: app.uid,
        email: app.email,
        fullName: app.fullName,
        role: 'librarian_admin',
        department: app.department,
        approvedBy: user.uid,
        clearanceId: app.challengeId,
        createdAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      setApplications((prev) =>
        prev.map((a) => (a.uid === app.uid ? { ...a, status: decision, reviewedBy: user.uid } : a))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `adminApplications/${app.uid}`);
    }
  };

  const activeLoans = allLoans.filter((l) => l.status !== 'returned');
  const overdueLoans = activeLoans.filter((l) => {
    const d = l.dueDate instanceof Timestamp ? l.dueDate.toDate() : new Date(l.dueDate);
    return d.getTime() < Date.now();
  });
  const pendingApps = applications.filter((a) => a.status === 'pending_review');
  const totalCopies = books.reduce((s, b) => s + b.totalCopies, 0);

  const adminDisplayName =
    adminRecord?.fullName || member?.fullName || user.displayName || 'Admin';
  const adminAvatar = adminRecord?.avatarUrl || member?.avatarUrl || '';

  const handleAdminPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileErr('');
    setSavedProfile(false);
    try {
      const resized = await resizeAvatarFile(file, 160);
      setProfileAvatarUrl(resized);
    } catch (error) {
      setProfileErr(error instanceof Error ? error.message : 'Failed to process image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr('');
    setSavedProfile(false);
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        username: profileUsername.trim(),
        fullName: profileFullName.trim(),
        department: profileDept.trim() || 'Kepala Perpustakaan',
        phone: profilePhone.trim(),
        institution: profileInst.trim(),
        preferredLang: profileLang,
        avatarUrl: profileAvatarUrl,
      });
      setSavedProfile(true);
    } catch (error) {
      setProfileErr(error instanceof Error ? error.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[var(--border-hairline)] pb-6">
        <div className="flex items-start sm:items-center gap-4">
          <ProfileAvatar
            name={adminDisplayName}
            avatarUrl={adminAvatar}
            size="lg"
          />
          <div>
            <p className="text-xs font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
              {adminRecord?.role === 'super_admin' ? 'Super Admin' : 'Librarian Admin'}
              {member?.username ? ` · @${member.username}` : ''}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)] mt-0.5">
              {t.adminPortal.title}
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">{t.adminPortal.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap cursor-pointer"
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>{t.adminPortal.tabs.profile}</span>
          </button>
          <button
            type="button"
            onClick={onSwitchToUserView}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap cursor-pointer"
          >
            <span>{lang === 'id' ? 'Tampilan Pengguna' : 'User View'}</span>
          </button>
          <button
            type="button"
            onClick={onSyncInitialCatalog}
            className="px-4 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap cursor-pointer"
          >
            {t.catalog.syncCatalogBtn}
          </button>
        </div>
      </div>

      {/* Admin Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-hairline)] pb-4">
        {(
          [
            { id: 'overview', label: t.adminPortal.tabs.overview },
            { id: 'books', label: t.adminPortal.tabs.books },
            { id: 'members', label: t.adminPortal.tabs.members },
            { id: 'loans', label: t.adminPortal.tabs.loans },
            {
              id: 'approvals',
              label: `${t.adminPortal.tabs.approvals} (${pendingApps.length})`,
            },
            { id: 'profile', label: t.adminPortal.tabs.profile },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)] border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {adminError && (
        <div className="p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400">
          {adminError}
        </div>
      )}

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: t.adminPortal.kpiTotalBooks, value: books.length },
              { label: t.adminPortal.kpiTotalCopies, value: totalCopies },
              { label: t.adminPortal.kpiActiveLoans, value: activeLoans.length },
              { label: t.adminPortal.kpiOverdueLoans, value: overdueLoans.length },
              { label: t.adminPortal.kpiMembers, value: members.length },
              { label: t.adminPortal.kpiPendingAdmins, value: pendingApps.length },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="p-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
              >
                <p className="text-xs text-[var(--text-muted)]">{kpi.label}</p>
                <p className="font-mono-tabular text-3xl font-semibold text-[var(--text-primary)] mt-2">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Institutional Master Enrollment Key Configurator */}
          {masterKeyStatus && (
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                <h2 className="font-display text-2xl font-semibold">
                  {t.adminPortal.setupMasterKeyTitle}
                </h2>
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
                {t.adminPortal.setupMasterKeyDesc}
              </p>

              {masterKeyStatus.configured ? (
                <p className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="w-4 h-4" />
                  <span>
                    {t.adminPortal.masterKeyReady} ({masterKeyStatus.source})
                  </span>
                </p>
              ) : (
                <form onSubmit={handleSaveMasterKey} className="flex flex-col sm:flex-row gap-3 max-w-xl">
                  <input
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    value={newMasterKey}
                    onChange={(e) => setNewMasterKey(e.target.value)}
                    placeholder="min. 12 karakter / chars..."
                    className="flex-1 px-3.5 py-2 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] whitespace-nowrap cursor-pointer"
                  >
                    {t.adminPortal.setMasterKeyBtn}
                  </button>
                </form>
              )}
              {masterKeyMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">{masterKeyMsg}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* BOOKS TAB */}
      {tab === 'books' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openAddBook}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.adminPortal.addBook}</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-surface)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <th className="py-3 px-4 font-medium">Call No.</th>
                  <th className="py-3 px-4 font-medium">{lang === 'id' ? 'Judul' : 'Title'}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'id' ? 'Penulis' : 'Author'}</th>
                  <th className="py-3 px-4 font-medium">{lang === 'id' ? 'Kategori' : 'Category'}</th>
                  <th className="py-3 px-4 font-medium text-right">{lang === 'id' ? 'Stok' : 'Stock'}</th>
                  <th className="py-3 px-4 font-medium text-right">{lang === 'id' ? 'Aksi' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {books.map((book) => (
                  <tr key={book.id} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">{book.callNumber}</td>
                    <td className="py-3 px-4 font-medium text-[var(--text-primary)]">
                      <div className="flex items-center gap-3">
                        <BookCover
                          book={book}
                          lang={lang}
                          className="w-8 h-11 rounded border border-[var(--border-hairline)] shrink-0"
                        />
                        <span className="line-clamp-2">
                          {lang === 'en' ? book.titleEn : book.title}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{book.author}</td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">
                      {CATEGORY_LABELS[book.category][lang]}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right">
                      {book.availableCopies}/{book.totalCopies}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditBook(book)}
                        className="px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                      >
                        {t.adminPortal.editBook}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBook(book.id)}
                        className="px-2.5 py-1 rounded border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MEMBERS TAB */}
      {tab === 'members' && (
        <div className="overflow-x-auto border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-surface)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">{t.memberPortal.memberCode}</th>
                <th className="py-3 px-4 font-medium">{t.auth.fullName}</th>
                <th className="py-3 px-4 font-medium">Email</th>
                <th className="py-3 px-4 font-medium">{t.memberPortal.tier}</th>
                <th className="py-3 px-4 font-medium text-right">{t.memberPortal.activeLoans}</th>
                <th className="py-3 px-4 font-medium">{t.memberPortal.status}</th>
                <th className="py-3 px-4 font-medium text-right">{lang === 'id' ? 'Aksi' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loadingAdminData ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[var(--text-muted)]">
                    ...
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.uid} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="py-3 px-4 font-mono-tabular">{m.memberCode}</td>
                    <td className="py-3 px-4 font-medium text-[var(--text-primary)]">
                      <div>{m.fullName}</div>
                      {m.username && (
                        <div className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                          @{m.username}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-secondary)]">{m.email}</td>
                    <td className="py-3 px-4">
                      <select
                        value={m.membershipTier}
                        onChange={(e) =>
                          handleChangeMemberTier(m, e.target.value as MembershipTier)
                        }
                        className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                      >
                        <option value="standard">{t.memberPortal.tierStandard}</option>
                        <option value="researcher">{t.memberPortal.tierResearcher}</option>
                        <option value="faculty">{t.memberPortal.tierFaculty}</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right">
                      {m.activeLoansCount}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          m.status === 'active'
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-red-600 dark:text-red-400 font-medium'
                        }
                      >
                        {m.status === 'active'
                          ? t.memberPortal.activeStatus
                          : t.memberPortal.suspendedStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleMemberStatus(m)}
                        className="px-3 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                      >
                        {t.adminPortal.toggleSuspend}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* LOANS TAB */}
      {tab === 'loans' && (
        <div className="overflow-x-auto border border-[var(--border-hairline)] rounded-lg bg-[var(--bg-surface)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                <th className="py-3 px-4 font-medium">{t.loans.loanCode}</th>
                <th className="py-3 px-4 font-medium">{lang === 'id' ? 'Anggota' : 'Member'}</th>
                <th className="py-3 px-4 font-medium">{lang === 'id' ? 'Buku' : 'Book'}</th>
                <th className="py-3 px-4 font-medium">{t.loans.dueOn}</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">{lang === 'id' ? 'Aksi' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {allLoans.map((loan) => {
                const due =
                  loan.dueDate instanceof Timestamp
                    ? loan.dueDate.toDate()
                    : new Date(loan.dueDate);
                return (
                  <tr key={loan.id} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="py-3 px-4 font-mono-tabular">{loan.loanCode}</td>
                    <td className="py-3 px-4">
                      {loan.memberName} ({loan.memberCode})
                    </td>
                    <td className="py-3 px-4 font-medium">
                      {lang === 'en' ? loan.bookTitleEn : loan.bookTitle}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular">
                      {due.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US')}
                    </td>
                    <td className="py-3 px-4 font-medium">{loan.status}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {loan.status !== 'returned' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSendReminder(loan)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                          >
                            <BellRing className="w-3 h-3" />
                            <span>{t.adminPortal.sendReminder}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleForceReturn(loan)}
                            className="px-2.5 py-1 rounded bg-[var(--accent-bg)] text-[var(--accent-fg)] cursor-pointer"
                          >
                            {t.adminPortal.forceReturn}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ADMIN VERIFICATION QUEUE TAB */}
      {tab === 'approvals' && (
        <div className="space-y-4">
          {applications.length === 0 ? (
            <div className="p-10 text-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-muted)]">
              {t.adminPortal.noPendingApprovals}
            </div>
          ) : (
            applications.map((app) => (
              <div
                key={app.uid}
                className="p-6 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {app.employeeId} · {app.department}
                    </p>
                    <h3 className="font-display text-2xl font-semibold">{app.fullName}</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {app.email} · Penjamin: {app.supervisorEmail}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold uppercase px-3 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] self-start">
                    {app.status}
                  </span>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {app.justification}
                </p>

                <div className="text-[11px] font-mono-tabular text-[var(--text-muted)] break-all">
                  Clearance: {app.clearanceSignature} · TOTP: {String(app.totpVerified)} · MasterKey:{' '}
                  {String(app.masterKeyVerified)}
                </div>

                {app.status === 'pending_review' && (
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleReviewApplication(app, 'approved')}
                      className="px-4 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
                    >
                      {t.adminPortal.approveAdmin}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewApplication(app, 'rejected')}
                      className="px-4 py-2 text-xs font-medium rounded-md border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                    >
                      {t.adminPortal.rejectAdmin}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ADMIN PROFILE TAB (Synchronized with User Profile) */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[#081326] text-slate-100 p-7 space-y-6">
              <div className="flex items-center gap-4">
                <ProfileAvatar
                  name={profileFullName || adminDisplayName}
                  avatarUrl={profileAvatarUrl}
                  size="lg"
                  className="border-white/25"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-mono-tabular uppercase tracking-widest text-slate-400">
                    {adminRecord?.role === 'super_admin' ? 'Super Admin' : 'Administrator'}
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-1 truncate">
                    {profileFullName || adminDisplayName}
                  </h2>
                  {profileUsername && (
                    <p className="font-mono-tabular text-xs text-slate-300 mt-0.5 truncate">
                      @{profileUsername}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-5 border-t border-white/15 text-xs">
                <div>
                  <p className="text-slate-400">
                    {lang === 'id' ? 'Departemen' : 'Department'}
                  </p>
                  <p className="font-medium mt-1">{profileDept}</p>
                </div>
                <div>
                  <p className="text-slate-400">Clearance ID</p>
                  <p className="font-mono-tabular text-xs mt-1 truncate">
                    {adminRecord?.clearanceId || 'SUPER-ADMIN'}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-slate-300 leading-relaxed border-t border-white/15 pt-4">
                {lang === 'id'
                  ? 'Perubahan foto profil, nama, dan username di sini otomatis tersinkron ke tampilan Pengguna maupun tampilan Admin.'
                  : 'Profile photo, name, and username updates sync automatically across both Admin and User views.'}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleSaveAdminProfile}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6"
            >
              <h2 className="font-display text-2xl font-semibold">
                {t.adminPortal.tabs.profile}
              </h2>

              {profileErr && (
                <p className="text-xs text-red-600 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-3 py-2">
                  {profileErr}
                </p>
              )}
              {savedProfile && (
                <p className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded px-3 py-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t.memberPortal.savedSuccess}</span>
                </p>
              )}

              {/* Avatar Uploader */}
              <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-[var(--border-hairline)]">
                <ProfileAvatar
                  name={profileFullName || adminDisplayName}
                  avatarUrl={profileAvatarUrl}
                  size="lg"
                />
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {lang === 'id' ? 'Foto Profil Admin & Pengguna' : 'Admin & User Profile Photo'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={adminAvatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAdminPhotoSelect}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => adminAvatarInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{lang === 'id' ? 'Ganti Foto' : 'Change Photo'}</span>
                    </button>
                    {profileAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => setProfileAvatarUrl('')}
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
                    value={profileUsername}
                    onChange={(e) => setProfileUsername(e.target.value.replace(/\s+/g, ''))}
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
                    value={profileFullName}
                    onChange={(e) => setProfileFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    {t.adminRegister.departmentLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={profileDept}
                    onChange={(e) => setProfileDept(e.target.value)}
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
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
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
                    value={profileInst}
                    onChange={(e) => setProfileInst(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    {lang === 'id' ? 'Bahasa Pilihan' : 'Preferred Language'}
                  </label>
                  <select
                    value={profileLang}
                    onChange={(e) => setProfileLang(e.target.value as Lang)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                  >
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? '...' : t.actions.save}
              </button>
            </form>

            <AccountSecuritySection
              lang={lang}
              currentEmail={user.email || adminRecord?.email || member?.email || ''}
              hasPasswordProvider={hasPasswordProvider}
              onChangeEmail={onChangeEmail}
              onChangePassword={onChangePassword}
            />

            <DeleteAccountSection
              lang={lang}
              accountType="admin"
              activeLoansCount={member?.activeLoansCount ?? 0}
              hasPasswordProvider={hasPasswordProvider}
              onDeleteAccount={onDeleteAccount}
            />
          </div>
        </div>
      )}

      {/* Book Add/Edit Modal */}
      {bookModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveBook}
            className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 sm:p-8 space-y-6"
          >
            <button
              type="button"
              onClick={() => setBookModalOpen(false)}
              className="absolute top-4 right-4 p-2 rounded border border-[var(--border-hairline)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="font-display text-2xl font-semibold">
              {editingBook ? t.adminPortal.editBook : t.adminPortal.addBook}
            </h2>

            {/* Interactive Cover Upload & Adjust Studio */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                {/* Live 3:4 Cover Preview */}
                <div className="shrink-0 mx-auto sm:mx-0 space-y-1.5">
                  <p className="text-[11px] font-medium text-[var(--text-muted)] text-center sm:text-left">
                    {lang === 'id' ? 'Pratinjau Sampul (3:4)' : 'Cover Preview (3:4)'}
                  </p>
                  <BookCover
                    book={{
                      title: bookForm.title || (lang === 'id' ? 'Judul Koleksi Baru' : 'New Book Title'),
                      titleEn: bookForm.titleEn || bookForm.title || 'New Book Title',
                      author: bookForm.author || (lang === 'id' ? 'Nama Penulis' : 'Author Name'),
                      callNumber: bookForm.callNumber || '001.1 AKS',
                      category: bookForm.category,
                      coverImage: bookForm.coverImage,
                      coverVariant: bookForm.coverVariant,
                      coverAdjust: bookForm.coverAdjust,
                      publishedYear: Number(bookForm.publishedYear) || 2026,
                    }}
                    lang={lang}
                    className="w-36 aspect-[3/4] rounded border border-[var(--border-hairline)]"
                  />
                </div>

                {/* Upload, URL, & Adjust Controls */}
                <div className="flex-1 w-full space-y-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {lang === 'id' ? 'Sampul Koleksi (Add & Adjust Cover)' : 'Book Cover (Add & Adjust)'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={coverFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleCoverFileSelect}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => coverFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] font-medium cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>{lang === 'id' ? 'Unggah Cover' : 'Upload Cover'}</span>
                      </button>
                      {bookForm.coverImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setCoverError('');
                            setBookForm((prev) => ({
                              ...prev,
                              coverImage: '',
                              coverAdjust: formatCoverAdjust(DEFAULT_COVER_ADJUST),
                            }));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'id' ? 'Hapus' : 'Remove'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {coverError && (
                    <p className="text-xs text-red-600 dark:text-red-400 border border-red-500/30 bg-red-500/10 rounded px-2.5 py-1.5">
                      {coverError}
                    </p>
                  )}

                  <div>
                    <label className="block mb-1 text-[11px] text-[var(--text-secondary)]">
                      {lang === 'id'
                        ? 'Atau tempel tautan gambar sampul (opsional)'
                        : 'Or paste cover image URL (optional)'}
                    </label>
                    <input
                      type="text"
                      value={bookForm.coverImage.startsWith('data:image/') ? '' : bookForm.coverImage}
                      onChange={(e) => {
                        setCoverError('');
                        setBookForm({ ...bookForm, coverImage: e.target.value });
                      }}
                      placeholder={
                        bookForm.coverImage.startsWith('data:image/')
                          ? lang === 'id'
                            ? '[Gambar sampul terunggah — gunakan kontrol di bawah untuk menyesuaikan]'
                            : '[Uploaded cover image — use controls below to adjust]'
                          : 'https://example.com/cover.jpg'
                      }
                      className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    />
                  </div>

                  {/* Adjust Controls when a custom cover image is present */}
                  {bookForm.coverImage ? (
                    <div className="pt-2 border-t border-[var(--border-hairline)] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex p-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                          <button
                            type="button"
                            onClick={() => updateCoverAdjust({ fit: 'cover' })}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                              currentCoverAdjust.fit === 'cover'
                                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {lang === 'id' ? 'Isi Penuh (Cover)' : 'Fill (Cover)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCoverAdjust({ fit: 'contain' })}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                              currentCoverAdjust.fit === 'contain'
                                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {lang === 'id' ? 'Utuh (Contain)' : 'Fit (Contain)'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => updateCoverAdjust(DEFAULT_COVER_ADJUST)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[11px] hover:bg-[var(--bg-elevated)] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{lang === 'id' ? 'Reset Posisi' : 'Reset'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                            <span>Zoom</span>
                            <span className="font-mono-tabular">{currentCoverAdjust.zoom}%</span>
                          </div>
                          <input
                            type="range"
                            min={80}
                            max={220}
                            step={5}
                            value={currentCoverAdjust.zoom}
                            onChange={(e) => updateCoverAdjust({ zoom: Number(e.target.value) })}
                            className="w-full accent-[var(--text-primary)] cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                            <span>{lang === 'id' ? 'Geser Kiri-Kanan' : 'Horizontal (X)'}</span>
                            <span className="font-mono-tabular">{currentCoverAdjust.x}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={currentCoverAdjust.x}
                            onChange={(e) => updateCoverAdjust({ x: Number(e.target.value) })}
                            className="w-full accent-[var(--text-primary)] cursor-pointer"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                            <span>{lang === 'id' ? 'Geser Atas-Bawah' : 'Vertical (Y)'}</span>
                            <span className="font-mono-tabular">{currentCoverAdjust.y}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={currentCoverAdjust.y}
                            onChange={(e) => updateCoverAdjust({ y: Number(e.target.value) })}
                            className="w-full accent-[var(--text-primary)] cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Monotone Editorial Cover Variant Selector */
                    <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {lang === 'id'
                          ? 'Atau pilih tema & motif sampul editorial bawaan:'
                          : 'Or choose a monotone editorial cover style:'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {COVER_VARIANT_OPTIONS.map((variant) => {
                          const selected = bookForm.coverVariant === variant.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() =>
                                setBookForm((prev) => ({ ...prev, coverVariant: variant.id }))
                              }
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                                selected
                                  ? 'border-[var(--text-primary)] bg-[var(--bg-canvas)] font-semibold text-[var(--text-primary)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-xs border border-white/25 shrink-0"
                                style={{ backgroundColor: variant.bg }}
                              />
                              <span>{lang === 'en' ? variant.labelEn : variant.labelId}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block mb-1 font-medium">Judul (ID) *</label>
                <input
                  required
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Title (EN) *</label>
                <input
                  required
                  value={bookForm.titleEn}
                  onChange={(e) => setBookForm({ ...bookForm, titleEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Author *</label>
                <input
                  required
                  value={bookForm.author}
                  onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Category *</label>
                <select
                  value={bookForm.category}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, category: e.target.value as BookCategory })
                  }
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                >
                  {Object.keys(CATEGORY_LABELS).map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c as BookCategory][lang]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block mb-1 font-medium">ISBN *</label>
                <input
                  required
                  minLength={5}
                  value={bookForm.isbn}
                  onChange={(e) => setBookForm({ ...bookForm, isbn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono-tabular"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Call Number *</label>
                <input
                  required
                  minLength={2}
                  value={bookForm.callNumber}
                  onChange={(e) => setBookForm({ ...bookForm, callNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono-tabular"
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">Publisher *</label>
                <input
                  required
                  value={bookForm.publisher}
                  onChange={(e) => setBookForm({ ...bookForm, publisher: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block mb-1 font-medium">Year</label>
                  <input
                    type="number"
                    required
                    min={1400}
                    max={2100}
                    value={bookForm.publishedYear}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, publishedYear: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Total</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500}
                    value={bookForm.totalCopies}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, totalCopies: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Avail</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={bookForm.totalCopies}
                    value={bookForm.availableCopies}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, availableCopies: Number(e.target.value) })
                    }
                    className="w-full px-2 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono-tabular"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block mb-1 font-medium">Sinopsis (ID, min 10 chars) *</label>
                <textarea
                  required
                  minLength={10}
                  rows={2}
                  value={bookForm.synopsisId}
                  onChange={(e) => setBookForm({ ...bookForm, synopsisId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block mb-1 font-medium">Synopsis (EN, min 10 chars) *</label>
                <textarea
                  required
                  minLength={10}
                  rows={2}
                  value={bookForm.synopsisEn}
                  onChange={(e) => setBookForm({ ...bookForm, synopsisEn: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBookModalOpen(false)}
                className="px-4 py-2 text-xs rounded-md border border-[var(--border-hairline)] cursor-pointer"
              >
                {t.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={savingBook}
                className="px-5 py-2 text-xs font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] cursor-pointer"
              >
                {savingBook ? '...' : t.adminPortal.saveBook}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
