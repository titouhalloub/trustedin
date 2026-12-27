import crypto from 'crypto';

// Server-only: encrypts the OAuth tokens kept in the database.
// ENCRYPTION_KEY is 32 random bytes in base64 (openssl rand -base64 32).
const PREFIX = 'enc:v1:';

function key(): Buffer | null {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) return null;
  const bytes = Buffer.from(raw, 'base64');
  if (bytes.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes in base64.');
  return bytes;
}

export function encryptToken(token: string): string {
  const k = key();
  if (!k) {
    console.warn('ENCRYPTION_KEY is not set: storing an OAuth token without encryption.');
    return token;
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64')).join(':');
}

/** Also accepts tokens stored before encryption was added. Returns null when the value cannot be read. */
export function decryptToken(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(PREFIX)) return stored;
  try {
    const k = key();
    if (!k) return null;
    const [iv, tag, body] = stored.slice(PREFIX.length).split(':').map((part) => Buffer.from(part, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', k, iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
