import { NextResponse } from 'next/server';
import { getAIProviderConfig } from '@/lib/ai/config';

export async function GET() {
  const config = getAIProviderConfig();

  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      primary: config.primaryProvider,
      googleAiStudio: Boolean(config.googleApiKey),
      openRouter: Boolean(config.openRouterApiKey),
      fallback: 'svg-studio',
    },
  });
}
