import crypto from 'crypto';
import type { AIProviderName } from './ai/types';
import { getAIProviderConfig } from './ai/config';
import { mutateDatabase, readDatabase, type BudgetEntry } from './storage/dataStore';

export interface BudgetConfig {
  userYearlyLimitEur: number;
  globalYearlyLimitEur: number;
}

export interface BudgetSummary {
  year: number;
  userId: string;
  userSpentEur: number;
  userLimitEur: number;
  userRemainingEur: number;
  globalSpentEur: number;
  globalLimitEur: number;
  globalRemainingEur: number;
}

export interface BudgetCheckResult {
  allowed: boolean;
  reason?: string;
  summary: BudgetSummary;
}

export function getBudgetConfig(
  env: Record<string, string | undefined> = process.env
): BudgetConfig {
  const userLimit = parseFloat(env.USER_YEARLY_BUDGET_EUR || '5');
  const globalLimit = parseFloat(env.GLOBAL_YEARLY_BUDGET_EUR || '25');

  return {
    userYearlyLimitEur: Number.isFinite(userLimit) && userLimit >= 0 ? userLimit : 5,
    globalYearlyLimitEur: Number.isFinite(globalLimit) && globalLimit >= 0 ? globalLimit : 25,
  };
}

function roundEur(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Estimate EUR cost for a single AI image call based on provider & model.
 * Offline SVG Studio is always 0.00 EUR.
 */
export function getImageUnitCostEur(provider: AIProviderName, model: string): number {
  if (provider === 'svg-fallback') return 0;

  const lower = model.toLowerCase();
  if (lower.includes('lite')) return 0.032; // ~$0.0336 (Nano Banana 2 Lite)
  if (lower.includes('pro')) return 0.125; // ~$0.134 (Nano Banana Pro)
  if (provider === 'openrouter') return 0.068; // ~Nano Banana 2 + OpenRouter fee
  return 0.064; // ~$0.067 (Nano Banana 2)
}

export function getStoryboardCostEur(provider: AIProviderName): number {
  if (provider === 'svg-fallback') return 0;
  return 0.002;
}

/**
 * Estimate worst-case pre-flight cost before starting a generation request.
 * Returns 0 when no paid API keys are configured (offline SVG mode).
 */
export function estimatePreflightCostEur(
  action: 'generate-comic' | 'remix-panel' | 'generate-avatar',
  panelCount: number = 4,
  env: Record<string, string | undefined> = process.env
): number {
  const aiConfig = getAIProviderConfig(env);
  if (!aiConfig.googleApiKey && !aiConfig.openRouterApiKey) {
    return 0;
  }

  const primaryProvider: AIProviderName =
    aiConfig.primaryProvider === 'openrouter' && aiConfig.openRouterApiKey
      ? 'openrouter'
      : aiConfig.googleApiKey
      ? 'google'
      : 'openrouter';

  const model =
    primaryProvider === 'google'
      ? aiConfig.geminiImageModel
      : aiConfig.openRouterImageModel;

  const unitImage = getImageUnitCostEur(primaryProvider, model);

  if (action === 'generate-comic') {
    return roundEur(getStoryboardCostEur(primaryProvider) + unitImage * panelCount);
  }
  return roundEur(unitImage);
}

export function computeBudgetSummary(
  entries: BudgetEntry[],
  userId: string,
  year: number = new Date().getFullYear(),
  config: BudgetConfig = getBudgetConfig()
): BudgetSummary {
  const yearEntries = entries.filter((e) => e.year === year);

  const globalSpentEur = roundEur(
    yearEntries.reduce((sum, e) => sum + (e.amountEur || 0), 0)
  );
  const userSpentEur = roundEur(
    yearEntries
      .filter((e) => e.userId === userId)
      .reduce((sum, e) => sum + (e.amountEur || 0), 0)
  );

  return {
    year,
    userId,
    userSpentEur,
    userLimitEur: config.userYearlyLimitEur,
    userRemainingEur: roundEur(Math.max(0, config.userYearlyLimitEur - userSpentEur)),
    globalSpentEur,
    globalLimitEur: config.globalYearlyLimitEur,
    globalRemainingEur: roundEur(Math.max(0, config.globalYearlyLimitEur - globalSpentEur)),
  };
}

export async function getBudgetSummary(
  userId: string,
  year: number = new Date().getFullYear(),
  config: BudgetConfig = getBudgetConfig()
): Promise<BudgetSummary> {
  const db = await readDatabase();
  return computeBudgetSummary(db.budgetEntries, userId, year, config);
}

/**
 * Verify that both the user's 5 EUR yearly budget and the 25 EUR global yearly budget allow this spend.
 */
export async function checkBudgetAllowance(
  userId: string,
  estimatedCostEur: number,
  year: number = new Date().getFullYear(),
  config: BudgetConfig = getBudgetConfig()
): Promise<BudgetCheckResult> {
  const summary = await getBudgetSummary(userId, year, config);

  if (estimatedCostEur <= 0) {
    return { allowed: true, summary };
  }

  if (summary.globalSpentEur + estimatedCostEur > summary.globalLimitEur + 0.0001) {
    return {
      allowed: false,
      reason: `Das gemeinsame Jahresbudget von ${summary.globalLimitEur.toFixed(2).replace('.', ',')} € für ${year} ist leider aufgebraucht.`,
      summary,
    };
  }

  if (summary.userSpentEur + estimatedCostEur > summary.userLimitEur + 0.0001) {
    return {
      allowed: false,
      reason: `Dein persönliches Jahresbudget von ${summary.userLimitEur.toFixed(2).replace('.', ',')} € für ${year} ist leider aufgebraucht.`,
      summary,
    };
  }

  return { allowed: true, summary };
}

/**
 * Record actual AI spend in the persistent budget ledger.
 */
export async function recordBudgetSpend(params: {
  userId: string;
  amountEur: number;
  action: 'generate-comic' | 'remix-panel' | 'generate-avatar';
  provider: string;
  model: string;
  year?: number;
}): Promise<BudgetSummary> {
  const year = params.year ?? new Date().getFullYear();

  if (params.amountEur <= 0) {
    return getBudgetSummary(params.userId, year);
  }

  return mutateDatabase((db) => {
    db.budgetEntries.push({
      id: `spend-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      userId: params.userId,
      year,
      amountEur: roundEur(params.amountEur),
      action: params.action,
      provider: params.provider,
      model: params.model,
      createdAt: new Date().toISOString(),
    });
    return computeBudgetSummary(db.budgetEntries, params.userId, year);
  });
}
