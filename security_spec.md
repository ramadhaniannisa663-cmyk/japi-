# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Catalog Integrity**: Books can only be created or deleted by verified Admins (`isAdmin()`). Members can only update `availableCopies`, `borrowCount`, and `updatedAt` on `/books/{bookId}` within strict ±1 atomic bounds during borrowing or returning.
2. **PII Isolation**: Member profiles (`/members/{memberId}`) contain email, phone, and institutional affiliation. Read access (`get` and `list`) is strictly restricted to the profile owner (`request.auth.uid == memberId`) or verified Admins (`isAdmin()`).
3. **Anti-Privilege Escalation**: Members cannot self-assign `membershipTier`, `status: 'active'` (after suspension), or write to `/admins/{adminId}`. Only Super Admins (`isSuperAdmin()`) can create or modify `/admins/{adminId}`.
4. **Loan Atomicity & Ownership**: A user cannot create a loan with someone else's `memberId`, cannot create a loan without the referenced book and member existing, and cannot create a loan without atomically decrementing the book's `availableCopies` (`getAfter` invariant).
5. **Terminal State Locking**: Once a loan reaches `status == 'returned'`, a regular member cannot mutate it back to `'borrowed'` or modify `returnedAt`; only an Admin can override terminal loan states.
6. **Verified Admin Enrollment**: Regular users can only submit `/adminApplications/{applicantUid}` for their own UID with `status == 'pending_review'`, `totpVerified == true`, and `masterKeyVerified == true`. Only Admins can approve or reject applications.

## 2. Dirty Dozen Payloads (Blocked with PERMISSION_DENIED)
1. **Shadow Field Injection on Member Creation**: `{ uid: "u1", ..., isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Self-Promotion to Admins**: Writing `/admins/u1` as non-super-admin -> Rejected by `isSuperAdmin()`.
3. **PII Scraping List Query**: Unscoped `list` on `/members` as regular user -> Rejected by `resource.data.uid == request.auth.uid || isAdmin()`.
4. **Loan Identity Spoofing**: Creating `/loans/l1` with `memberId: "victim_uid"` -> Rejected by `incoming().memberId == request.auth.uid`.
5. **Stock Manipulation Without Loan**: Updating `/books/b1` to `availableCopies: 999` -> Rejected by `availableCopies <= existing().totalCopies` and `±1` delta guard.
6. **Negative Stock Borrow**: Borrowing when `availableCopies == 0` -> Rejected by `incoming().availableCopies >= 0` and `existing().availableCopies > 0`.
7. **Unverified Email Write**: Creating a loan or member with `email_verified == false` -> Rejected by `isEmailVerified()`.
8. **ID Poisoning**: Creating `/loans/invalid$$$id` or 500-char ID -> Rejected by `isValidId(loanId)`.
9. **Timestamp Forgery**: Creating a loan with backdated `borrowedAt` (`!= request.time`) -> Rejected by `incoming().borrowedAt == request.time`.
10. **Terminal Loan Reversal**: Member updating a `'returned'` loan back to `'borrowed'` -> Rejected by `existing().status != 'returned'`.
11. **Admin Application Self-Approval**: Applicant creating `/adminApplications/u1` with `status: 'approved'` -> Rejected by `incoming().status == 'pending_review'`.
12. **Notification Spoofing**: Member A reading or creating a notification with `memberId: "MemberB"` -> Rejected by `memberId == request.auth.uid`.
