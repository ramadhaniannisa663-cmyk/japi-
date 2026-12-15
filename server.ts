import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));

// Initialize Firebase Admin solely for ID token verification (requires no IAM role)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const BOOTSTRAP_SUPER_ADMIN_EMAIL = 'ramadhaniannisa663@gmail.com';
const SIGNING_SECRET = process.env.ADMIN_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

// In-memory master key hash fallback if ADMIN_ENROLLMENT_MASTER_KEY env var is unset
let claimedMasterKeyHash: string | null = null;

interface ChallengeRecord {
  challengeId: string;
  uid: string;
  email: string;
  totpSecret: string;
  securityCodeExpected: string;
  expiresAt: number;
  consumed: boolean;
}

const activeChallenges = new Map<string, ChallengeRecord>();

interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyHashedSecret(secret: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function verifyEnvMasterKey(candidate: string, expected: string): boolean {
  const a = Buffer.from(crypto.createHash('sha256').update(candidate).digest());
  const b = Buffer.from(crypto.createHash('sha256').update(expected).digest());
  return crypto.timingSafeEqual(a, b);
}

// RFC 4648 Base32 encoding for TOTP secret
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret(byteLength = 20): string {
  const bytes = crypto.randomBytes(byteLength);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function computeTotp(base32Secret: string, stepOffset = 0): string {
  const key = decodeBase32(base32Secret);
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(base32Secret: string, code: string): boolean {
  const normalized = code.trim();
  if (!/^\d{6}$/.test(normalized)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = computeTotp(base32Secret, offset);
    if (crypto.timingSafeEqual(Buffer.from(normalized), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email || !decoded.email_verified) {
      res.status(403).json({ error: 'Verified email account required.' });
      return;
    }
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Authentication token verification failed.' });
  }
}

function pruneExpiredChallenges() {
  const now = Date.now();
  for (const [id, rec] of activeChallenges.entries()) {
    if (rec.expiresAt < now || rec.consumed) {
      activeChallenges.delete(id);
    }
  }
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Check if Institutional Master Key is configured (env or claimed by Super Admin)
  app.get('/api/admin/enrollment/status', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const envKey = process.env.ADMIN_ENROLLMENT_MASTER_KEY?.trim();
    const isBootstrappedAdmin = req.user?.email === BOOTSTRAP_SUPER_ADMIN_EMAIL;
    if (envKey) {
      res.json({ configured: true, source: 'env', isBootstrappedAdmin });
      return;
    }
    if (claimedMasterKeyHash) {
      res.json({ configured: true, source: 'claimed', isBootstrappedAdmin });
      return;
    }
    res.json({ configured: false, source: 'none', isBootstrappedAdmin });
  });

  // First-run Super Admin key claim (only when env key is unset and caller is bootstrapped Super Admin)
  app.post('/api/admin/enrollment/set-master-key', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.user?.email !== BOOTSTRAP_SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Only the primary system administrator can configure the enrollment key.' });
      return;
    }
    if (process.env.ADMIN_ENROLLMENT_MASTER_KEY?.trim()) {
      res.status(409).json({ error: 'Enrollment master key is already managed via environment secrets.' });
      return;
    }
    const { masterKey } = req.body as { masterKey?: unknown };
    if (typeof masterKey !== 'string' || masterKey.trim().length < 12 || masterKey.trim().length > 128) {
      res.status(400).json({ error: 'Master key must be between 12 and 128 characters.' });
      return;
    }
    claimedMasterKeyHash = hashSecret(masterKey.trim());
    res.json({ ok: true, configured: true });
  });

  // Step 1 of Server Verification: Validate Master Key and issue Time-Bound TOTP + Cryptographic Challenge
  app.post('/api/admin/enrollment/challenge', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    pruneExpiredChallenges();
    const { masterKey, employeeId } = req.body as { masterKey?: unknown; employeeId?: unknown };

    if (typeof masterKey !== 'string' || typeof employeeId !== 'string' || employeeId.trim().length < 3) {
      res.status(400).json({ error: 'Master key and valid employee ID are required.' });
      return;
    }

    const envKey = process.env.ADMIN_ENROLLMENT_MASTER_KEY?.trim();
    let masterVerified = false;
    if (envKey) {
      masterVerified = verifyEnvMasterKey(masterKey.trim(), envKey);
    } else if (claimedMasterKeyHash) {
      masterVerified = verifyHashedSecret(masterKey.trim(), claimedMasterKeyHash);
    } else {
      res.status(503).json({
        error: 'Institutional master key has not been initialized yet by the primary administrator.',
        code: 'MASTER_KEY_UNCONFIGURED',
      });
      return;
    }

    if (!masterVerified) {
      res.status(403).json({ error: 'Institutional master authorization key is invalid.' });
      return;
    }

    const challengeId = crypto.randomBytes(16).toString('hex');
    const totpSecret = generateBase32Secret(20);
    const matrixSeed = crypto.randomBytes(4).toString('hex').toUpperCase();
    // Expected deterministic verification code combining seed + employee prefix
    const empPrefix = employeeId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'LIBR';
    const digest = crypto
      .createHash('sha256')
      .update(`${challengeId}:${matrixSeed}:${empPrefix}`)
      .digest('hex')
      .slice(0, 6)
      .toUpperCase();
    const securityCodeExpected = `${empPrefix}-${digest}`;

    const record: ChallengeRecord = {
      challengeId,
      uid: req.user!.uid,
      email: req.user!.email,
      totpSecret,
      securityCodeExpected,
      expiresAt: Date.now() + 10 * 60 * 1000,
      consumed: false,
    };
    activeChallenges.set(challengeId, record);

    const issuer = encodeURIComponent('Aksara Library Admin');
    const account = encodeURIComponent(req.user!.email);
    const otpauthUri = `otpauth://totp/${issuer}:${account}?secret=${totpSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

    res.json({
      challengeId,
      totpSecret,
      otpauthUri,
      matrixSeed,
      empPrefix,
      challengeHashPreview: crypto
        .createHash('sha256')
        .update(`${challengeId}:${matrixSeed}:${empPrefix}`)
        .digest('hex'),
      expiresAt: record.expiresAt,
    });
  });

  // Step 2 of Server Verification: Validate 6-digit TOTP + Cryptographic Matrix Check and sign Clearance Certificate
  app.post('/api/admin/enrollment/verify', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const { challengeId, totpCode, securityToken } = req.body as {
      challengeId?: unknown;
      totpCode?: unknown;
      securityToken?: unknown;
    };

    if (
      typeof challengeId !== 'string' ||
      typeof totpCode !== 'string' ||
      typeof securityToken !== 'string'
    ) {
      res.status(400).json({ error: 'Challenge ID, 6-digit TOTP code, and security token are required.' });
      return;
    }

    const record = activeChallenges.get(challengeId);
    if (!record || record.consumed || record.expiresAt < Date.now()) {
      res.status(400).json({ error: 'Verification challenge expired or invalid. Restart verification.' });
      return;
    }
    if (record.uid !== req.user!.uid) {
      res.status(403).json({ error: 'Challenge ownership mismatch.' });
      return;
    }

    if (!verifyTotpCode(record.totpSecret, totpCode)) {
      res.status(403).json({ error: 'Invalid 6-digit authenticator code (TOTP verification failed).' });
      return;
    }

    const submittedToken = securityToken.trim().toUpperCase();
    const expectedToken = record.securityCodeExpected;
    if (
      submittedToken.length !== expectedToken.length ||
      !crypto.timingSafeEqual(Buffer.from(submittedToken), Buffer.from(expectedToken))
    ) {
      res.status(403).json({ error: 'Cryptographic security matrix token mismatch.' });
      return;
    }

    record.consumed = true;
    const issuedAt = Date.now();
    const clearanceSignature = crypto
      .createHmac('sha256', SIGNING_SECRET)
      .update(`${record.uid}:${record.email}:${record.challengeId}:${issuedAt}`)
      .digest('hex');

    res.json({
      verified: true,
      challengeId: record.challengeId,
      clearanceSignature,
      issuedAt,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
