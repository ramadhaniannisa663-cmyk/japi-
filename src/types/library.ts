import { Timestamp } from 'firebase/firestore';

export type Lang = 'id' | 'en';
export type ThemeMode = 'light' | 'navy' | 'black';

export type BookCategory =
  | 'technology'
  | 'literature'
  | 'science'
  | 'history'
  | 'economics'
  | 'design';

export interface Book {
  id: string;
  title: string;
  titleEn: string;
  author: string;
  isbn: string;
  callNumber: string;
  category: BookCategory;
  publishedYear: number;
  publisher: string;
  pages: number;
  language: string;
  synopsisId: string;
  synopsisEn: string;
  coverImage: string;
  coverVariant: string;
  coverAdjust?: string;
  totalCopies: number;
  availableCopies: number;
  borrowCount: number;
  isPublished: boolean;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type MembershipTier = 'standard' | 'researcher' | 'faculty';
export type MemberStatus = 'active' | 'suspended';

export interface Member {
  uid: string;
  username?: string;
  memberCode: string;
  fullName: string;
  email: string;
  phone: string;
  institution: string;
  membershipTier: MembershipTier;
  status: MemberStatus;
  preferredLang: Lang;
  avatarUrl?: string;
  activeLoansCount: number;
  totalBorrowedCount: number;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}

export type LoanStatus = 'borrowed' | 'returned' | 'overdue';

export interface Loan {
  id: string;
  loanCode: string;
  bookId: string;
  bookTitle: string;
  bookTitleEn: string;
  bookAuthor: string;
  bookCallNumber: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  status: LoanStatus;
  borrowedAt: Timestamp | Date;
  dueDate: Timestamp | Date;
  returnedAt?: Timestamp | Date;
  renewCount: number;
  updatedAt?: Timestamp | Date;
}

export type NotificationType =
  | 'borrow_confirmed'
  | 'due_soon'
  | 'overdue'
  | 'returned'
  | 'admin_notice';

export interface NotificationItem {
  id: string;
  memberId: string;
  loanId: string;
  bookId: string;
  bookTitle: string;
  type: NotificationType;
  titleId: string;
  titleEn: string;
  messageId: string;
  messageEn: string;
  isRead: boolean;
  dueDate: Timestamp | Date;
  createdAt: Timestamp | Date;
}

export interface AdminRecord {
  uid: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'librarian_admin';
  department: string;
  approvedBy: string;
  clearanceId: string;
  avatarUrl?: string;
  createdAt?: Timestamp | Date;
}

export interface AdminApplication {
  uid: string;
  email: string;
  fullName: string;
  department: string;
  employeeId: string;
  supervisorEmail: string;
  justification: string;
  clearanceSignature: string;
  challengeId: string;
  totpVerified: boolean;
  masterKeyVerified: boolean;
  status: 'pending_review' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt?: Timestamp | Date;
  updatedAt?: Timestamp | Date;
}
