import crypto from 'node:crypto';

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64');
}

const DEFAULT_FIREBASE_PROJECT_ID = 'calcium-star-96shk';
const CLOCK_SKEW_TOLERANCE_SECONDS = 60;

async function getGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }

  const response = await fetch(CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google public certs: ${response.status}`);
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const certs = (await response.json()) as Record<string, string>;
  cachedCerts = {
    certs,
    expiresAt: now + Math.max(maxAgeSeconds, 60) * 1000,
  };
  return certs;
}

export async function verifyGoogleIdToken(idToken: string): Promise<{
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    sub?: string;
    user_id?: string;
    email?: string;
    name?: string;
    picture?: string;
    exp?: number;
    iat?: number;
    aud?: string;
    iss?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing kid');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === 'number' && payload.exp + CLOCK_SKEW_TOLERANCE_SECONDS <= nowSeconds) {
    throw new Error('Token expired');
  }

  const expectedProjectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    DEFAULT_FIREBASE_PROJECT_ID;

  if (payload.aud !== expectedProjectId) {
    throw new Error(`Invalid audience (expected ${expectedProjectId}, got ${payload.aud || 'none'})`);
  }
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  if (payload.iss !== expectedIssuer) {
    throw new Error(`Invalid issuer (expected ${expectedIssuer}, got ${payload.iss || 'none'})`);
  }

  let certs = await getGoogleCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    // Key rotation may have occurred; force-refresh Google certs once and retry.
    certs = await getGoogleCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error(`Matching public key not found for kid ${header.kid}`);
  }

  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = base64UrlDecode(signatureB64);
  const isValid = crypto.verify('RSA-SHA256', Buffer.from(signingInput, 'utf8'), cert, signature);

  if (!isValid) {
    throw new Error('Invalid token signature');
  }

  const uid = payload.sub || payload.user_id;
  if (!uid) {
    throw new Error('Missing user id in token');
  }

  return {
    uid,
    email: payload.email,
    name: payload.name,
    picture: payload.picture,
  };
}