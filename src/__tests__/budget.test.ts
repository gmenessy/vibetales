import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  checkBudgetAllowance,
  computeBudgetSummary,
  getImageUnitCostEur,
  recordBudgetSpend,
} from '@/lib/budget';

describe('budget (5 EUR per user + 25 EUR global yearly)', () => {
  let tmpDir: string;
  let originalDataDir: string | undefined;

  beforeEach(async () => {
    originalDataDir = process.env.DATA_DIR;
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vibetales-budget-'));
    process.env.DATA_DIR = tmpDir;
  });

  afterEach(async () => {
    if (originalDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = originalDataDir;
    }
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('charges 0 EUR for offline svg-fallback', () => {
    expect(getImageUnitCostEur('svg-fallback', 'vibetales-svg-studio-v1')).toBe(0);
  });

  it('enforces the 5 EUR per-user yearly limit while allowing other users', async () => {
    await recordBudgetSpend({
      userId: 'alex',
      amountEur: 4.9,
      action: 'generate-comic',
      provider: 'google',
      model: 'gemini-3.1-flash-lite-image',
      year: 2026,
    });

    const alexBlocked = await checkBudgetAllowance('alex', 0.15, 2026, {
      userYearlyLimitEur: 5,
      globalYearlyLimitEur: 25,
    });
    expect(alexBlocked.allowed).toBe(false);
    expect(alexBlocked.reason).toContain('5,00 €');

    const lisaAllowed = await checkBudgetAllowance('lisa', 0.15, 2026, {
      userYearlyLimitEur: 5,
      globalYearlyLimitEur: 25,
    });
    expect(lisaAllowed.allowed).toBe(true);
    expect(lisaAllowed.summary.userRemainingEur).toBe(5);
    expect(lisaAllowed.summary.globalRemainingEur).toBe(20.1);
  });

  it('enforces the 25 EUR global yearly limit across all invited users', () => {
    const entries = Array.from({ length: 5 }, (_, i) => ({
      id: `e-${i}`,
      userId: `user-${i}`,
      year: 2026,
      amountEur: 5,
      action: 'generate-comic' as const,
      provider: 'google',
      model: 'gemini-3.1-flash-lite-image',
      createdAt: '2026-06-01T10:00:00Z',
    }));

    const summary = computeBudgetSummary(entries, 'new-friend', 2026, {
      userYearlyLimitEur: 5,
      globalYearlyLimitEur: 25,
    });

    expect(summary.globalSpentEur).toBe(25);
    expect(summary.globalRemainingEur).toBe(0);
    expect(summary.userSpentEur).toBe(0);
  });

  it('separates spend cleanly by calendar year', async () => {
    await recordBudgetSpend({
      userId: 'alex',
      amountEur: 5,
      action: 'generate-comic',
      provider: 'google',
      model: 'gemini-3.1-flash-lite-image',
      year: 2026,
    });

    const nextYear = await checkBudgetAllowance('alex', 0.2, 2027, {
      userYearlyLimitEur: 5,
      globalYearlyLimitEur: 25,
    });
    expect(nextYear.allowed).toBe(true);
    expect(nextYear.summary.userSpentEur).toBe(0);
  });
});
