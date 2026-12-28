import { createHash, createPrivateKey, createPublicKey, sign, type KeyObject } from 'crypto';
import { gzipSync } from 'zlib';

// Badges follow Open Badges 3.0 (a W3C verifiable credential) and are signed as a JWT with RS256, the algorithm every checker must support.
const b64 = (value: string | Buffer) => Buffer.from(value).toString('base64url');
/** Badges per status list. The standard asks for at least this many places, so a look-up does not point at one person. */
export const LIST_SIZE = 131072;

/** The signing key, or null when badges are not switched on. BADGE_SIGNING_KEY is an RSA private key (PEM, or the PEM in base64). */
export function signingKey(value = process.env.BADGE_SIGNING_KEY): KeyObject | null {
  if (!value?.trim()) return null;
  const pem = value.includes('BEGIN') ? value.replace(/\\n/g, '\n') : Buffer.from(value, 'base64').toString('utf8');
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength || 0) < 2048) throw new Error('BADGE_SIGNING_KEY must be an RSA key of at least 2048 bits.');
  return key;
}
export const keyUrl = (base: string) => `${base}/api/badges/key`;
export const publicKey = (key: KeyObject, base: string) => { const { kty, n, e } = createPublicKey(key).export({ format: 'jwk' }); return { kty, n, e, alg: 'RS256', use: 'sig', kid: keyUrl(base) }; };
export function signJwt(payload: object, key: KeyObject, base: string): string {
  const body = `${b64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: keyUrl(base) }))}.${b64(JSON.stringify(payload))}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}
const seconds = (iso: string) => Math.floor(Date.parse(iso) / 1000);
/** Dates in the badge have no milliseconds, so they are equal to the numbers in the signature. */
const clean = (iso: string) => `${new Date(seconds(iso) * 1000).toISOString().slice(0, 19)}Z`;

export type BadgeFacts = {
  id: string; index: number; salt: string; email: string; name: string | null; skill: { id: string; name: string }; level: number;
  source: string; issuer: string | null; observed_at: string; expires_at: string | null;
};
const HOW: Record<string, string> = { assessment: 'a test', work_sample: 'a reviewed work sample', partner: 'a check by a partner organization', interview: 'an interview with at least two assessors', manager: 'a check by a manager' };
export function badgeCredential(facts: BadgeFacts, base: string) {
  const subject = `urn:uuid:${facts.id}`; const list = `${base}/api/badges/status?list=${Math.floor(facts.index / LIST_SIZE)}`; const place = String(facts.index % LIST_SIZE);
  const by = facts.issuer ? ` by ${facts.issuer}` : '';
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
    id: `urn:uuid:${facts.id}`, type: ['VerifiableCredential', 'OpenBadgeCredential'], name: `${facts.skill.name}, level ${facts.level} of 5`,
    issuer: { id: base, type: ['Profile'], name: 'Trustedin', url: base },
    validFrom: clean(facts.observed_at), ...(facts.expires_at ? { validUntil: clean(facts.expires_at) } : {}),
    credentialSubject: {
      id: subject, type: ['AchievementSubject'],
      // The address itself is not in the badge. A checker who knows it can confirm the badge belongs to the person.
      identifier: [
        { type: 'IdentityObject', hashed: true, identityHash: `sha256$${createHash('sha256').update(facts.email.trim().toLowerCase() + facts.salt).digest('hex')}`, identityType: 'emailAddress', salt: facts.salt },
        ...(facts.name ? [{ type: 'IdentityObject', hashed: false, identityHash: facts.name, identityType: 'name' }] : []),
      ],
      achievement: {
        id: `urn:uuid:${facts.skill.id}`, type: ['Achievement'], name: facts.skill.name, description: `${facts.skill.name} at level ${facts.level} of 5, shown by ${HOW[facts.source] || 'a check'}${by}.`,
        criteria: { narrative: `Level ${facts.level} of 5 confirmed through ${HOW[facts.source] || 'a check'}${by}.` },
      },
    },
    credentialStatus: { id: `${list}#${place}`, type: 'BitstringStatusListEntry', statusPurpose: 'revocation', statusListIndex: place, statusListCredential: list },
  };
}
export function badgeJwt(facts: BadgeFacts, key: KeyObject, base: string): string {
  const credential = badgeCredential(facts, base);
  return signJwt({ ...credential, iss: credential.issuer.id, jti: credential.id, sub: credential.credentialSubject.id, nbf: seconds(credential.validFrom), ...(credential.validUntil ? { exp: seconds(credential.validUntil) } : {}) }, key, base);
}
/** The W3C status list: one bit per badge, 1 when it was withdrawn. The first badge is the leftmost bit. */
export function statusBits(withdrawn: number[], list = 0): string {
  const bits = Buffer.alloc(LIST_SIZE / 8);
  for (const index of withdrawn) if (Math.floor(index / LIST_SIZE) === list) { const place = index % LIST_SIZE; bits[place >> 3] |= 128 >> (place & 7); }
  return `u${gzipSync(bits).toString('base64url')}`;
}
export function statusJwt(withdrawn: number[], list: number, key: KeyObject, base: string, now = new Date()): string {
  const id = `${base}/api/badges/status?list=${list}`; const validFrom = clean(now.toISOString());
  return signJwt({
    '@context': ['https://www.w3.org/ns/credentials/v2'], id, type: ['VerifiableCredential', 'BitstringStatusListCredential'], issuer: base, validFrom,
    credentialSubject: { id: `${id}#list`, type: 'BitstringStatusList', statusPurpose: 'revocation', encodedList: statusBits(withdrawn, list) },
    iss: base, jti: id, sub: `${id}#list`, nbf: seconds(validFrom),
  }, key, base);
}
