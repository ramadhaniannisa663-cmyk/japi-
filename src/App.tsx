import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateEmail,
  updatePassword,
  updateProfile,
  User,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BellRing } from 'lucide-react';
import {
  auth,
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { INITIAL_BOOKS } from './data/seedCatalog';
import { getCopy } from './i18n/translations';
import { AdminRecord, Book, Lang, Loan, Member, NotificationItem, ThemeMode } from './types/library';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppView, Header } from './components/Header';
import { UtilityToolbar } from './components/UtilityToolbar';
import { CatalogView } from './components/CatalogView';
import { BookDetailModal, MAX_ACTIVE_LOANS } from './components/BookDetailModal';
import { LoansView } from './components/LoansView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { AuthModal } from './components/AuthModal';
import { LoginPortalView } from './components/LoginPortalView';
import { MemberPortalView } from './components/MemberPortalView';
import { EmailChangeResult } from './components/AccountSecuritySection';
import { AdminRegisterView } from './components/AdminRegisterView';
import { AdminPortalView } from './components/AdminPortalView';

function viewFromPath(pathname: string): AppView {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/login') return 'login';
  if (clean === '/admin/login') return 'admin-login';
  if (clean === '/admin/register') return 'admin-register';
  if (clean === '/admin') return 'admin';
  if (clean === '/loans') return 'loans';
  if (clean === '/member') return 'member';
  return 'catalog';
}

function pathForView(view: AppView): string {
  switch (view) {
    case 'login':
      return '/login';
    case 'admin-login':
      return '/admin/login';
    case 'admin-register':
      return '/admin/register';
    case 'admin':
      return '/admin';
    case 'loans':
      return '/loans';
    case 'member':
      return '/member';
    default:
      return '/';
  }
}

