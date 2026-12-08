import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_ROOT = path.resolve(__dirname, '../../data/uploads');
const MAX_BYTES = 5 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const SIGNING_KEY =
  process.env.IMAGE_SIGNING_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

function ensureUploadDir(): void {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, { recursive: true, mode: 0o750 });
  }
}

export function resolveSafeUploadPath(storageKey: string): string {
  const safeBase = path.basename(storageKey);
  if (!safeBase || safeBase !== storageKey || !/^[a-zA-Z0-9._-]+$/.test(safeBase)) {
    throw new Error('Invalid image storage key.');
  }
  const resolved = path.resolve(UPLOAD_ROOT, safeBase);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Path traversal check failed.');
  }
  return resolved;
}

export function saveBase64Image(input: {
  base64Data: string;
  mimeType: string;
}): { storageKey: string; mimeType: string; sizeBytes: number } {
  const normalizedMime = input.mimeType.trim().toLowerCase();
  const ext = MIME_TO_EXT[normalizedMime];
  if (!ext) {
    throw new Error(
      'Unsupported image format. Please upload JPG, PNG, WebP, or GIF.'
    );
  }

  const stripped = input.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
  const buffer = Buffer.from(stripped, 'base64');

  if (buffer.length === 0) {
    throw new Error('Uploaded image payload is empty.');
  }
  if (buffer.length > MAX_BYTES) {
    throw new Error('Image exceeds the 5 MB upload limit.');
  }

  ensureUploadDir();
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const targetPath = resolveSafeUploadPath(storageKey);
  fs.writeFileSync(targetPath, buffer, { mode: 0o640 });

  return {
    storageKey,
    mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
    sizeBytes: buffer.length,
  };
}

export function createSignedImageUrl(storageKey: string): string {
  if (storageKey.startsWith('/src/assets/')) {
    return storageKey;
  }
  const exp = Date.now() + 1000 * 60 * 60 * 6;
  const payload = `${storageKey}:${exp}`;
  const sig = crypto
    .createHmac('sha256', SIGNING_KEY)
    .update(payload)
    .digest('hex');
  return `/api/images/view/${encodeURIComponent(storageKey)}?exp=${exp}&sig=${sig}`;
}

export function verifySignedImageToken(
  storageKey: string,
  expRaw: string | undefined,
  sigRaw: string | undefined
): boolean {
  if (!expRaw || !sigRaw) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expected = crypto
    .createHmac('sha256', SIGNING_KEY)
    .update(`${storageKey}:${exp}`)
    .digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sigRaw, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function readStoredImage(storageKey: string): {
  buffer: Buffer;
  mimeType: string;
} {
  const safePath = resolveSafeUploadPath(storageKey);
  if (!fs.existsSync(safePath)) {
    throw new Error('Stored image not found.');
  }
  const ext = path.extname(safePath).toLowerCase();
  return {
    buffer: fs.readFileSync(safePath),
    mimeType: EXT_TO_MIME[ext] ?? 'application/octet-stream',
  };
}
