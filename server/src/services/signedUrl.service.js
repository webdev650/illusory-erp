import crypto from 'crypto';

const getSigningSecret = () =>
  process.env.SIGNED_URL_SECRET ||
  process.env.JWT_ACCESS_SECRET ||
  process.env.JWT_SECRET ||
  'illusory-erp-doc-signing-fallback-secret';

/**
 * Generates an HMAC-SHA256 signed download token valid for a short TTL (default 5 minutes).
 */
export const createDocumentDownloadToken = ({ documentId, version, userId, ttlSeconds = 300 }) => {
  const ttl = Number.isFinite(Number(ttlSeconds)) ? Number(ttlSeconds) : 300;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = {
    docId: String(documentId),
    ver: Number(version || 1),
    uid: String(userId),
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000),
  };
};

/**
 * Verifies an HMAC-SHA256 signed document download token and enforces expiry.
 */
export const verifyDocumentDownloadToken = (token) => {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, reason: 'Invalid download token format' };
  }
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) {
    return { valid: false, reason: 'Malformed download token' };
  }

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'Invalid download signature' };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, reason: 'Corrupt download payload' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || nowSec > Number(payload.exp)) {
    return { valid: false, expired: true, reason: 'Signed download link has expired' };
  }

  return { valid: true, payload };
};

export default {
  createDocumentDownloadToken,
  verifyDocumentDownloadToken,
};