function LibraryApp() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem('aksara_lang');
    return saved === 'en' ? 'en' : 'id';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('aksara_theme');
    return saved === 'light' || saved === 'black' || saved === 'navy' ? saved : 'navy';
  });

  const [activeView, setActiveView] = useState<AppView>(() =>
    typeof window !== 'undefined' ? viewFromPath(window.location.pathname) : 'catalog'
  );
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [needsProfileCompletion, setNeedsProfileCompletion] = useState(false);

  const [books, setBooks] = useState<Book[]>([]);
  const [booksLoading, setBooksLoading] = useState(true);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loansLoading, setLoansLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const reminderProcessedRef = useRef<Set<string>>(new Set());
  const autoSeededRef = useRef(false);

  const t = getCopy(lang);

  // Sync theme on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    } else {
      root.classList.add('dark');
      root.setAttribute('data-theme', theme);
    }
    localStorage.setItem('aksara_theme', theme);
  }, [theme]);

  // Sync language preference
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('aksara_lang', lang);
  }, [lang]);

  const navigateView = useCallback((view: AppView) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      const targetPath = pathForView(view);
      if (window.location.pathname !== targetPath) {
        try {
          window.history.pushState(null, '', targetPath);
        } catch {
          // ignore sandbox history restriction
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePop = () => {
      setActiveView(viewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  // Initial Firestore connectivity test
  useEffect(() => {
    testConnection();
  }, []);

  const loadBooks = useCallback(async () => {
    setBooksLoading(true);
    try {
      const q = query(
        collection(db, 'books'),
        where('isPublished', '==', true),
        limit(50)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        setBooks(INITIAL_BOOKS as Book[]);
        setIsPreviewMode(true);
      } else {
        setBooks(snap.docs.map((d) => d.data() as Book));
        setIsPreviewMode(false);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'books');
    } finally {
      setBooksLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const syncInitialCatalog = useCallback(async () => {
    if (!isAdmin) return;
    const batch = writeBatch(db);
    for (const b of INITIAL_BOOKS) {
      batch.set(doc(db, 'books', b.id), {
        ...b,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      localStorage.setItem('aksara_catalog_seeded', 'true');
      await loadBooks();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'books');
    }
  }, [isAdmin, loadBooks]);

  // Auto-seed catalog once when Admin logs in and Firestore catalog is empty
  useEffect(() => {
    if (
      isAdmin &&
      isPreviewMode &&
      !booksLoading &&
      !autoSeededRef.current &&
      localStorage.getItem('aksara_catalog_seeded') !== 'true'
    ) {
      autoSeededRef.current = true;
      syncInitialCatalog();
    }
  }, [isAdmin, isPreviewMode, booksLoading, syncInitialCatalog]);

  const loadMemberLoans = useCallback(async (uid: string) => {
    setLoansLoading(true);
    try {
      const q = query(collection(db, 'loans'), where('memberId', '==', uid), limit(50));
      const snap = await getDocs(q);
      const loaded = snap.docs.map((d) => d.data() as Loan);
      loaded.sort((a, b) => {
        const aTime = a.borrowedAt instanceof Timestamp ? a.borrowedAt.toMillis() : 0;
        const bTime = b.borrowedAt instanceof Timestamp ? b.borrowedAt.toMillis() : 0;
        return bTime - aTime;
      });
      setLoans(loaded);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'loans');
    } finally {
      setLoansLoading(false);
    }
  }, []);

  // Auth Readiness Gate (non-blocking verification: users enter immediately and can verify email in profile)
  const syncAuthenticatedUser = useCallback(
    async (currentUser: User | null) => {
      setUser(currentUser);
      if (!currentUser) {
        setIsAdmin(false);
        setAdminRecord(null);
        setMember(null);
        setLoans([]);
        setNotifications([]);
        setNeedsEmailVerification(false);
        setNeedsProfileCompletion(false);
        setAuthReady(true);
        return;
      }

      setNeedsEmailVerification(false);

      try {
        const isBootstrappedSuperAdmin =
          Boolean(currentUser.emailVerified) &&
          currentUser.email === BOOTSTRAP_SUPER_ADMIN_EMAIL;

        const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
        const adminFlag = isBootstrappedSuperAdmin || adminDoc.exists();
        setIsAdmin(adminFlag);
        if (adminDoc.exists()) {
          const admData = adminDoc.data() as AdminRecord;
          if (currentUser.email && admData.email !== currentUser.email) {
            try {
              await updateDoc(doc(db, 'admins', currentUser.uid), {
                email: currentUser.email,
              });
              admData.email = currentUser.email;
            } catch {
              // ignore if token email not yet refreshed
            }
          }
          setAdminRecord(admData);
        } else if (isBootstrappedSuperAdmin) {
          setAdminRecord({
            uid: currentUser.uid,
            email: currentUser.email || '',
            fullName: currentUser.displayName || 'Super Admin',
            role: 'super_admin',
            department: 'Kepala Perpustakaan',
            approvedBy: 'system',
            clearanceId: 'BOOTSTRAP-SUPER-ADMIN',
          });
        } else {
          setAdminRecord(null);
        }

        const memberSnap = await getDoc(doc(db, 'members', currentUser.uid));
        if (memberSnap.exists()) {
          const memData = memberSnap.data() as Member;
          if (currentUser.email && memData.email !== currentUser.email) {
            try {
              await updateDoc(doc(db, 'members', currentUser.uid), {
                email: currentUser.email,
                updatedAt: serverTimestamp(),
              });
              memData.email = currentUser.email;
            } catch {
              // ignore if token email not yet refreshed
            }
          }
          setMember(memData);
          setNeedsProfileCompletion(false);
          setAuthModalOpen(false);
          await loadMemberLoans(currentUser.uid);
        } else {
          // Check pending profile from email/username signup or auto-provision cleanly
          const pendingKey = `aksara_pending_profile_${currentUser.uid}`;
          const pendingRaw = localStorage.getItem(pendingKey);
          let username = '';
          let fullName = currentUser.displayName || '';
          let phone = '';
          let institution = '';

          if (pendingRaw) {
            try {
              const pending = JSON.parse(pendingRaw) as {
                username: string;
                fullName: string;
                phone?: string;
                institution?: string;
              };
              username = pending.username || '';
              fullName = pending.fullName || fullName;
              phone = pending.phone || '';
              institution = pending.institution || '';
            } catch {
              // ignore malformed storage
            }
          }

          if (!username && currentUser.email) {
            const rawPrefix = currentUser.email
              .split('@')[0]
              .replace(/[^a-zA-Z0-9_.-]/g, '')
              .slice(0, 24);
            username = rawPrefix.length >= 3 ? rawPrefix : `user_${currentUser.uid.slice(0, 6)}`;
          }
          if (!fullName || fullName.trim().length < 2) {
            fullName = username || 'Pemustaka Aksara';
          }

          const memberCode = `AX-${new Date().getFullYear()}-${String(
            Math.floor(1000 + Math.random() * 9000)
          )}`;
          await setDoc(doc(db, 'members', currentUser.uid), {
            uid: currentUser.uid,
            username,
            memberCode,
            fullName: fullName.trim(),
            email: currentUser.email || '',
            phone,
            institution,
            membershipTier: 'standard',
            status: 'active',
            preferredLang: lang,
            activeLoansCount: 0,
            totalBorrowedCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          localStorage.removeItem(pendingKey);

          const createdSnap = await getDoc(doc(db, 'members', currentUser.uid));
          if (createdSnap.exists()) {
            setMember(createdSnap.data() as Member);
            setNeedsProfileCompletion(false);
            setAuthModalOpen(false);
            await loadMemberLoans(currentUser.uid);
          } else {
            setMember(null);
            setNeedsProfileCompletion(true);
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `members/${currentUser.uid}`);
      } finally {
        setAuthReady(true);
      }
    },
    [lang, loadMemberLoans]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      syncAuthenticatedUser(currentUser);
    });
    return unsub;
  }, [syncAuthenticatedUser]);

  // Live Notifications Listener (gated on authReady + uid)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const notifQuery = query(
      collection(db, 'notifications'),
      where('memberId', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      notifQuery,
      (snapshot) => {
        const items = snapshot.docs.map((d) => d.data() as NotificationItem);
        items.sort((a, b) => {
          const aTime = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
          const bTime = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
          return bTime - aTime;
        });
        setNotifications(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  // Automated Due-Soon / Overdue Return Reminder Engine
  useEffect(() => {
    if (!authReady || !uid || loans.length === 0) return;

    const checkReminders = async () => {
      const nowMs = Date.now();
      for (const loan of loans) {
        if (loan.status === 'returned') continue;
        const dueDateObj =
          loan.dueDate instanceof Timestamp ? loan.dueDate.toDate() : new Date(loan.dueDate);
        const diffHours = (dueDateObj.getTime() - nowMs) / 3_600_000;

        if (diffHours < 0) {
          const key = `overdue:${loan.id}`;
          const alreadyNotified =
            reminderProcessedRef.current.has(key) ||
            notifications.some((n) => n.loanId === loan.id && n.type === 'overdue');

          if (!alreadyNotified) {
            reminderProcessedRef.current.add(key);
            const notifId = `notif_od_${loan.id}`;
            try {
              if (loan.status === 'borrowed') {
                await updateDoc(doc(db, 'loans', loan.id), {
                  status: 'overdue',
                  updatedAt: serverTimestamp(),
                });
              }
              await setDoc(doc(db, 'notifications', notifId), {
                id: notifId,
                memberId: uid,
                loanId: loan.id,
                bookId: loan.bookId,
                bookTitle: loan.bookTitle,
                type: 'overdue',
                titleId: `Batas Pengembalian Terlewati: ${loan.bookTitle}`,
                titleEn: `Overdue Return Notice: ${loan.bookTitleEn}`,
                messageId: `Pinjaman ${loan.loanCode} telah melewati jatuh tempo. Segera lakukan pengembalian otomatis.`,
                messageEn: `Loan ${loan.loanCode} is past its due date. Please complete automated return promptly.`,
                isRead: false,
                dueDate: loan.dueDate,
                createdAt: serverTimestamp(),
              });
              if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                new Notification(
                  lang === 'en'
                    ? `Overdue: ${loan.bookTitleEn}`
                    : `Terlambat Dikembalikan: ${loan.bookTitle}`
                );
              }
            } catch {
              // ignore duplicate write races
            }
          }
        } else if (diffHours <= 72) {
          const key = `due_soon:${loan.id}`;
          const alreadyNotified =
            reminderProcessedRef.current.has(key) ||
            notifications.some((n) => n.loanId === loan.id && n.type === 'due_soon');
          if (!alreadyNotified) {
            reminderProcessedRef.current.add(key);
            const notifId = `notif_ds_${loan.id}`;
            try {
              await setDoc(doc(db, 'notifications', notifId), {
                id: notifId,
                memberId: uid,
                loanId: loan.id,
                bookId: loan.bookId,
                bookTitle: loan.bookTitle,
                type: 'due_soon',
                titleId: `Pengingat Jatuh Tempo: ${loan.bookTitle}`,
                titleEn: `Upcoming Return Reminder: ${loan.bookTitleEn}`,
                messageId: `Pinjaman ${loan.loanCode} akan jatuh tempo dalam ${Math.max(1, Math.ceil(diffHours / 24))} hari.`,
                messageEn: `Loan ${loan.loanCode} is due in ${Math.max(1, Math.ceil(diffHours / 24))} day(s).`,
                isRead: false,
                dueDate: loan.dueDate,
                createdAt: serverTimestamp(),
              });
            } catch {
              // ignore
            }
          }
        }
      }
    };

    checkReminders();
  }, [authReady, uid, loans, notifications, lang]);

  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const handleEmailRegister = async (data: {
    username: string;
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    institution?: string;
  }) => {
    const cred = await createUserWithEmailAndPassword(auth, data.email, data.password);
    await updateProfile(cred.user, { displayName: data.fullName });
    localStorage.setItem(
      `aksara_pending_profile_${cred.user.uid}`,
      JSON.stringify({
        username: data.username,
        fullName: data.fullName,
        phone: data.phone || '',
        institution: data.institution || '',
      })
    );
    const memberCode = `AX-${new Date().getFullYear()}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`;
    await setDoc(doc(db, 'members', cred.user.uid), {
      uid: cred.user.uid,
      username: data.username,
      memberCode,
      fullName: data.fullName,
      email: cred.user.email || data.email,
      phone: data.phone || '',
      institution: data.institution || '',
      membershipTier: 'standard',
      status: 'active',
      preferredLang: lang,
      activeLoansCount: 0,
      totalBorrowedCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    localStorage.removeItem(`aksara_pending_profile_${cred.user.uid}`);
    await syncAuthenticatedUser(cred.user);
  };

  const handlePasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const handleRefreshVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    if (auth.currentUser.emailVerified) {
      await syncAuthenticatedUser(auth.currentUser);
      return true;
    }
    return false;
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    navigateView('catalog');
  };

  const handleCompleteMemberProfile = async (data: {
    username: string;
    fullName: string;
    phone: string;
    institution: string;
  }) => {
    if (!user) return;
    const memberCode = `AX-${new Date().getFullYear()}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`;
    const docData = {
      uid: user.uid,
      username: data.username,
      memberCode,
      fullName: data.fullName,
      email: user.email || '',
      phone: data.phone,
      institution: data.institution,
      membershipTier: 'standard' as const,
      status: 'active' as const,
      preferredLang: lang,
      activeLoansCount: 0,
      totalBorrowedCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'members', user.uid), docData);
      const snap = await getDoc(doc(db, 'members', user.uid));
      if (snap.exists()) {
        setMember(snap.data() as Member);
      }
      setNeedsProfileCompletion(false);
      await loadMemberLoans(user.uid);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `members/${user.uid}`);
    }
  };

  const handleUpdateMemberProfile = async (data: {
    username: string;
    fullName: string;
    phone: string;
    institution: string;
    preferredLang: Lang;
    avatarUrl?: string;
  }) => {
    if (!user) return;
    const nextAvatar = data.avatarUrl ?? '';
    try {
      await updateDoc(doc(db, 'members', user.uid), {
        username: data.username,
        fullName: data.fullName,
        phone: data.phone,
        institution: data.institution,
        preferredLang: data.preferredLang,
        avatarUrl: nextAvatar,
        updatedAt: serverTimestamp(),
      });

      if (auth.currentUser && auth.currentUser.displayName !== data.fullName) {
        await updateProfile(auth.currentUser, { displayName: data.fullName });
      }

      if (isAdmin) {
        const adminRef = doc(db, 'admins', user.uid);
        const adminSnap = await getDoc(adminRef);
        if (adminSnap.exists()) {
          await updateDoc(adminRef, {
            fullName: data.fullName,
            avatarUrl: nextAvatar,
          });
        } else if (
          Boolean(user.emailVerified) &&
          user.email === BOOTSTRAP_SUPER_ADMIN_EMAIL
        ) {
          await setDoc(adminRef, {
            uid: user.uid,
            email: user.email || '',
            fullName: data.fullName,
            role: 'super_admin',
            department: adminRecord?.department || 'Kepala Perpustakaan',
            approvedBy: user.uid,
            clearanceId: 'BOOTSTRAP-SUPER-ADMIN',
            avatarUrl: nextAvatar,
            createdAt: serverTimestamp(),
          });
        }
        setAdminRecord((prev) =>
          prev ? { ...prev, fullName: data.fullName, avatarUrl: nextAvatar } : prev
        );
      }

      setLang(data.preferredLang);
      setMember((prev) =>
        prev ? { ...prev, ...data, avatarUrl: nextAvatar } : prev
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${user.uid}`);
    }
  };

  const handleUpdateAdminProfile = async (data: {
    username: string;
    fullName: string;
    department: string;
    phone: string;
    institution: string;
    preferredLang: Lang;
    avatarUrl?: string;
  }) => {
    if (!user || !isAdmin) return;
    const nextAvatar = data.avatarUrl ?? '';
    try {
      const adminRef = doc(db, 'admins', user.uid);
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        await updateDoc(adminRef, {
          fullName: data.fullName,
          department: data.department,
          avatarUrl: nextAvatar,
        });
      } else if (
        Boolean(user.emailVerified) &&
        user.email === BOOTSTRAP_SUPER_ADMIN_EMAIL
      ) {
        await setDoc(adminRef, {
          uid: user.uid,
          email: user.email || '',
          fullName: data.fullName,
          role: 'super_admin',
          department: data.department,
          approvedBy: user.uid,
          clearanceId: 'BOOTSTRAP-SUPER-ADMIN',
          avatarUrl: nextAvatar,
          createdAt: serverTimestamp(),
        });
      }

      const memberRef = doc(db, 'members', user.uid);
      const memberSnap = await getDoc(memberRef);
      if (memberSnap.exists()) {
        await updateDoc(memberRef, {
          username: data.username,
          fullName: data.fullName,
          phone: data.phone,
          institution: data.institution,
          preferredLang: data.preferredLang,
          avatarUrl: nextAvatar,
          updatedAt: serverTimestamp(),
        });
      }

      if (auth.currentUser && auth.currentUser.displayName !== data.fullName) {
        await updateProfile(auth.currentUser, { displayName: data.fullName });
      }

      setLang(data.preferredLang);
      setAdminRecord((prev) =>
        prev
          ? {
              ...prev,
              fullName: data.fullName,
              department: data.department,
              avatarUrl: nextAvatar,
            }
          : prev
      );
      setMember((prev) =>
        prev
          ? {
              ...prev,
              username: data.username,
              fullName: data.fullName,
              phone: data.phone,
              institution: data.institution,
              preferredLang: data.preferredLang,
              avatarUrl: nextAvatar,
            }
          : prev
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `admins/${user.uid}`);
    }
  };

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );

  const reauthenticateActiveUser = async (
    currentUser: User,
    currentPassword?: string
  ) => {
    const usesPassword = currentUser.providerData.some((p) => p.providerId === 'password');
    const usesGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com');

    if (usesPassword && currentUser.email) {
      if (!currentPassword?.trim()) {
        throw new Error(
          lang === 'id'
            ? 'Masukkan kata sandi Anda saat ini untuk verifikasi.'
            : 'Enter your current password for verification.'
        );
      }
      try {
        const cred = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, cred);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
          throw new Error(
            lang === 'id'
              ? 'Kata sandi saat ini tidak sesuai.'
              : 'Current password is incorrect.'
          );
        }
        throw err;
      }
    } else if (usesGoogle) {
      try {
        await reauthenticateWithPopup(currentUser, googleProvider);
      } catch {
        throw new Error(
          lang === 'id'
            ? 'Verifikasi ulang Google dibatalkan.'
            : 'Google re-authentication was cancelled.'
        );
      }
    }
  };

  const handleChangeEmail = async (
    newEmail: string,
    currentPassword?: string
  ): Promise<EmailChangeResult> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error(lang === 'id' ? 'Sesi belum masuk.' : 'Not signed in.');
    }
    const cleanEmail = newEmail.trim();
    await reauthenticateActiveUser(currentUser, currentPassword);

    try {
      await updateEmail(currentUser, cleanEmail);
      await currentUser.getIdToken(true);

      const memberRef = doc(db, 'members', currentUser.uid);
      const memberSnap = await getDoc(memberRef);
      if (memberSnap.exists()) {
        await updateDoc(memberRef, {
          email: cleanEmail,
          updatedAt: serverTimestamp(),
        });
      }

      const adminRef = doc(db, 'admins', currentUser.uid);
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        await updateDoc(adminRef, {
          email: cleanEmail,
        });
      }

      setMember((prev) => (prev ? { ...prev, email: cleanEmail } : prev));
      setAdminRecord((prev) => (prev ? { ...prev, email: cleanEmail } : prev));
      setUser(auth.currentUser);

      return {
        status: 'updated',
        message:
          lang === 'id'
            ? `Alamat email berhasil diperbarui ke ${cleanEmail}.`
            : `Email address updated to ${cleanEmail}.`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/email-already-in-use')) {
        throw new Error(
          lang === 'id'
            ? 'Email tersebut sudah terdaftar pada akun lain.'
            : 'That email address is already used by another account.'
        );
      }
      if (msg.includes('auth/invalid-email')) {
        throw new Error(
          lang === 'id' ? 'Format alamat email tidak valid.' : 'Invalid email address format.'
        );
      }
      if (msg.includes('auth/operation-not-allowed')) {
        await verifyBeforeUpdateEmail(currentUser, cleanEmail);
        return {
          status: 'verification_sent',
          message:
            lang === 'id'
              ? `Tautan konfirmasi telah dikirim ke ${cleanEmail}. Klik tautan di kotak masuk email baru tersebut untuk menyelesaikan pergantian email.`
              : `A verification link has been sent to ${cleanEmail}. Click the link in your new inbox to complete the email change.`,
        };
      }
      throw err;
    }
  };

  const handleChangePassword = async (
    newPassword: string,
    currentPassword?: string
  ): Promise<void> => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error(lang === 'id' ? 'Sesi belum masuk.' : 'Not signed in.');
    }

    await reauthenticateActiveUser(currentUser, currentPassword);
    const usesPassword = currentUser.providerData.some((p) => p.providerId === 'password');

    try {
      if (usesPassword) {
        await updatePassword(currentUser, newPassword);
      } else if (currentUser.email) {
        const cred = EmailAuthProvider.credential(currentUser.email, newPassword);
        await linkWithCredential(currentUser, cred);
        await currentUser.reload();
        setUser(auth.currentUser);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/weak-password')) {
        throw new Error(
          lang === 'id'
            ? 'Kata sandi baru terlalu lemah (minimal 6 karakter).'
            : 'New password is too weak (minimum 6 characters).'
        );
      }
      throw err;
    }
  };

  const handleDeleteOwnAccount = async (currentPassword?: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    // 1. Block deletion if user still has unreturned active loans
    const activeLoansSnap = await getDocs(
      query(collection(db, 'loans'), where('memberId', '==', currentUser.uid), limit(50))
    );
    const hasUnreturned = activeLoansSnap.docs.some(
      (d) => (d.data() as Loan).status !== 'returned'
    );
    if (hasUnreturned || (member && member.activeLoansCount > 0)) {
      throw new Error(
        lang === 'id'
          ? 'Anda masih memiliki buku pinjaman yang belum dikembalikan. Kembalikan semua buku sebelum menghapus akun.'
          : 'You still have unreturned loans. Please return all books before deleting your account.'
      );
    }

    // 2. Re-authenticate first so Firestore records are never deleted without Auth deletion succeeding
    const usesPassword = currentUser.providerData.some((p) => p.providerId === 'password');
    const usesGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com');

    if (usesPassword && currentUser.email) {
      if (!currentPassword?.trim()) {
        throw new Error(
          lang === 'id'
            ? 'Masukkan kata sandi akun Anda untuk mengonfirmasi penghapusan.'
            : 'Enter your account password to confirm deletion.'
        );
      }
      try {
        const cred = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, cred);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
          throw new Error(
            lang === 'id'
              ? 'Kata sandi yang Anda masukkan salah.'
              : 'The password you entered is incorrect.'
          );
        }
        throw err;
      }
    } else if (usesGoogle) {
      try {
        await reauthenticateWithPopup(currentUser, googleProvider);
      } catch {
        throw new Error(
          lang === 'id'
            ? 'Verifikasi ulang Google dibatalkan. Penghapusan akun tidak dilanjutkan.'
            : 'Google re-authentication was cancelled. Account deletion aborted.'
        );
      }
    }

    // 3. Delete Firestore documents owned by this user
    const [notifSnap, memberSnap, adminSnap, appSnap, lockSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'notifications'), where('memberId', '==', currentUser.uid), limit(100))
      ),
      getDoc(doc(db, 'members', currentUser.uid)),
      getDoc(doc(db, 'admins', currentUser.uid)),
      getDoc(doc(db, 'adminApplications', currentUser.uid)),
      getDoc(doc(db, 'system', 'superAdminLock')),
    ]);

    const batch = writeBatch(db);
    notifSnap.docs.forEach((d) => batch.delete(d.ref));
    if (memberSnap.exists()) {
      batch.delete(memberSnap.ref);
    }
    if (appSnap.exists()) {
      batch.delete(appSnap.ref);
    }
    if (
      lockSnap.exists() &&
      (lockSnap.data() as { uid?: string }).uid === currentUser.uid
    ) {
      batch.delete(lockSnap.ref);
    }
    if (adminSnap.exists()) {
      batch.delete(adminSnap.ref);
    }
    await batch.commit();

    // 4. Delete Firebase Auth account
    await deleteUser(currentUser);
    localStorage.removeItem(`aksara_pending_profile_${currentUser.uid}`);

    setUser(null);
    setIsAdmin(false);
    setAdminRecord(null);
    setMember(null);
    setLoans([]);
    setNotifications([]);
    navigateView('catalog');
  };

  const handleBorrowBook = async (book: Book, durationDays: number) => {
    if (!user || !member) return;
    const activeLoanCount = Math.max(
      loans.filter((l) => l.status !== 'returned').length,
      member.activeLoansCount
    );
    if (activeLoanCount >= MAX_ACTIVE_LOANS) {
      throw new Error(t.bookModal.maxQuotaReachedDesc);
    }
    if (loans.some((l) => l.bookId === book.id && l.status !== 'returned')) {
      throw new Error(t.bookModal.alreadyBorrowed);
    }
    const loanId = `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const notifId = `nf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const loanCode = `LN-${String(Math.floor(100000 + Math.random() * 900000))}`;
    const dueDate = Timestamp.fromDate(new Date(Date.now() + durationDays * 86400_000));

    const batch = writeBatch(db);
    batch.set(doc(db, 'loans', loanId), {
      id: loanId,
      loanCode,
      bookId: book.id,
      bookTitle: book.title,
      bookTitleEn: book.titleEn,
      bookAuthor: book.author,
      bookCallNumber: book.callNumber,
      memberId: user.uid,
      memberName: member.fullName,
      memberCode: member.memberCode,
      status: 'borrowed',
      borrowedAt: serverTimestamp(),
      dueDate,
      renewCount: 0,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'books', book.id), {
      availableCopies: book.availableCopies - 1,
      borrowCount: book.borrowCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'members', user.uid), {
      activeLoansCount: member.activeLoansCount + 1,
      totalBorrowedCount: member.totalBorrowedCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      memberId: user.uid,
      loanId,
      bookId: book.id,
      bookTitle: book.title,
      type: 'borrow_confirmed',
      titleId: `Peminjaman Aktif: ${book.title}`,
      titleEn: `Loan Active: ${book.titleEn}`,
      messageId: `Kode ${loanCode}. Jatuh tempo pengembalian otomatis dalam ${durationDays} hari.`,
      messageEn: `Code ${loanCode}. Automated return due in ${durationDays} days.`,
      isRead: false,
      dueDate,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setMember((prev) =>
        prev
          ? {
              ...prev,
              activeLoansCount: prev.activeLoansCount + 1,
              totalBorrowedCount: prev.totalBorrowedCount + 1,
            }
          : prev
      );
      await Promise.all([loadBooks(), loadMemberLoans(user.uid)]);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `loans/${loanId}`);
    }
  };

  const handleReturnLoan = async (loan: Loan) => {
    if (!user || !member) return;
    const notifId = `nf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const book = books.find((b) => b.id === loan.bookId);
    const batch = writeBatch(db);

    batch.update(doc(db, 'loans', loan.id), {
      status: 'returned',
      returnedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (book) {
      batch.update(doc(db, 'books', book.id), {
        availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'members', user.uid), {
      activeLoansCount: Math.max(0, member.activeLoansCount - 1),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      memberId: user.uid,
      loanId: loan.id,
      bookId: loan.bookId,
      bookTitle: loan.bookTitle,
      type: 'returned',
      titleId: `Buku Dikembalikan: ${loan.bookTitle}`,
      titleEn: `Book Returned: ${loan.bookTitleEn}`,
      messageId: `Terima kasih, pengembalian untuk kode pinjaman ${loan.loanCode} telah tercatat.`,
      messageEn: `Thank you, the return for loan ${loan.loanCode} has been recorded.`,
      isRead: false,
      dueDate: loan.dueDate,
      createdAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setMember((prev) =>
        prev ? { ...prev, activeLoansCount: Math.max(0, prev.activeLoansCount - 1) } : prev
      );
      await Promise.all([loadBooks(), loadMemberLoans(user.uid)]);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loan.id}`);
    }
  };

  const handleRenewLoan = async (loan: Loan, extraDays: 7 | 14 = 7) => {
    if (!user) return;
    const currentDue =
      loan.dueDate instanceof Timestamp ? loan.dueDate.toDate() : new Date(loan.dueDate);
    const isOverdue = loan.status === 'overdue' || currentDue.getTime() < Date.now();
    if (loan.status !== 'borrowed' || isOverdue) {
      throw new Error(t.loans.renewOverdueBlocked);
    }
    if (loan.renewCount >= 2) {
      throw new Error(t.loans.renewLimitReached);
    }
    const safeDays = extraDays === 14 ? 14 : 7;
    const nextDueDate = new Date(currentDue.getTime() + safeDays * 86400_000);
    const nextDue = Timestamp.fromDate(nextDueDate);
    const nextDueLabel = nextDueDate.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const notifId = `nf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'loans', loan.id), {
      dueDate: nextDue,
      renewCount: loan.renewCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      memberId: user.uid,
      loanId: loan.id,
      bookId: loan.bookId,
      bookTitle: loan.bookTitle,
      type: 'borrow_confirmed',
      titleId: `Peminjaman Diperpanjang: ${loan.bookTitle}`,
      titleEn: `Loan Extended: ${loan.bookTitleEn}`,
      messageId: `Kode ${loan.loanCode} diperpanjang +${safeDays} hari. Jatuh tempo baru: ${nextDueLabel}.`,
      messageEn: `Code ${loan.loanCode} extended by +${safeDays} days. New due date: ${nextDueLabel}.`,
      isRead: false,
      dueDate: nextDue,
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      reminderProcessedRef.current.delete(`due_soon:${loan.id}`);
      await loadMemberLoans(user.uid);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loan.id}`);
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    for (const item of unread) {
      batch.update(doc(db, 'notifications', item.id), { isRead: true });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const urgentDueLoans = useMemo(() => {
    const now = Date.now();
    return loans.filter((loan) => {
      if (loan.status === 'returned') return false;
      const due =
        loan.dueDate instanceof Timestamp ? loan.dueDate.toDate() : new Date(loan.dueDate);
      return due.getTime() - now <= 3 * 86400_000;
    });
  }, [loans]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Header
        lang={lang}
        activeView={activeView}
        onNavigate={navigateView}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        userDisplayName={
          adminRecord?.fullName || member?.fullName || user?.displayName || user?.email || ''
        }
        avatarUrl={adminRecord?.avatarUrl || member?.avatarUrl || ''}
        onOpenAuth={() => navigateView('login')}
        onSignOut={handleSignOut}
      />

      <UtilityToolbar
        lang={lang}
        onChangeLang={setLang}
        theme={theme}
        onChangeTheme={setTheme}
        unreadNotifications={unreadNotifications}
        urgentDueCount={urgentDueLoans.length}
        onOpenNotifications={() => setNotificationsOpen(true)}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        onOpenAdminPortal={() => navigateView('admin')}
      />

      {/* Actionable Return Reminder Banner when user has due-soon or overdue books */}
      {user && urgentDueLoans.length > 0 && activeView !== 'loans' && (
        <div className="border-b border-amber-500/30 bg-amber-500/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-medium">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>
                {t.notifications.dueBannerTitle}: {urgentDueLoans.length}{' '}
                {t.notifications.dueBannerBody}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigateView('loans')}
              className="font-semibold underline text-[var(--text-primary)] cursor-pointer"
            >
              {t.notifications.viewLoans}
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'catalog' && (
          <CatalogView
            lang={lang}
            books={books}
            loading={booksLoading}
            isPreviewMode={isPreviewMode}
            isAdmin={isAdmin}
            onSyncCatalog={syncInitialCatalog}
            onSelectBook={(book) => setSelectedBook(book)}
          />
        )}

        {(activeView === 'login' || activeView === 'admin-login') && (
          <LoginPortalView
            mode={activeView}
            lang={lang}
            user={user}
            isAdmin={isAdmin}
            member={member}
            onEmailSignIn={handleEmailSignIn}
            onEmailRegister={handleEmailRegister}
            onGoogleSignIn={handleGoogleSignIn}
            onPasswordReset={handlePasswordReset}
            onSignOut={handleSignOut}
            onSwitchMode={(m) => navigateView(m)}
            onGoAdminRegister={() => navigateView('admin-register')}
            onGoAdminPortal={() => navigateView('admin')}
            onGoCatalog={() => navigateView('catalog')}
            onSuperAdminClaimed={async () => {
              setIsAdmin(true);
              if (auth.currentUser) {
                await syncAuthenticatedUser(auth.currentUser);
              }
            }}
          />
        )}

        {activeView === 'loans' && (
          <LoansView
            lang={lang}
            isSignedIn={Boolean(user)}
            loans={loans}
            loading={loansLoading}
            onReturnLoan={handleReturnLoan}
            onRenewLoan={handleRenewLoan}
            onBrowseCatalog={() => navigateView('catalog')}
            onOpenAuth={() => navigateView('login')}
          />
        )}

        {activeView === 'member' && (
          <MemberPortalView
            lang={lang}
            isSignedIn={Boolean(user)}
            isAdmin={isAdmin}
            hasPasswordProvider={hasPasswordProvider}
            member={member}
            onUpdateProfile={handleUpdateMemberProfile}
            onChangeEmail={handleChangeEmail}
            onChangePassword={handleChangePassword}
            onDeleteAccount={handleDeleteOwnAccount}
            onOpenAuth={() => navigateView('login')}
            onOpenAdminPortal={() => navigateView('admin')}
          />
        )}

        {activeView === 'admin-register' && (
          <AdminRegisterView
            lang={lang}
            user={user}
            isAdmin={isAdmin}
            onOpenAuth={() => navigateView('admin-login')}
            onGoAdminPortal={() => navigateView('admin')}
            onSuperAdminClaimed={() => {
              setIsAdmin(true);
              navigateView('admin');
            }}
          />
        )}

        {activeView === 'admin' && (
          <AdminPortalView
            lang={lang}
            user={user}
            isAdmin={isAdmin}
            hasPasswordProvider={hasPasswordProvider}
            member={member}
            adminRecord={adminRecord}
            books={books}
            onRefreshBooks={loadBooks}
            onSyncInitialCatalog={syncInitialCatalog}
            onUpdateProfile={handleUpdateAdminProfile}
            onChangeEmail={handleChangeEmail}
            onChangePassword={handleChangePassword}
            onDeleteAccount={handleDeleteOwnAccount}
            onSwitchToUserView={() => navigateView('member')}
            onBackCatalog={() => navigateView('catalog')}
          />
        )}
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <p className="font-medium text-[var(--text-secondary)]">
            {t.brand} · {t.hero.kicker}
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => navigateView('catalog')}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              {t.nav.catalog}
            </button>
            <button
              type="button"
              onClick={() => navigateView('loans')}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              {t.nav.loans}
            </button>
            <button
              type="button"
              onClick={() => navigateView('member')}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              {t.nav.member}
            </button>
            {(isAdmin || !user) && (
              <button
                type="button"
                onClick={() => navigateView(isAdmin ? 'admin' : 'admin-login')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                {isAdmin ? t.nav.admin : t.portal.adminLoginLink}
              </button>
            )}
          </div>
        </div>
      </footer>

      <BookDetailModal
        book={selectedBook}
        lang={lang}
        isSignedIn={Boolean(user)}
        member={member}
        activeLoans={loans}
        isPreviewMode={isPreviewMode}
        onClose={() => setSelectedBook(null)}
        onBorrow={handleBorrowBook}
        onOpenAuth={() => navigateView('login')}
        onGoLoans={() => navigateView('loans')}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        lang={lang}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllRead}
      />

      <AuthModal
        open={authModalOpen}
        lang={lang}
        needsEmailVerification={needsEmailVerification}
        needsProfileCompletion={needsProfileCompletion}
        defaultFullName={user?.displayName || ''}
        defaultEmail={user?.email || ''}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailRegister={handleEmailRegister}
        onRefreshVerification={handleRefreshVerification}
        onResendVerification={handleResendVerification}
        onCompleteMemberProfile={handleCompleteMemberProfile}
        onSwitchAccount={handleSignOut}
        onGoAdminRegister={() => navigateView('admin-login')}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LibraryApp />
    </ErrorBoundary>
  );
}
