import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.VERCEL,
);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const MAX_FILE_BYTES = 7.5 * 1024 * 1024;
const MAX_BASE64_LENGTH = 10 * 1024 * 1024;

// Path confinement for server-side JSON store (uses os.tmpdir() in serverless environments)
const DATA_DIR = IS_SERVERLESS
  ? path.resolve(os.tmpdir(), 'ceknota-data')
  : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'auditlens-store.json');
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration.');
}

// Session signing key (uses env var if configured; deterministic fallback in serverless so tokens stay valid across invocations)
const SESSION_SIGNING_SECRET = process.env.SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
  : IS_SERVERLESS
    ? crypto
        .createHash('sha256')
        .update(
          `ceknota-serverless:${process.env.SITE_ID || process.env.URL || process.env.DEPLOY_URL || process.env.GEMINI_API_KEY || 'default'}`,
        )
        .digest()
    : crypto.randomBytes(32);

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

type UserRole = 'admin' | 'atasan';

interface StoredUser {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface SessionUser {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  isEnvAccount?: boolean;
  isDemoSandbox?: boolean;
}

interface RawCheckItem {
  aspect: string;
  status: 'OK' | 'WARNING' | 'ERROR';
  detail: string;
}

type NormalizedStatus =
  | 'WAJAR'
  | 'PERLU_KLARIFIKASI'
  | 'TIDAK_WAJAR'
  | 'PENDING_APPROVAL'
  | 'WAJAR_DENGAN_CATATAN'
  | 'DISETUJUI_ATASAN';

interface StoredAuditResult {
  documentType: 'STRUK_RESMI' | 'NOTA_MANUAL' | 'TANPA_NOTA_WARUNG';
  status: NormalizedStatus;
  originalStatus?: 'WAJAR' | 'PERLU_KLARIFIKASI' | 'TIDAK_WAJAR' | 'PENDING_APPROVAL';
  score: number;
  summary: string;
  merchantName: string;
  transactionDate: string;
  totalAmount: number;
  checks: RawCheckItem[];
  bpkkVoucher?: {
    voucherNumber: string;
    warungName: string;
    description: string;
    claimedAmount: number;
    requesterName: string;
    createdAt: string;
  };
  amountCorrection?: {
    originalAmount: number;
    correctedAmount: number;
    reason: string;
    correctedAt: string;
  };
  manualClarification?: {
    note: string;
    verifiedAt: string;
  };
  supervisorApproval?: {
    approverName: string;
    approverUid: string;
    note?: string;
    approvedAt: string;
  };
}

interface StoredAuditItem {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerUsername: string;
  auditedAt: string;
  fieldContext: string;
  fileName: string;
  policy: {
    generalCap: number;
    noReceiptCap: number;
    monthlyBudget: number;
    monthlyNoReceiptMaxPercent: number;
  };
  result: StoredAuditResult;
}

interface StoredSettings {
  generalCap: number;
  noReceiptCap: number;
  monthlyBudget: number;
  monthlyNoReceiptMaxPercent: number;
  updatedAt: string;
}

interface AppStoreData {
  users: StoredUser[];
  audits: StoredAuditItem[];
  settings: StoredSettings;
}

function defaultStoreData(): AppStoreData {
  return {
    users: [],
    audits: [],
    settings: {
      generalCap: 150000,
      noReceiptCap: 100000,
      monthlyBudget: 10000000,
      monthlyNoReceiptMaxPercent: 5,
      updatedAt: new Date().toISOString(),
    },
  };
}

function loadStore(): AppStoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return defaultStoreData();
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppStoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      settings: parsed.settings ?? defaultStoreData().settings,
    };
  } catch {
    return defaultStoreData();
  }
}

function saveStore(data: AppStoreData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tempPath = path.resolve(DATA_DIR, `auditlens-store.${process.pid}.tmp`);
    if (!tempPath.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid temp store path.');
    }
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempPath, STORE_PATH);
  } catch (err) {
    console.warn('Unable to persist local JSON store (continuing in-memory):', err);
  }
}

let store: AppStoreData = loadStore();

function createInitialDemoStore(): { audits: StoredAuditItem[]; settings: StoredSettings } {
  const now = Date.now();
  const iso = (offsetMinutes: number) => new Date(now - offsetMinutes * 60_000).toISOString();
  return {
    settings: {
      generalCap: 150000,
      noReceiptCap: 100000,
      monthlyBudget: 10000000,
      monthlyNoReceiptMaxPercent: 5,
      updatedAt: new Date(now).toISOString(),
    },
    audits: [
      {
        id: 'demo_aud_1',
        ownerUid: 'demo_admin',
        ownerName: 'Demo Admin',
        ownerUsername: 'demo_admin',
        auditedAt: iso(18),
        fieldContext: 'Beli 1 galon air minum isi ulang di Warung Bu Siti untuk pantry kantor',
        fileName: 'bpkk-galon-warung.jpg',
        policy: {
          generalCap: 150000,
          noReceiptCap: 100000,
          monthlyBudget: 10000000,
          monthlyNoReceiptMaxPercent: 5,
        },
        result: {
          documentType: 'TANPA_NOTA_WARUNG',
          status: 'PENDING_APPROVAL',
          score: 88,
          summary:
            'Pembelian 1 galon air minum isi ulang sebesar Rp20.000 wajar sesuai harga pasar warung lokal dan mematuhi batas tanpa nota, menunggu persetujuan atasan via BPKK.',
          merchantName: 'Warung Bu Siti',
          transactionDate: '28 Nov 2026',
          totalAmount: 20000,
          bpkkVoucher: {
            voucherNumber: 'BPKK-20261128-1042',
            warungName: 'Warung Bu Siti',
            description: 'Beli 1 galon air minum isi ulang 19L untuk kebutuhan kantor',
            claimedAmount: 20000,
            requesterName: 'Budi (Staf Operasional)',
            createdAt: iso(18),
          },
          checks: [
            {
              aspect: 'Kesesuaian Foto Barang & Klaim',
              status: 'OK',
              detail: 'Foto galon air minum 19L sesuai dengan rincian klaim Rp20.000.',
            },
            {
              aspect: 'Kepatuhan Batas Tanpa Nota',
              status: 'OK',
              detail: 'Nominal Rp20.000 berada di bawah batas maksimal tanpa nota Rp100.000.',
            },
            {
              aspect: 'Batas Akumulasi Bulanan (Maks 5%)',
              status: 'OK',
              detail: 'Akumulasi bulan ini Rp20.000 (0.2% dari anggaran Rp10.000.000).',
            },
          ],
        },
      },
      {
        id: 'demo_aud_2',
        ownerUid: 'demo_admin',
        ownerName: 'Demo Admin',
        ownerUsername: 'demo_admin',
        auditedAt: iso(95),
        fieldContext: 'Pembelian kertas HVS A4 dan pulpen operasional',
        fileName: 'struk-indomaret-atk.jpg',
        policy: {
          generalCap: 150000,
          noReceiptCap: 100000,
          monthlyBudget: 10000000,
          monthlyNoReceiptMaxPercent: 5,
        },
        result: {
          documentType: 'STRUK_RESMI',
          status: 'WAJAR',
          score: 96,
          summary:
            'Struk kasir resmi lengkap dengan rincian item ATK, perhitungan aritmetika akurat, dan tidak ditemukan item terlarang.',
          merchantName: 'Indomaret Kemang Raya',
          transactionDate: '28 Nov 2026',
          totalAmount: 54500,
          checks: [
            {
              aspect: 'Ketepatan Aritmetika Struk',
              status: 'OK',
              detail: '1x Kertas A4 (Rp44.500) + 2x Pulpen (Rp10.000) = Rp54.500 tepat.',
            },
            {
              aspect: 'Identitas Merchant & Tanggal',
              status: 'OK',
              detail: 'Nama cabang toko dan tanggal transaksi tercetak jelas.',
            },
            {
              aspect: 'Kepatuhan Plafon Umum',
              status: 'OK',
              detail: 'Nominal Rp54.500 di bawah plafon maksimal umum Rp150.000.',
            },
          ],
        },
      },
      {
        id: 'demo_aud_3',
        ownerUid: 'demo_admin',
        ownerName: 'Demo Admin',
        ownerUsername: 'demo_admin',
        auditedAt: iso(210),
        fieldContext: 'Servis darurat ban dan ganti oli motor kurir operasional',
        fileName: 'nota-bengkel-jaya.jpg',
        policy: {
          generalCap: 150000,
          noReceiptCap: 100000,
          monthlyBudget: 10000000,
          monthlyNoReceiptMaxPercent: 5,
        },
        result: {
          documentType: 'NOTA_MANUAL',
          status: 'PERLU_KLARIFIKASI',
          score: 74,
          summary:
            'Nota manual bengkel valid secara item dan harga pasar wajar, namun total nominal Rp185.000 melampaui plafon umum Rp150.000.',
          merchantName: 'Bengkel Motor Jaya',
          transactionDate: '27 Nov 2026',
          totalAmount: 185000,
          checks: [
            {
              aspect: 'Kelengkapan Nota Manual UMKM',
              status: 'OK',
              detail: 'Tercantum rincian ganti oli, tambal ban, tanggal, dan paraf mekanik.',
            },
            {
              aspect: 'Kepatuhan Plafon Umum',
              status: 'WARNING',
              detail: 'Nominal Rp185.000 melampaui plafon maksimal umum Rp150.000; perlu klarifikasi atau persetujuan atasan.',
            },
          ],
        },
      },
    ],
  };
}

