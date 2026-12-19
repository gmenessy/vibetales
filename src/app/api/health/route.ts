import { NextResponse } from 'next/server';
import { getAIProviderConfig } from '@/lib/ai/config';
import { getMediaStorageConfig } from '@/lib/storage/mediaStorage';
import { isAccessGateEnabled } from '@/lib/auth';
import { getBudgetConfig } from '@/lib/budget';

export async function GET() {
  const aiConfig = getAIProviderConfig();
  const storageConfig = getMediaStorageConfig();
  const budgetConfig = getBudgetConfig();

  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      primary: aiConfig.primaryProvider,
      googleAiStudio: Boolean(aiConfig.googleApiKey),
      openRouter: Boolean(aiConfig.openRouterApiKey),
      fallback: 'svg-studio',
    },
    storage: {
      provider: storageConfig.mode,
    },
    accessGate: isAccessGateEnabled(),
    budgets: {
      userYearlyEur: budgetConfig.userYearlyLimitEur,
      globalYearlyEur: budgetConfig.globalYearlyLimitEur,
    },
  });
}
