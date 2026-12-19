import type { AIProviderConfig, PrimaryProviderPreference } from './types';

function parsePrimaryProvider(value: string | undefined): PrimaryProviderPreference {
  const normalized = (value || 'auto').trim().toLowerCase();
  if (normalized === 'google' || normalized === 'openrouter') {
    return normalized;
  }
  return 'auto';
}

/**
 * Load server-side AI provider configuration from environment variables.
 * Never call this from client components.
 */
export function getAIProviderConfig(
  env: Record<string, string | undefined> = process.env
): AIProviderConfig {
  const timeoutRaw = parseInt(env.AI_REQUEST_TIMEOUT_MS || '35000', 10);

  return {
    primaryProvider: parsePrimaryProvider(env.AI_PRIMARY_PROVIDER),
    googleApiKey: env.GOOGLE_AI_STUDIO_API_KEY?.trim() || null,
    geminiTextModel: env.GEMINI_TEXT_MODEL?.trim() || 'gemini-3.8-flash',
    geminiImageModel: env.GEMINI_IMAGE_MODEL?.trim() || 'gemini-3.1-flash-lite-image',
    openRouterApiKey: env.OPENROUTER_API_KEY?.trim() || null,
    openRouterTextModel: env.OPENROUTER_TEXT_MODEL?.trim() || 'google/gemini-3.8-flash',
    openRouterImageModel: env.OPENROUTER_IMAGE_MODEL?.trim() || 'google/gemini-3.1-flash-image',
    openRouterAppUrl: env.OPENROUTER_APP_URL?.trim() || 'https://vibetales.app',
    openRouterAppName: env.OPENROUTER_APP_NAME?.trim() || 'VibeTales',
    requestTimeoutMs: Number.isFinite(timeoutRaw) && timeoutRaw >= 5000 ? timeoutRaw : 35000,
  };
}
