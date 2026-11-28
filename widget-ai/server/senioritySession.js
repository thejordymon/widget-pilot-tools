import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const keyFor = secret => {
  if (typeof secret !== 'string' || secret.length < 16) throw new Error('Session secret is not configured');
  return crypto.createHash('sha256').update('wpt-seniority-session-v1:').update(secret).digest();
};

// Authenticated encryption keeps both the employee ID and expiry out of the
// opaque cookie. A shared server secret supports independently scaled instances.
export function issueSenioritySession(employeeId, expires, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify({ employeeId, expires }), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function readSenioritySession(token, secret, now = Date.now()) {
  try {
    if (typeof token !== 'string' || token.length > 500) return null;
    const bytes = Buffer.from(token, 'base64url');
    if (bytes.length < 29) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(secret), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const text = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
    const value = JSON.parse(text);
    if (!/^\d{6}$/.test(value.employeeId) || !Number.isSafeInteger(value.expires) ||
        value.expires <= now || value.expires > now + 30 * 60 * 1000) return null;
    return value;
  } catch { return null; }
}
