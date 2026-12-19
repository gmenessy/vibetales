import { describe, it, expect } from 'vitest';
import {
  createSessionToken,
  isUserInvited,
  normalizeUserId,
  verifyAccessCode,
  verifySessionToken,
} from '@/lib/auth';

describe('auth (friends-circle access gate)', () => {
  const env = {
    ACCESS_CODE: 'super-geheim-2026',
    SESSION_SECRET: 'signing-secret-xyz',
    INVITED_USERS: 'Familie Müller, Alex, Lisa',
  };

  it('verifies valid and invalid access codes', () => {
    expect(verifyAccessCode('super-geheim-2026', env)).toBe(true);
    expect(verifyAccessCode('falsch', env)).toBe(false);
  });

  it('checks optional INVITED_USERS allowlist with normalized German names', () => {
    expect(normalizeUserId('Familie Müller')).toBe('familie-mueller');
    expect(isUserInvited('Familie Müller', env)).toBe(true);
    expect(isUserInvited('alex', env)).toBe(true);
    expect(isUserInvited('Unbekannt', env)).toBe(false);
  });

  it('creates and verifies tamper-proof HMAC session tokens', () => {
    const token = createSessionToken('Familie Müller', env);
    const verified = verifySessionToken(token, env);

    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe('familie-mueller');
    expect(verified?.displayName).toBe('Familie Müller');

    // Tampered token must be rejected
    expect(verifySessionToken(`${token}x`, env)).toBeNull();
  });
});