const demoStore = createInitialDemoStore();

// Password hashing & verification (scrypt + timingSafeEqual)
function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyConstantTimeString(input: string, secret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

// HMAC-SHA256 Signed Session Token
function createSessionToken(user: SessionUser): string {
  const payload = {
    uid: user.uid,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    isEnvAccount: Boolean(user.isEnvAccount),
    isDemoSandbox: Boolean(user.isDemoSandbox),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string): SessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig, 'utf-8');
  const sigB = Buffer.from(expectedSig, 'utf-8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf-8'),
    ) as SessionUser & { exp?: number };

    if (!decoded.exp || Date.now() > decoded.exp) {
      return null;
    }
    if (
      typeof decoded.uid !== 'string' ||
      typeof decoded.username !== 'string' ||
      (decoded.role !== 'admin' && decoded.role !== 'atasan')
    ) {
      return null;
    }

    if (decoded.isDemoSandbox) {
      return {
        uid: decoded.role === 'atasan' ? 'demo_atasan' : 'demo_admin',
        username: decoded.role === 'atasan' ? 'demo_atasan' : 'demo_admin',
        displayName: decoded.role === 'atasan' ? 'Demo Atasan' : 'Demo Admin',
        role: decoded.role,
        isDemoSandbox: true,
      };
    }

    // Re-check store user existence unless env account
    if (!decoded.isEnvAccount) {
      const stored = store.users.find((u) => u.uid === decoded.uid);
      if (!stored) return null;
      return {
        uid: stored.uid,
        username: stored.username,
        displayName: stored.displayName,
        role: stored.role,
      };
    }

    return {
      uid: decoded.uid,
      username: decoded.username,
      displayName: decoded.displayName,
      role: decoded.role,
      isEnvAccount: true,
    };
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionUser;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({
      error: 'Sesi login tidak ditemukan. Silakan masuk menggunakan username dan password.',
    });
    return;
  }
  const user = verifySessionToken(match[1].trim());
  if (!user) {
    res.status(401).json({
      error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
    });
    return;
  }
  req.authUser = user;
  next();
}

function requireAtasan(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Autentikasi diperlukan.' });
    return;
  }
  if (req.authUser.role !== 'atasan') {
    res.status(403).json({
      error: 'Akses ditolak. Fitur ini khusus untuk peran Atasan.',
    });
    return;
  }
  next();
}

// Rate limiters (login brute-force guard + AI audit limiter)
interface RateLimitBucket {
  timestamps: number[];
}

function createRateLimiter(shortMs: number, shortMax: number, longMs: number, longMax: number) {
  const buckets = new Map<string, RateLimitBucket>();
  return (key: string): { allowed: boolean; retryAfterSec: number; remaining: number } => {
    const now = Date.now();
    if (buckets.size > 1000) {
      for (const [k, bucket] of buckets.entries()) {
        const fresh = bucket.timestamps.filter((t) => now - t < longMs);
        if (fresh.length === 0) {
          buckets.delete(k);
        } else {
          bucket.timestamps = fresh;
        }
      }
    }

    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < longMs);

    const recentShort = bucket.timestamps.filter((t) => now - t < shortMs);
    if (recentShort.length >= shortMax) {
      const oldestShort = recentShort[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((shortMs - (now - oldestShort)) / 1000));
      buckets.set(key, bucket);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }

    if (bucket.timestamps.length >= longMax) {
      const oldestLong = bucket.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((longMs - (now - oldestLong)) / 1000));
      buckets.set(key, bucket);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, shortMax - (recentShort.length + 1)),
    };
  };
}

const checkAuditRateLimit = createRateLimiter(60 * 1000, 5, 10 * 60 * 1000, 20);
const checkDemoAuditRateLimit = createRateLimiter(60 * 1000, 2, 10 * 60 * 1000, 6);
const checkLoginRateLimit = createRateLimiter(60 * 1000, 8, 5 * 60 * 1000, 15);

