// Security Rule Test Matrix covering Dirty Dozen Payloads
// Run with Firebase Rules Unit Testing when emulator is active.
export const dirtyDozenCases = [
  { name: 'Shadow Field Injection on Member Creation', path: 'members/u1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Self-Promotion to Admins', path: 'admins/u1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'PII Scraping List Query on Members', path: 'members', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Loan Identity Spoofing', path: 'loans/l1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Stock Manipulation Without Loan', path: 'books/b1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Negative Stock Borrow', path: 'books/b1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Write', path: 'loans/l2', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', path: 'loans/invalid$$$id', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Timestamp Forgery', path: 'loans/l3', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Terminal Loan Reversal', path: 'loans/l4', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Admin Application Self-Approval', path: 'adminApplications/u1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Notification Spoofing', path: 'notifications/n1', op: 'get', expected: 'PERMISSION_DENIED' }
];
