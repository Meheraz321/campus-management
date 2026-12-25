import crypto from 'node:crypto';
import type { Request, Response } from 'express';

declare global {
  var _ephemeralSessionSecret: string | undefined;
}

const COOKIE_NAME = 'academia_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret && envSecret.length >= 16) return envSecret;

  // Fallback derived from project/deployment hints if SESSION_SECRET isn't set
  const fallbackSeed =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.FIREBASE_PROJECT_ID ||
    'campus-management-default-secret-key';

  if (!global._ephemeralSessionSecret) {
    global._ephemeralSessionSecret = crypto
      .createHash('sha256')
      .update(fallbackSeed)
      .digest('hex');
  }
  return global._ephemeralSessionSecret;
}

export function isPasswordHashed(stored?: string | null): boolean {
  return typeof stored === 'string' && stored.startsWith('scrypt:');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored?: string | null): boolean {
  if (!stored || !password) return false;

  if (isPasswordHashed(stored)) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    try {
      const derived = crypto.scryptSync(password, salt, 64);
      const expected = Buffer.from(hexHash, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  // Constant-time legacy plaintext check so existing DB accounts still work & upgrade cleanly
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(stored).digest();
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeUser<T extends Record<string, any>>(user: T): Omit<T, 'password' | '_id'> {
  if (!user || typeof user !== 'object') return user;
  const { password: _password, _id: _mongoId, ...rest } = user as any;
  return rest;
}

export interface SessionPayload {
  uid: string;
  role: string;
  exp: number;
}

export function signSessionToken(uid: string, role: string): string {
  const payload: SessionPayload = {
    uid,
    role,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function getSessionFromRequest(req: Request): SessionPayload | null {
  // 1) Support Authorization: Bearer <token> fallback (for Android WebView / Capacitor)
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    const sessionFromBearer = verifySessionToken(bearerToken);
    if (sessionFromBearer) return sessionFromBearer;
  }

  // 2) Standard cookie-based session
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  return verifySessionToken(token);
}

function buildCookieOptions(req: Request, maxAge: number): string[] {
  const protoHeader = req.headers['x-forwarded-proto'];
  const isHttps =
    req.secure ||
    protoHeader === 'https' ||
    (Array.isArray(protoHeader) && protoHeader.includes('https'));

  const origin = String(req.headers.origin || '').toLowerCase();
  const isCapacitorOrLocal =
    origin.startsWith('capacitor://') ||
    origin.startsWith('https://localhost') ||
    origin.startsWith('http://localhost');

  const parts = [
    `${COOKIE_NAME}=${maxAge === 0 ? '' : '__TOKEN__'}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];

  if (isHttps || isCapacitorOrLocal) {
    parts.push('SameSite=None', 'Secure');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const parts = buildCookieOptions(req, SESSION_MAX_AGE_SECONDS).map((p) =>
    p === `${COOKIE_NAME}=__TOKEN__` ? `${COOKIE_NAME}=${encodeURIComponent(token)}` : p
  );
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = buildCookieOptions(req, 0);
  res.setHeader('Set-Cookie', parts.join('; '));
}

// =============================================================================
// Mobile APK OAuth PKCE Handoff Ticket (3-minute TTL, single-use per instance)
// =============================================================================
const MOBILE_TICKET_TTL_MS = 3 * 60 * 1000;
const usedMobileTicketNonces = new Map<string, number>();

function getMobileTicketSecret(): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update('mobile-google-pkce-v1')
    .digest('hex');
}

function pruneUsedNonces(now: number): void {
  if (usedMobileTicketNonces.size < 200) return;
  for (const [nonce, exp] of usedMobileTicketNonces.entries()) {
    if (exp < now) usedMobileTicketNonces.delete(nonce);
  }
}

export interface MobileAuthTicketPayload {
  uid: string;
  role: string;
  state: string;
  codeChallenge: string;
  nonce: string;
  exp: number;
}

export function signMobileAuthTicket(input: {
  uid: string;
  role: string;
  state: string;
  codeChallenge: string;
}): string {
  const payload: MobileAuthTicketPayload = {
    uid: input.uid,
    role: input.role,
    state: input.state,
    codeChallenge: input.codeChallenge,
    nonce: crypto.randomBytes(16).toString('base64url'),
    exp: Date.now() + MOBILE_TICKET_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getMobileTicketSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyAndConsumeMobileAuthTicket(input: {
  code: string;
  state: string;
  codeVerifier: string;
}): { uid: string; role: string } | null {
  const { code, state, codeVerifier } = input;
  if (!code || !state || !codeVerifier) return null;
  const parts = code.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getMobileTicketSecret())
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as MobileAuthTicketPayload;

    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.role !== 'string' ||
      typeof parsed.state !== 'string' ||
      typeof parsed.codeChallenge !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    const now = Date.now();
    if (parsed.exp < now) return null;

    // Constant-time state match
    const stateA = Buffer.from(state, 'utf8');
    const stateB = Buffer.from(parsed.state, 'utf8');
    if (stateA.length !== stateB.length || !crypto.timingSafeEqual(stateA, stateB)) {
      return null;
    }

    // Constant-time PKCE S256 check: base64url(SHA256(codeVerifier)) === codeChallenge
    const computedChallenge = crypto
      .createHash('sha256')
      .update(codeVerifier, 'utf8')
      .digest('base64url');
    const chalA = Buffer.from(computedChallenge, 'utf8');
    const chalB = Buffer.from(parsed.codeChallenge, 'utf8');
    if (chalA.length !== chalB.length || !crypto.timingSafeEqual(chalA, chalB)) {
      return null;
    }

    // Single-use nonce protection within the active server instance
    pruneUsedNonces(now);
    if (usedMobileTicketNonces.has(parsed.nonce)) {
      return null;
    }
    usedMobileTicketNonces.set(parsed.nonce, parsed.exp);

    return { uid: parsed.uid, role: parsed.role };
  } catch {
    return null;
  }
}