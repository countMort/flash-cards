import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Encrypts users' API keys before they go into the database (AES-256-GCM).
 * The key comes from AI_KEYS_SECRET, or JWT_SECRET when that is not set.
 * Changing the secret makes saved keys unreadable; users then re-enter them.
 */
function key(): Buffer {
  const secret =
    process.env.AI_KEYS_SECRET || process.env.JWT_SECRET || 'dev-only-secret-change-me';
  return createHash('sha256').update(`ai-keys:${secret}`).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

/** Returns null if the value can't be decrypted (e.g. the secret changed). */
export function open(sealed: string): string | null {
  try {
    const [iv, tag, data] = sealed.split('.').map((p) => Buffer.from(p, 'base64'));
    const decipher = createDecipheriv('aes-256-gcm', key(), iv!);
    decipher.setAuthTag(tag!);
    return Buffer.concat([decipher.update(data!), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** "sk-…a1b2": enough to recognise a key without revealing it. */
export function mask(plain: string): string {
  return plain.length <= 8 ? '••••' : `${plain.slice(0, 3)}…${plain.slice(-4)}`;
}
