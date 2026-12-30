// Instagram tokens are kept encrypted (AES-256-GCM). The key lives in the server environment, never in the database (IG-5, SEC).
// The ciphertext is bound to its connection id, so a copied row cannot be used for another connection.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
export type KeyRing = { current: number; keys: Record<number, string> };
export const keyRingFromEnv = (env: Record<string, string | undefined>): KeyRing | null => {
  const cur = env.TOKEN_ENCRYPTION_KEY?.trim(); if (!cur || cur.length < 32) return null;
  const version = Number(env.TOKEN_KEY_VERSION || 1), keys: Record<number, string> = { [version]: cur };
  const old = env.TOKEN_ENCRYPTION_KEY_PREVIOUS?.trim(), oldV = Number(env.TOKEN_KEY_PREVIOUS_VERSION || 0);
  if (old && old.length >= 32 && oldV && oldV !== version) keys[oldV] = old;   // lets old rows be opened while they are re-saved
  return { current: version, keys };
};
const derive = (secret: string, version: number) => Buffer.from(hkdfSync('sha256', secret, 'em-social-ai', `instagram-token-v${version}`, 32));
export function sealToken(token: string, connectionId: string, ring: KeyRing) {
  const nonce = randomBytes(12), c = createCipheriv('aes-256-gcm', derive(ring.keys[ring.current], ring.current), nonce); c.setAAD(Buffer.from(connectionId));
  return { ciphertext: Buffer.concat([c.update(token, 'utf8'), c.final(), c.getAuthTag()]), nonce, key_version: ring.current };
}
export function openToken(row: { ciphertext: Buffer; nonce: Buffer; key_version: number }, connectionId: string, ring: KeyRing): string {
  const secret = ring.keys[row.key_version]; if (!secret) throw new Error('No key for this token version.');
  const d = createDecipheriv('aes-256-gcm', derive(secret, row.key_version), row.nonce), n = row.ciphertext.length - 16; d.setAAD(Buffer.from(connectionId)); d.setAuthTag(row.ciphertext.subarray(n));
  return Buffer.concat([d.update(row.ciphertext.subarray(0, n)), d.final()]).toString('utf8');
}