function verifyMagicBytes(base64Payload: string, declaredMime: string): { valid: boolean; reason?: string } {
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(base64Payload)) {
    return { valid: false, reason: 'Encoding file base64 tidak valid.' };
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length < 12) {
    return { valid: false, reason: 'File terlalu kecil atau rusak.' };
  }
  if (buffer.length > MAX_FILE_BYTES) {
    return { valid: false, reason: 'Ukuran file melebihi batas maksimal 7,5 MB.' };
  }

  const startsWith = (bytes: number[], offset = 0): boolean =>
    buffer.length >= offset + bytes.length &&
    bytes.every((b, idx) => buffer[offset + idx] === b);

  const isPdf = startsWith([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
  const isJpeg = startsWith([0xff, 0xd8, 0xff]);
  const isPng = startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isWebp =
    startsWith([0x52, 0x49, 0x46, 0x46], 0) && startsWith([0x57, 0x45, 0x42, 0x50], 8);
  const ftypAscii = buffer.subarray(4, 8).toString('ascii');
  const brandAscii = buffer.subarray(8, 12).toString('ascii');
  const isHeic =
    ftypAscii === 'ftyp' &&
    ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heif'].includes(brandAscii);

  switch (declaredMime) {
    case 'application/pdf':
      return isPdf
        ? { valid: true }
        : { valid: false, reason: 'Signature magic bytes tidak cocok dengan dokumen PDF asli.' };
    case 'image/jpeg':
      return isJpeg
        ? { valid: true }
        : { valid: false, reason: 'Signature magic bytes tidak cocok dengan gambar JPEG asli.' };
    case 'image/png':
      return isPng
        ? { valid: true }
        : { valid: false, reason: 'Signature magic bytes tidak cocok dengan gambar PNG asli.' };
    case 'image/webp':
      return isWebp
        ? { valid: true }
        : { valid: false, reason: 'Signature magic bytes tidak cocok dengan gambar WebP asli.' };
    case 'image/heic':
    case 'image/heif':
      return isHeic
        ? { valid: true }
        : { valid: false, reason: 'Signature magic bytes tidak cocok dengan gambar HEIC/HEIF asli.' };
    default:
      return { valid: false, reason: 'Tipe file tidak diizinkan.' };
  }
}

function maskAuditForAdmin(item: StoredAuditItem): StoredAuditItem {
  const { supervisorApproval: _hiddenApproval, ...restResult } = item.result;
  return {
    ...item,
    result: {
      ...restResult,
      status:
        item.result.status === 'DISETUJUI_ATASAN' ? 'WAJAR' : item.result.status,
    },
  };
}

interface RawGeminiAudit {
  documentType: 'STRUK_RESMI' | 'NOTA_MANUAL' | 'TANPA_NOTA_WARUNG';
  status: 'WAJAR' | 'PERLU_KLARIFIKASI' | 'TIDAK_WAJAR';
  score: number;
  summary: string;
  merchantName: string;
  transactionDate: string;
  totalAmount: number;
  checks: RawCheckItem[];
}

interface BpkkRequestInput {
  warungName: string;
  description: string;
  claimedAmount: number;
  requesterName: string;
}

function formatRupiahServer(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function createBpkkVoucherNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `BPKK-${y}${m}${d}-${suffix}`;
}

function normalizeAuditResponse(
  raw: RawGeminiAudit,
  params: {
    generalCap: number;
    noReceiptCap: number;
    monthlyBudget: number;
    monthlyNoReceiptMaxPercent: number;
    currentMonthNoReceiptTotal: number;
    isBpkkMode: boolean;
    bpkkInput?: BpkkRequestInput;
  },
): StoredAuditResult {
  const {
    generalCap,
    noReceiptCap,
    monthlyBudget,
    monthlyNoReceiptMaxPercent,
    currentMonthNoReceiptTotal,
    isBpkkMode,
    bpkkInput,
  } = params;

  const validDocTypes = new Set(['STRUK_RESMI', 'NOTA_MANUAL', 'TANPA_NOTA_WARUNG']);
  let documentType: 'STRUK_RESMI' | 'NOTA_MANUAL' | 'TANPA_NOTA_WARUNG' =
    validDocTypes.has(raw.documentType) ? raw.documentType : 'NOTA_MANUAL';

  if (isBpkkMode) {
    documentType = 'TANPA_NOTA_WARUNG';
  }

  let totalAmount =
    typeof raw.totalAmount === 'number' && Number.isFinite(raw.totalAmount) && raw.totalAmount >= 0
      ? Math.round(raw.totalAmount)
      : 0;

  if (isBpkkMode && bpkkInput && bpkkInput.claimedAmount > 0 && totalAmount === 0) {
    totalAmount = bpkkInput.claimedAmount;
  }

  let score =
    typeof raw.score === 'number' && Number.isFinite(raw.score)
      ? Math.max(0, Math.min(100, Math.round(raw.score)))
      : 50;

  const validStatuses = new Set(['WAJAR', 'PERLU_KLARIFIKASI', 'TIDAK_WAJAR']);
  let status: 'WAJAR' | 'PERLU_KLARIFIKASI' | 'TIDAK_WAJAR' | 'PENDING_APPROVAL' =
    validStatuses.has(raw.status)
      ? raw.status
      : score >= 80
        ? 'WAJAR'
        : score >= 50
          ? 'PERLU_KLARIFIKASI'
          : 'TIDAK_WAJAR';

  const checks: RawCheckItem[] = Array.isArray(raw.checks)
    ? raw.checks
        .filter((c) => c && typeof c.aspect === 'string' && typeof c.detail === 'string')
        .slice(0, 16)
        .map((c) => ({
          aspect: c.aspect.trim().slice(0, 160) || 'Pemeriksaan Umum',
          status:
            c.status === 'OK' || c.status === 'WARNING' || c.status === 'ERROR'
              ? c.status
              : 'WARNING',
          detail: c.detail.trim().slice(0, 1000) || 'Pemeriksaan selesai.',
        }))
    : [];

  if (documentType === 'TANPA_NOTA_WARUNG' && totalAmount > noReceiptCap) {
    if (status === 'WAJAR') status = 'PERLU_KLARIFIKASI';
    if (score >= 80) score = 72;
    const hasNoReceiptCapCheck = checks.some(
      (c) =>
        c.aspect.toLowerCase().includes('tanpa nota') ||
        c.detail.toLowerCase().includes('tanpa nota'),
    );
    if (!hasNoReceiptCapCheck) {
      checks.push({
        aspect: 'Kepatuhan Batas Tanpa Nota',
        status: 'WARNING',
        detail: `Nominal ${formatRupiahServer(totalAmount)} melebihi batas maksimal tanpa nota/warung (${formatRupiahServer(noReceiptCap)}). Di atas batas ini wajib nota toko/kuitansi.`,
      });
    }
  }

  if (documentType === 'TANPA_NOTA_WARUNG' && monthlyBudget > 0 && monthlyNoReceiptMaxPercent > 0) {
    const monthlyCapAmount = Math.round((monthlyBudget * monthlyNoReceiptMaxPercent) / 100);
    const projectedTotal = currentMonthNoReceiptTotal + totalAmount;
    const projectedPct = ((projectedTotal / monthlyBudget) * 100).toFixed(1);

    if (projectedTotal > monthlyCapAmount) {
      if (status === 'WAJAR') status = 'PERLU_KLARIFIKASI';
      if (score >= 80) score = 68;
      checks.push({
        aspect: `Batas Akumulasi Bulanan (Maks ${monthlyNoReceiptMaxPercent}%)`,
        status: 'ERROR',
        detail: `Akumulasi tanpa nota bulan ini menjadi ${formatRupiahServer(projectedTotal)} (${projectedPct}% dari anggaran ${formatRupiahServer(monthlyBudget)}), melebihi batas maksimal ${formatRupiahServer(monthlyCapAmount)}.`,
      });
    } else {
      checks.push({
        aspect: `Batas Akumulasi Bulanan (Maks ${monthlyNoReceiptMaxPercent}%)`,
        status: 'OK',
        detail: `Akumulasi bulan ini menjadi ${formatRupiahServer(projectedTotal)} (${projectedPct}%), masih di bawah batas ${formatRupiahServer(monthlyCapAmount)}.`,
      });
    }
  }

  if (totalAmount > generalCap && status === 'WAJAR') {
    status = 'PERLU_KLARIFIKASI';
    if (score >= 80) score = 74;
    const hasGeneralCapCheck = checks.some(
      (c) =>
        c.aspect.toLowerCase().includes('plafon') ||
        c.detail.toLowerCase().includes('plafon'),
    );
    if (!hasGeneralCapCheck) {
      checks.push({
        aspect: 'Kepatuhan Plafon Umum',
        status: 'WARNING',
        detail: `Nominal ${formatRupiahServer(totalAmount)} melampaui plafon maksimal umum (${formatRupiahServer(generalCap)}).`,
      });
    }
  }

  let summary = (raw.summary || 'Pemeriksaan bukti transaksi selesai.').trim();
  if (documentType === 'TANPA_NOTA_WARUNG' && status === 'WAJAR') {
    status = 'PENDING_APPROVAL';
    checks.push({
      aspect: 'Otorisasi Atasan (Pihak Kedua)',
      status: 'WARNING',
      detail:
        'Transaksi tanpa bukti eksternal otomatis berstatus Pending Approval hingga disetujui oleh atasan.',
    });
    if (!summary.toLowerCase().includes('otorisasi') && !summary.toLowerCase().includes('persetujuan')) {
      summary = `${summary} Menunggu otorisasi atasan (Pending Approval).`;
    }
  }

  if (status === 'WAJAR' && score < 80) {
    score = 80;
  } else if (status === 'PERLU_KLARIFIKASI' && (score < 50 || score > 79)) {
    score = Math.min(79, Math.max(50, score));
  } else if (status === 'TIDAK_WAJAR' && score > 49) {
    score = 49;
  }

  if (checks.length === 0) {
    checks.push({
      aspect: 'Kelengkapan Bukti Transaksi',
      status: status === 'WAJAR' ? 'OK' : status === 'TIDAK_WAJAR' ? 'ERROR' : 'WARNING',
      detail: summary.slice(0, 1000),
    });
  }

  const merchantName = (
    isBpkkMode && bpkkInput?.warungName
      ? bpkkInput.warungName
      : (raw.merchantName || 'Tidak teridentifikasi').trim()
  ).slice(0, 160);

  const transactionDate = (
    isBpkkMode && (!raw.transactionDate || raw.transactionDate === 'Tidak tercantum')
      ? new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(new Date())
      : (raw.transactionDate || 'Tidak tercantum').trim()
  ).slice(0, 64);

  const boundedChecks = checks.slice(0, 20).map((c) => ({
    aspect: c.aspect.slice(0, 160),
    status: c.status,
    detail: c.detail.slice(0, 1000),
  }));

  const result: StoredAuditResult = {
    documentType,
    status,
    score,
    summary: summary.slice(0, 1200) || 'Pemeriksaan bukti transaksi selesai.',
    merchantName: merchantName || 'Tidak teridentifikasi',
    transactionDate: transactionDate || 'Tidak tercantum',
    totalAmount,
    checks: boundedChecks,
  };

  if (isBpkkMode && bpkkInput) {
    result.bpkkVoucher = {
      voucherNumber: createBpkkVoucherNumber(),
      warungName: bpkkInput.warungName.slice(0, 120),
      description: bpkkInput.description.slice(0, 300),
      claimedAmount: totalAmount || bpkkInput.claimedAmount,
      requesterName: bpkkInput.requesterName.slice(0, 100),
      createdAt: new Date().toISOString(),
    };
  }

  return result;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Normalize Netlify Functions base path so Express routes match /api/* seamlessly
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      const stripped = req.url.slice('/.netlify/functions/api'.length);
      req.url = stripped.startsWith('/api')
        ? stripped
        : `/api${stripped.startsWith('/') ? stripped : `/${stripped}`}`;
    }
    next();
  });

  // HTTP Security Headers (iframe-safe for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  // 1. Auth Status (tells LoginScreen which initial roles still need activation)
  app.get('/api/auth/status', (_req, res) => {
    const hasEnvAdmin = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const hasEnvAtasan = Boolean(process.env.ATASAN_PASSCODE?.trim());
    const hasAdmin = hasEnvAdmin || store.users.some((u) => u.role === 'admin');
    const hasAtasan = hasEnvAtasan || store.users.some((u) => u.role === 'atasan');
    res.json({
      initialized: hasAdmin && hasAtasan,
      hasAdmin,
      hasAtasan,
    });
  });

  // 2. First-Run Atomic Bootstrap (claims 1 unclaimed role slot at a time, then locks)
  app.post('/api/auth/bootstrap', (req, res) => {
    const body = req.body as {
      role?: unknown;
      username?: unknown;
      password?: unknown;
      displayName?: unknown;
    };

    const role: UserRole | null =
      body.role === 'admin' ? 'admin' : body.role === 'atasan' ? 'atasan' : null;
    if (!role) {
      res.status(400).json({ error: 'Pilih peran akun yang valid (admin atau atasan).' });
      return;
    }

    const hasEnvAdmin = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const hasEnvAtasan = Boolean(process.env.ATASAN_PASSCODE?.trim());
    const roleAlreadyExists =
      role === 'admin'
        ? hasEnvAdmin || store.users.some((u) => u.role === 'admin')
        : hasEnvAtasan || store.users.some((u) => u.role === 'atasan');

    if (roleAlreadyExists) {
      res.status(409).json({
        error: `Akun ${role === 'atasan' ? 'Atasan' : 'Admin'} sudah aktif. Silakan masuk melalui form login.`,
      });
      return;
    }

    const username =
      typeof body.username === 'string'
        ? body.username.trim().toLowerCase()
        : role;
    const password = typeof body.password === 'string' ? body.password : '';
    const displayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 120)
        : role === 'atasan'
          ? 'Atasan / Manajer Keuangan'
          : 'Staf Admin Input';

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).',
      });
      return;
    }
    if (store.users.some((u) => u.username === username)) {
      res.status(409).json({ error: 'Username tersebut sudah digunakan.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const now = new Date().toISOString();
    const cred = hashPassword(password);
    const newUser: StoredUser = {
      uid: `usr_${role}_${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName,
      role,
      passwordSalt: cred.salt,
      passwordHash: cred.hash,
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(newUser);
    saveStore(store);

    const sessionUser: SessionUser = {
      uid: newUser.uid,
      username: newUser.username,
      displayName: newUser.displayName,
      role: newUser.role,
    };
    res.json({ token: createSessionToken(sessionUser), user: sessionUser });
  });

  // 3. Username & Password Login
  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkLoginRateLimit(`login:${clientIp}`);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error: `Terlalu banyak percobaan login. Silakan tunggu ${rate.retryAfterSec} detik.`,
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown };
    const username =
      typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    // Check env overrides first (env passcodes override fallback hashes)
    const envAtasanPass = process.env.ATASAN_PASSCODE?.trim();
    const envAdminPass = process.env.ADMIN_PASSCODE?.trim();

    if (username === 'atasan' && envAtasanPass) {
      if (verifyConstantTimeString(password, envAtasanPass)) {
        const user: SessionUser = {
          uid: 'env_atasan',
          username: 'atasan',
          displayName: 'Atasan Utama',
          role: 'atasan',
          isEnvAccount: true,
        };
        res.json({ token: createSessionToken(user), user });
        return;
      }
      res.status(401).json({ error: 'Username atau password tidak sesuai.' });
      return;
    }

    if (username === 'admin' && envAdminPass) {
      if (verifyConstantTimeString(password, envAdminPass)) {
        const user: SessionUser = {
          uid: 'env_admin',
          username: 'admin',
          displayName: 'Staf Admin Input',
          role: 'admin',
          isEnvAccount: true,
        };
        res.json({ token: createSessionToken(user), user });
        return;
      }
      res.status(401).json({ error: 'Username atau password tidak sesuai.' });
      return;
    }

    // Check server-side hashed users
    const found = store.users.find((u) => u.username === username);
    if (!found || !verifyPasswordHash(password, found.passwordSalt, found.passwordHash)) {
      res.status(401).json({ error: 'Username atau password tidak sesuai.' });
      return;
    }

    const sessionUser: SessionUser = {
      uid: found.uid,
      username: found.username,
      displayName: found.displayName,
      role: found.role,
    };
    res.json({ token: createSessionToken(sessionUser), user: sessionUser });
  });

  // 3b. Isolated Demo Sandbox Login (never exposes secrets or touches real store)
  app.post('/api/auth/demo', (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkLoginRateLimit(`demo:${clientIp}`);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error: `Terlalu banyak percobaan masuk demo. Silakan tunggu ${rate.retryAfterSec} detik.`,
      });
      return;
    }

    const body = req.body as { role?: unknown };
    const role: UserRole | null =
      body.role === 'admin' ? 'admin' : body.role === 'atasan' ? 'atasan' : null;
    if (!role) {
      res.status(400).json({ error: 'Pilih peran demo yang valid (admin atau atasan).' });
      return;
    }

    const demoUser: SessionUser = {
      uid: role === 'atasan' ? 'demo_atasan' : 'demo_admin',
      username: role === 'atasan' ? 'demo_atasan' : 'demo_admin',
      displayName: role === 'atasan' ? 'Demo Atasan' : 'Demo Admin',
      role,
      isDemoSandbox: true,
    };
    res.json({ token: createSessionToken(demoUser), user: demoUser });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // 4. Audits & Policy Routes (Protected & Sandbox-Isolated)
  app.get('/api/audits', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const activeAudits = user.isDemoSandbox ? demoStore.audits : store.audits;
    const activeSettings = user.isDemoSandbox ? demoStore.settings : store.settings;

    const visibleAudits =
      user.role === 'atasan'
        ? activeAudits
        : activeAudits
            .filter((item) => item.ownerUid === user.uid)
            .map(maskAuditForAdmin);

    const sorted = [...visibleAudits].sort((a, b) =>
      b.auditedAt.localeCompare(a.auditedAt),
    );
    res.json({
      audits: sorted,
      settings: activeSettings,
    });
  });

  app.post('/api/audit', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.authUser!;
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const rate = user.isDemoSandbox
        ? checkDemoAuditRateLimit(`demo_audit:${clientIp}`)
        : checkAuditRateLimit(`${user.uid}:${clientIp}`);
      res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSec));
        res.status(429).json({
          error: `Terlalu banyak permintaan pemeriksaan dalam waktu singkat. Coba lagi dalam ${rate.retryAfterSec} detik.`,
        });
        return;
      }

      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        fileName?: unknown;
        fieldContext?: unknown;
        generalCap?: unknown;
        noReceiptCap?: unknown;
        monthlyBudget?: unknown;
        monthlyNoReceiptMaxPercent?: unknown;
        inputMode?: unknown;
        bpkkDraft?: {
          warungName?: unknown;
          description?: unknown;
          claimedAmount?: unknown;
          requesterName?: unknown;
        };
      };

      if (typeof body.imageBase64 !== 'string' || body.imageBase64.trim().length === 0) {
        res.status(400).json({ error: 'File bukti transaksi wajib diunggah.' });
        return;
      }

      const dataUrlMatch = body.imageBase64.match(/^data:([^;]+);base64,/);
      const inferredMime = dataUrlMatch?.[1]?.toLowerCase();
      const requestedMime =
        typeof body.mimeType === 'string' && body.mimeType.trim()
          ? body.mimeType.trim().toLowerCase()
          : inferredMime || 'image/jpeg';

      if (!ALLOWED_MIME_TYPES.has(requestedMime)) {
        res.status(400).json({
          error: 'Format file tidak didukung. Gunakan PDF, JPEG/JPG, PNG, atau WebP.',
        });
        return;
      }
      const mimeType = requestedMime;

      const cleanBase64 = body.imageBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
      if (cleanBase64.length > MAX_BASE64_LENGTH) {
        res.status(400).json({ error: 'Ukuran file terlalu besar. Maksimal 7,5 MB.' });
        return;
      }

      // Magic Bytes Validation
      const magicCheck = verifyMagicBytes(cleanBase64, mimeType);
      if (!magicCheck.valid) {
        res.status(400).json({
          error: magicCheck.reason || 'File tidak lolos validasi keamanan magic bytes.',
        });
        return;
      }

      const fieldContext =
        typeof body.fieldContext === 'string' ? body.fieldContext.trim().slice(0, 500) : '';
      const fileName =
        typeof body.fileName === 'string' && body.fileName.trim()
          ? body.fileName.trim().slice(0, 180)
          : 'bukti-transaksi';

      const activeSettings = user.isDemoSandbox ? demoStore.settings : store.settings;
      const activeAudits = user.isDemoSandbox ? demoStore.audits : store.audits;

      const generalCap =
        typeof body.generalCap === 'number' && Number.isFinite(body.generalCap) && body.generalCap >= 0
          ? Math.round(body.generalCap)
          : activeSettings.generalCap;

      const noReceiptCap =
        typeof body.noReceiptCap === 'number' &&
        Number.isFinite(body.noReceiptCap) &&
        body.noReceiptCap >= 0
          ? Math.round(body.noReceiptCap)
          : activeSettings.noReceiptCap;

      const monthlyBudget =
        typeof body.monthlyBudget === 'number' &&
        Number.isFinite(body.monthlyBudget) &&
        body.monthlyBudget >= 0
          ? Math.round(body.monthlyBudget)
          : activeSettings.monthlyBudget;

      const monthlyNoReceiptMaxPercent =
        typeof body.monthlyNoReceiptMaxPercent === 'number' &&
        Number.isFinite(body.monthlyNoReceiptMaxPercent) &&
        body.monthlyNoReceiptMaxPercent >= 0 &&
        body.monthlyNoReceiptMaxPercent <= 100
          ? Number(body.monthlyNoReceiptMaxPercent)
          : activeSettings.monthlyNoReceiptMaxPercent;

      // Compute current month no-receipt accumulation directly from active store
      const nowMonth = new Date().toISOString().slice(0, 7);
      const currentMonthNoReceiptTotal = activeAudits.reduce((sum, item) => {
        if (
          item.auditedAt.slice(0, 7) === nowMonth &&
          item.result.documentType === 'TANPA_NOTA_WARUNG' &&
          item.result.status !== 'TIDAK_WAJAR'
        ) {
          return sum + item.result.totalAmount;
        }
        return sum;
      }, 0);

      const isBpkkMode = body.inputMode === 'BPKK_WARUNG';
      let bpkkInput: BpkkRequestInput | undefined;

      if (isBpkkMode) {
        const warungName =
          typeof body.bpkkDraft?.warungName === 'string'
            ? body.bpkkDraft.warungName.trim().slice(0, 120)
            : '';
        const description =
          typeof body.bpkkDraft?.description === 'string'
            ? body.bpkkDraft.description.trim().slice(0, 300)
            : '';
        const requesterName =
          typeof body.bpkkDraft?.requesterName === 'string'
            ? body.bpkkDraft.requesterName.trim().slice(0, 100)
            : '';
        const claimedAmount =
          typeof body.bpkkDraft?.claimedAmount === 'number' &&
          Number.isFinite(body.bpkkDraft.claimedAmount) &&
          body.bpkkDraft.claimedAmount > 0
            ? Math.round(body.bpkkDraft.claimedAmount)
            : 0;

        if (!warungName || !description || claimedAmount <= 0 || !requesterName) {
          res.status(400).json({
            error:
              'Pada mode BPKK Warung, lengkapi Nama Warung, Keperluan, Nominal Klaim (> 0), dan Nama Pemohon.',
          });
          return;
        }

        bpkkInput = {
          warungName,
          description,
          claimedAmount,
          requesterName,
        };
      }

      const ai = getGeminiClient();

      const systemInstruction = `Anda adalah "CekNota AI", auditor internal petty cash dan bukti pengeluaran UMKM di Indonesia yang objektif, teliti, dan memahami konteks transaksi lokal Indonesia (minimarket, warteg/warung, bengkel, toko bangunan, parkir, ojek, nota kontan tulis tangan).

TUGAS ANDA:
Analisis gambar atau dokumen PDF bukti transaksi dan konteks lapangan, lalu keluarkan hasil audit dalam JSON terstruktur berbahasa Indonesia yang lugas dan profesional.

ATURAN KLASIFIKASI (documentType):
1. "STRUK_RESMI": Struk kasir mesin POS/thermal (Indomaret, Alfamart, restoran, SPBU, apotek, toko ritel modern) atau invoice resmi tercetak komputer.
2. "NOTA_MANUAL": Nota kontan/faktur tulis tangan dari toko UMKM, warung makan, toko ATK, bengkel, toko material, atau kuitansi tulis tangan.
3. "TANPA_NOTA_WARUNG": Foto fisik barang di warung/lapangan (misalnya galon air, jajanan pasar, bahan baku, bukti parkir, foto pekerjaan/ongkos lapangan) tanpa ada nota atau struk tertulis.

ATURAN AUDIT BERDASARKAN JENIS DOKUMEN:
- Jika "STRUK_RESMI":
  1) Periksa ketepatan aritmetika: jumlahkan (harga satuan x qty - diskon + pajak/PPN/biaya layanan = total). Jelaskan detail hitungan.
  2) Periksa kelengkapan identitas toko (nama toko/cabang) dan tanggal transaksi.
  3) Periksa item terlarang atau tidak wajar untuk petty cash bisnis (rokok, minuman beralkohol, barang keperluan pribadi non-usaha, voucher hiburan). Jika ada item terlarang, beri status "ERROR" pada aspek tersebut dan status keseluruhan "TIDAK_WAJAR".

- Jika "NOTA_MANUAL" (tulis tangan):
  1) ATURAN MUTLAK: JANGAN PERNAH memberi penalti, WARNING, atau ERROR hanya karena tidak ada NPWP, nomor seri faktur pajak, barcode, atau jam cetak digital. Nota manual UMKM memang tidak memilikinya.
  2) Fokus periksa:
     - Kejelasan tanggal dan kesesuaian penulisan nominal angka vs huruf terbilang serta penjumlahan baris item.
     - Keberadaan tanda tangan / paraf penerima uang atau stempel toko (jika tidak ada sama sekali, beri WARNING ringan).
     - Keterangan tujuan pembayaran yang spesifik: jika hanya tertulis kalimat kabur/umum seperti "untuk pembayaran barang", "pembelian", atau "keperluan kantor" tanpa rincian item/jasa yang jelas, WAJIB tandai aspek "Spesifikasi Tujuan Pembayaran" dengan status "WARNING".
     - Kewajaran harga satuan barang/jasa dibanding rata-rata harga pasar wajar di Indonesia (benchmarking harga pasar untuk mendeteksi mark-up).

- Jika "TANPA_NOTA_WARUNG" (foto barang warung/parkir / BPKK):
  1) Validasi secara visual apakah foto barang/objek sesuai dengan klaim nominal dan keperluan (misal 1 galon isi ulang/aqua di warung wajarnya Rp6.000–Rp25.000). Jika klaim nominal terlalu mahal secara ekstrem dibanding barang di foto atau foto tidak relevan sama sekali, beri status "TIDAK_WAJAR" (skor 0-49).
  2) Wajib beri status "PERLU_KLARIFIKASI" (atau "TIDAK_WAJAR" bila sangat janggal) jika total nominal melebihi Batas Maksimal Tanpa Nota/Warung.

KEBIJAKAN PLAFON TRANSAKSI:
- Plafon Maksimal Umum: ${formatRupiahServer(generalCap)}
- Batas Maksimal Tanpa Nota/Warung: ${formatRupiahServer(noReceiptCap)}
Selalu cantumkan pemeriksaan kepatuhan plafon dan kewajaran harga di dalam daftar checks.

SKALA PENILAIAN:
- "WAJAR": skor 80-100
- "PERLU_KLARIFIKASI": skor 50-79
- "TIDAK_WAJAR": skor 0-49`;

      const bpkkContextBlock = bpkkInput
        ? `\nMODE PENGELUARAN INFORMAL (BPKK DIGITAL - PENGGANTI STRUK):
- Nama Warung / Lokasi: "${bpkkInput.warungName}"
- Keperluan / Rincian Barang: "${bpkkInput.description}"
- Nominal Klaim: ${formatRupiahServer(bpkkInput.claimedAmount)}
- Pemohon: "${bpkkInput.requesterName}"
Gunakan nominal klaim ${bpkkInput.claimedAmount} sebagai totalAmount dan verifikasi apakah foto barang/kondisi lapangan yang diunggah cocok dan wajar dengan klaim tersebut.`
        : '';

      const promptText = `Lakukan audit kewajaran petty cash untuk bukti transaksi terlampir.
Konteks Lapangan dari staf: ${fieldContext ? `"${fieldContext}"` : '(Tidak diisi oleh staf)'}${bpkkContextBlock}
Kebijakan Perusahaan:
- Plafon Maksimal Umum: ${formatRupiahServer(generalCap)}
- Batas Maksimal Tanpa Nota/Warung: ${formatRupiahServer(noReceiptCap)}

Ekstrak nama merchant/lokasi, tanggal transaksi (format ringkas seperti "28 Nov 2026" atau sesuai yang tertera), total nominal dalam angka Rupiah bulat (tanpa titik/Rp), klasifikasi dokumen, skor 0-100, status audit, ringkasan temuan 1-2 kalimat, dan rincian pemeriksaan per aspek.`;

      const auditSchema = {
        type: Type.OBJECT,
        properties: {
          documentType: {
            type: Type.STRING,
            enum: ['STRUK_RESMI', 'NOTA_MANUAL', 'TANPA_NOTA_WARUNG'],
          },
          status: {
            type: Type.STRING,
            enum: ['WAJAR', 'PERLU_KLARIFIKASI', 'TIDAK_WAJAR'],
          },
          score: { type: Type.INTEGER },
          summary: { type: Type.STRING },
          merchantName: { type: Type.STRING },
          transactionDate: { type: Type.STRING },
          totalAmount: { type: Type.NUMBER },
          checks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                aspect: { type: Type.STRING },
                status: { type: Type.STRING, enum: ['OK', 'WARNING', 'ERROR'] },
                detail: { type: Type.STRING },
              },
              required: ['aspect', 'status', 'detail'],
            },
          },
        },
        required: [
          'documentType',
          'status',
          'score',
          'summary',
          'merchantName',
          'transactionDate',
          'totalAmount',
          'checks',
        ],
      };

      const isTransientError = (err: unknown): boolean => {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        return (
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('overloaded') ||
          msg.includes('ECONNRESET') ||
          msg.includes('ETIMEDOUT') ||
          msg.includes('fetch failed')
        );
      };

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      const modelSequence = [
        { model: 'gemini-4-hydrogen', delayMs: 0 },
        { model: 'gemini-4-hydrogen', delayMs: 900 },
        { model: 'gemini-4-hydrogen', delayMs: 1800 },
        { model: 'gemini-3.1-flash-lite', delayMs: 400 },
      ];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastError: unknown = null;

      for (const attempt of modelSequence) {
        if (attempt.delayMs > 0) {
          await sleep(attempt.delayMs);
        }
        try {
          response = await ai.models.generateContent({
            model: attempt.model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: cleanBase64,
                  },
                },
                { text: promptText },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: auditSchema,
            },
          });
          break;
        } catch (err) {
          lastError = err;
          if (!isTransientError(err)) {
            throw err;
          }
          console.warn(
            `Transient Gemini error on ${attempt.model}, retrying...`,
            err instanceof Error ? err.message : err,
          );
        }
      }

      if (!response) {
        throw lastError ?? new Error('Model AI sedang sibuk sementara (503).');
      }

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Model AI tidak mengembalikan hasil audit.' });
        return;
      }

      const parsed = JSON.parse(rawText) as RawGeminiAudit;
      const normalized = normalizeAuditResponse(parsed, {
        generalCap,
        noReceiptCap,
        monthlyBudget,
        monthlyNoReceiptMaxPercent,
        currentMonthNoReceiptTotal,
        isBpkkMode,
        bpkkInput,
      });

      const effectiveContext = (
        fieldContext ||
        (isBpkkMode && bpkkInput ? `${bpkkInput.warungName}: ${bpkkInput.description}` : '')
      ).slice(0, 500);

      const newAudit: StoredAuditItem = {
        id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        ownerUid: user.uid,
        ownerName: user.displayName,
        ownerUsername: user.username,
        auditedAt: new Date().toISOString(),
        fieldContext: effectiveContext,
        fileName,
        policy: {
          generalCap,
          noReceiptCap,
          monthlyBudget,
          monthlyNoReceiptMaxPercent,
        },
        result: normalized,
      };

      if (user.isDemoSandbox) {
        demoStore.audits.unshift(newAudit);
        if (demoStore.audits.length > 30) {
          demoStore.audits.length = 30;
        }
      } else {
        store.audits.unshift(newAudit);
        saveStore(store);
      }

      res.json({ audit: newAudit });
    } catch (error) {
      console.error('Audit API error:', error);
      const message =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menganalisis bukti transaksi.';

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(401).json({
          error: 'Kunci API Gemini tidak valid atau belum aktif. Periksa panel Settings > Secrets.',
        });
        return;
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Batas kuota API Gemini tercapai. Silakan coba beberapa saat lagi.',
        });
        return;
      }
      if (
        message.includes('503') ||
        message.includes('UNAVAILABLE') ||
        message.includes('high demand') ||
        message.includes('overloaded')
      ) {
        res.status(503).json({
          error:
            'Server AI sedang mengalami lonjakan trafik sementara (503). Silakan tekan tombol Periksa Kewajaran Sekarang sekali lagi dalam beberapa detik.',
        });
        return;
      }

      res.status(500).json({ error: message });
    }
  });

  // 5. Manual Clarification & Nominal Correction
  app.patch('/api/audits/:id/clarify', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const auditId = req.params.id;
    const targetAudits = user.isDemoSandbox ? demoStore.audits : store.audits;
    const idx = targetAudits.findIndex((a) => a.id === auditId);
    if (idx === -1) {
      res.status(404).json({ error: 'Data audit tidak ditemukan.' });
      return;
    }

    const existing = targetAudits[idx];
    if (user.role !== 'atasan' && existing.ownerUid !== user.uid) {
      res.status(403).json({ error: 'Anda tidak memiliki akses untuk mengubah transaksi ini.' });
      return;
    }

    if (existing.result.status === 'DISETUJUI_ATASAN' && user.role !== 'atasan') {
      res.status(403).json({
        error: 'Transaksi yang sudah disetujui atasan tidak dapat diubah oleh Admin.',
      });
      return;
    }

    const body = req.body as {
      note?: unknown;
      correction?: { correctedAmount?: unknown; routeToApproval?: unknown };
    };

    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 600) : '';
    if (note.length < 5) {
      res.status(400).json({ error: 'Alasan klarifikasi minimal 5 karakter.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const origStatus =
      existing.result.status === 'WAJAR_DENGAN_CATATAN' ||
      existing.result.status === 'DISETUJUI_ATASAN'
        ? existing.result.originalStatus
        : existing.result.status;

    let nextAmount = existing.result.totalAmount;
    let amountCorrection = existing.result.amountCorrection;
    let nextStatus: NormalizedStatus = 'WAJAR_DENGAN_CATATAN';

    if (body.correction && typeof body.correction.correctedAmount === 'number') {
      const corrected = Math.round(body.correction.correctedAmount);
      if (!Number.isFinite(corrected) || corrected <= 0 || corrected > 1_000_000_000) {
        res.status(400).json({ error: 'Nominal terkoreksi harus bernilai positif yang valid.' });
        return;
      }
      amountCorrection = {
        originalAmount: existing.result.totalAmount,
        correctedAmount: corrected,
        reason: note,
        correctedAt: nowIso,
      };
      nextAmount = corrected;
      if (body.correction.routeToApproval === true) {
        nextStatus = 'PENDING_APPROVAL';
      }
    }

    const updated: StoredAuditItem = {
      ...existing,
      result: {
        ...existing.result,
        originalStatus: origStatus,
        status: nextStatus,
        totalAmount: nextAmount,
        bpkkVoucher: existing.result.bpkkVoucher
          ? { ...existing.result.bpkkVoucher, claimedAmount: nextAmount }
          : undefined,
        amountCorrection,
        manualClarification: {
          note,
          verifiedAt: nowIso,
        },
      },
    };

    targetAudits[idx] = updated;
    if (!user.isDemoSandbox) {
      saveStore(store);
    }

    res.json({
      audit: user.role === 'atasan' ? updated : maskAuditForAdmin(updated),
    });
  });

  // 6. Supervisor Approval (Strictly Atasan Only)
  app.post('/api/audits/:id/approve', requireAuth, requireAtasan, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const auditId = req.params.id;
    const targetAudits = user.isDemoSandbox ? demoStore.audits : store.audits;
    const idx = targetAudits.findIndex((a) => a.id === auditId);
    if (idx === -1) {
      res.status(404).json({ error: 'Data audit tidak ditemukan.' });
      return;
    }

    const body = req.body as { approverName?: unknown; note?: unknown };
    const approverName =
      typeof body.approverName === 'string' ? body.approverName.trim().slice(0, 120) : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';

    if (approverName.length < 2) {
      res.status(400).json({ error: 'Nama atasan penyetuju minimal 2 karakter.' });
      return;
    }

    const existing = targetAudits[idx];
    const origStatus =
      existing.result.status === 'WAJAR_DENGAN_CATATAN' ||
      existing.result.status === 'DISETUJUI_ATASAN'
        ? existing.result.originalStatus
        : existing.result.status;

    const updated: StoredAuditItem = {
      ...existing,
      result: {
        ...existing.result,
        originalStatus: origStatus,
        status: 'DISETUJUI_ATASAN',
        supervisorApproval: {
          approverName,
          approverUid: user.uid,
          note,
          approvedAt: new Date().toISOString(),
        },
      },
    };

    targetAudits[idx] = updated;
    if (!user.isDemoSandbox) {
      saveStore(store);
    }
    res.json({ audit: updated });
  });

  // 7. Delete Audit (Strictly Atasan Only)
  app.delete('/api/audits/:id', requireAuth, requireAtasan, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const auditId = req.params.id;
    if (user.isDemoSandbox) {
      const prevLen = demoStore.audits.length;
      demoStore.audits = demoStore.audits.filter((a) => a.id !== auditId);
      if (demoStore.audits.length === prevLen) {
        res.status(404).json({ error: 'Data audit tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
      return;
    }

    const prevLen = store.audits.length;
    store.audits = store.audits.filter((a) => a.id !== auditId);
    if (store.audits.length === prevLen) {
      res.status(404).json({ error: 'Data audit tidak ditemukan.' });
      return;
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // 8. Team User Accounts Management (Strictly Real Atasan Only — Sandbox Isolated)
  app.get('/api/users', requireAuth, requireAtasan, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isDemoSandbox) {
      res.json({ users: [], isDemoSandbox: true });
      return;
    }
    const safeUsers = store.users.map((u) => ({
      uid: u.uid,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      createdAt: u.createdAt,
    }));
    res.json({ users: safeUsers });
  });

  app.post('/api/users', requireAuth, requireAtasan, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isDemoSandbox) {
      res.status(403).json({
        error: 'Penambahan akun tim dinonaktifkan pada Mode Demo Sandbox.',
      });
      return;
    }
    const body = req.body as {
      username?: unknown;
      password?: unknown;
      displayName?: unknown;
      role?: unknown;
    };

    const username =
      typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 120) : '';
    const role: UserRole = body.role === 'atasan' ? 'atasan' : 'admin';

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username harus 3–32 karakter (huruf kecil, angka, titik, atau garis bawah).',
      });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const now = new Date().toISOString();
    const cred = hashPassword(password);
    const existingIdx = store.users.findIndex((u) => u.username === username);

    if (existingIdx >= 0) {
      const prev = store.users[existingIdx];
      store.users[existingIdx] = {
        ...prev,
        displayName: displayName || prev.displayName,
        role,
        passwordSalt: cred.salt,
        passwordHash: cred.hash,
        updatedAt: now,
      };
    } else {
      store.users.push({
        uid: `usr_${role}_${crypto.randomUUID().slice(0, 8)}`,
        username,
        displayName: displayName || (role === 'atasan' ? 'Atasan' : 'Staf Admin'),
        role,
        passwordSalt: cred.salt,
        passwordHash: cred.hash,
        createdAt: now,
        updatedAt: now,
      });
    }

    saveStore(store);
    const safeUsers = store.users.map((u) => ({
      uid: u.uid,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      createdAt: u.createdAt,
    }));
    res.json({ users: safeUsers });
  });

  app.delete('/api/users/:uid', requireAuth, requireAtasan, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isDemoSandbox) {
      res.status(403).json({
        error: 'Penghapusan akun tim dinonaktifkan pada Mode Demo Sandbox.',
      });
      return;
    }
    const targetUid = req.params.uid;
    if (targetUid === req.authUser?.uid) {
      res.status(400).json({ error: 'Anda tidak dapat menghapus akun yang sedang aktif digunakan.' });
      return;
    }
    store.users = store.users.filter((u) => u.uid !== targetUid);
    saveStore(store);
    res.json({ ok: true });
  });

  // 9. Update Policy Settings (Strictly Atasan Only)
  app.put('/api/settings', requireAuth, requireAtasan, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isDemoSandbox) {
      res.status(403).json({
        error: 'Perubahan kebijakan permanen dinonaktifkan pada Mode Demo Sandbox.',
      });
      return;
    }
    const body = req.body as Partial<StoredSettings>;
    store.settings = {
      generalCap:
        typeof body.generalCap === 'number' && Number.isFinite(body.generalCap) && body.generalCap >= 0
          ? Math.round(body.generalCap)
          : store.settings.generalCap,
      noReceiptCap:
        typeof body.noReceiptCap === 'number' && Number.isFinite(body.noReceiptCap) && body.noReceiptCap >= 0
          ? Math.round(body.noReceiptCap)
          : store.settings.noReceiptCap,
      monthlyBudget:
        typeof body.monthlyBudget === 'number' && Number.isFinite(body.monthlyBudget) && body.monthlyBudget >= 0
          ? Math.round(body.monthlyBudget)
          : store.settings.monthlyBudget,
      monthlyNoReceiptMaxPercent:
        typeof body.monthlyNoReceiptMaxPercent === 'number' &&
        Number.isFinite(body.monthlyNoReceiptMaxPercent) &&
        body.monthlyNoReceiptMaxPercent >= 0 &&
        body.monthlyNoReceiptMaxPercent <= 100
          ? Number(body.monthlyNoReceiptMaxPercent)
          : store.settings.monthlyNoReceiptMaxPercent,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json({ settings: store.settings });
  });

  return app;
}
