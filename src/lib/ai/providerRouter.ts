import { buildComicPrompts } from '@/lib/promptBuilder';
import { renderComicPanelSvg } from '@/lib/comicRenderer';
import { getAIProviderConfig } from './config';
import {
  generateImageWithGoogle,
  generateStoryboardWithGoogle,
} from './googleAiStudio';
import {
  generateImageWithOpenRouter,
  generateStoryboardWithOpenRouter,
} from './openRouter';
import type {
  AIProviderConfig,
  ImageGenerationRequest,
  ImageGenerationResult,
  StoryboardRequest,
  StoryboardResult,
} from './types';

function getProviderOrder(config: AIProviderConfig): Array<'google' | 'openrouter'> {
  const available: Array<'google' | 'openrouter'> = [];

  if (config.primaryProvider === 'openrouter') {
    if (config.openRouterApiKey) available.push('openrouter');
    if (config.googleApiKey) available.push('google');
  } else {
    // 'auto' or 'google' -> Google AI Studio first, OpenRouter as fallback
    if (config.googleApiKey) available.push('google');
    if (config.openRouterApiKey) available.push('openrouter');
  }

  return available;
}

/**
 * Generate a structured storyboard (title + panels + German captions) with automatic failover:
 * Google AI Studio -> OpenRouter -> Local deterministic promptBuilder fallback.
 */
export async function routeStoryboardGeneration(
  request: StoryboardRequest,
  config: AIProviderConfig = getAIProviderConfig()
): Promise<StoryboardResult> {
  const order = getProviderOrder(config);

  for (const provider of order) {
    try {
      if (provider === 'google') {
        return await generateStoryboardWithGoogle(request, config);
      }
      if (provider === 'openrouter') {
        return await generateStoryboardWithOpenRouter(request, config);
      }
    } catch (error) {
      console.warn(`[AI Router] Storyboard provider "${provider}" failed, trying fallback:`, error);
    }
  }

  // Local deterministic fallback (zero external API keys required)
  const fallbackPrompts = buildComicPrompts(
    request.storyInput,
    request.heroAttributes,
    request.heroName
  );

  return {
    safe: true,
    title: `${request.heroName}s Abenteuer`,
    scenes: fallbackPrompts.map((p) => ({
      panelNumber: p.panelNumber,
      visualPrompt: p.prompt,
      caption: p.scene,
    })),
    provider: 'svg-fallback',
    model: 'local-prompt-builder-v1',
  };
}

/**
 * Generate or remix a comic panel image with automatic failover:
 * Google AI Studio (Nano Banana) -> OpenRouter Unified Image API -> Offline SVG Studio.
 */
export async function routeImageGeneration(
  request: ImageGenerationRequest,
  config: AIProviderConfig = getAIProviderConfig()
): Promise<ImageGenerationResult> {
  const order = getProviderOrder(config);

  for (const provider of order) {
    try {
      if (provider === 'google') {
        return await generateImageWithGoogle(request, config);
      }
      if (provider === 'openrouter') {
        return await generateImageWithOpenRouter(request, config);
      }
    } catch (error) {
      console.warn(`[AI Router] Image provider "${provider}" failed, trying fallback:`, error);
    }
  }

  // Offline stylized SVG fallback
  return {
    imageUrl: renderComicPanelSvg({
      scene: request.scene,
      heroName: request.heroName,
      heroAttributes: request.heroAttributes,
      style: request.style,
      vibe: request.vibe,
      sequence: request.sequence,
      totalPanels: request.totalPanels,
      seed: request.seed,
      isRemix: request.isRemix,
      variationNote: request.variationNote,
    }),
    provider: 'svg-fallback',
    model: 'vibetales-svg-studio-v1',
  };
}
