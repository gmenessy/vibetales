import crypto from 'crypto';

export const SESSION_COOKIE_NAME = 'vibetales_session';

export interface SessionInfo {
  authenticated: boolean;
  gateEnabled: boolean;
  userId: string;
  displayName: string;
}

interface SessionPayload {
  userId: string;
  displayName: string;
  issuedAt: number;
}

export function isAccessGateEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(env.ACCESS_CODE?.trim());
}

function getSigningSecret(
  env: Record<string, string | undefined> = process.env
): string {
  return (
    env.SESSION_SECRET?.trim() ||
    env.ACCESS_CODE?.trim() ||
    'vibetales-local-dev-secret'
  );
}

/**
 * Normalize a user's display name into a stable lowercase budget key.
 */
export function normalizeUserId(displayName: string): string {
  const normalized = displayName
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  return normalized || 'freund';
}

export function verifyAccessCode(
  candidate: string,
  env: Record<string, string | undefined> = process.env
): boolean {
  const expected = env.ACCESS_CODE?.trim();
  if (!expected) return true;

  const a = Buffer.from(candidate.trim(), 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isUserInvited(
  displayName: string,
  env: Record<string, string | undefined> = process.env
): boolean {
  const rawList = env.INVITED_USERS?.trim();
  if (!rawList) return true; // If INVITED_USERS is not set, any name with valid ACCESS_CODE is allowed

  const allowed = rawList
    .split(',')
    .map((entry) => normalizeUserId(entry))
    .filter(Boolean);

  if (allowed.length === 0) return true;
  return allowed.includes(normalizeUserId(displayName));
}

export function createSessionToken(
  displayName: string,
  env: Record<string, string | undefined> = process.env
): string {
  const cleanName = displayName.trim().slice(0, 50) || 'Freund';
  const payload: SessionPayload = {
    userId: normalizeUserId(cleanName),
    displayName: cleanName,
    issuedAt: Date.now(),
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret(env))
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string,
  env: Record<string, string | undefined> = process.env
): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret(env))
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as Partial<SessionPayload>;
    if (!parsed.userId || !parsed.displayName) return null;
    return {
      userId: parsed.userId,
      displayName: parsed.displayName,
      issuedAt: parsed.issuedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function getSessionFromRequest(
  request: Request,
  env: Record<string, string | undefined> = process.env
): SessionInfo {
  const gateEnabled = isAccessGateEnabled(env);
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];

  if (rawToken) {
    const verified = verifySessionToken(rawToken, env);
    if (verified) {
      return {
        authenticated: true,
        gateEnabled,
        userId: verified.userId,
        displayName: verified.displayName,
      };
    }
  }

  if (!gateEnabled) {
    return {
      authenticated: true,
      gateEnabled: false,
      userId: 'local-user',
      displayName: 'Gast',
    };
  }

  return {
    authenticated: false,
    gateEnabled: true,
    userId: '',
    displayName: '',
  };
}
