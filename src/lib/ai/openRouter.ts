import { buildStoryboardSystemPrompt } from './googleAiStudio';
import type {
  AIProviderConfig,
  ImageGenerationRequest,
  ImageGenerationResult,
  StoryboardRequest,
  StoryboardResult,
  StoryboardScene,
} from './types';

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

function buildHeaders(config: AIProviderConfig): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${config.openRouterApiKey}`,
    'HTTP-Referer': config.openRouterAppUrl,
    'X-Title': config.openRouterAppName,
  };
}

/**
 * Generate a comic storyboard via OpenRouter Chat Completions API.
 */
export async function generateStoryboardWithOpenRouter(
  request: StoryboardRequest,
  config: AIProviderConfig
): Promise<StoryboardResult> {
  if (!config.openRouterApiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  const response = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(config),
    signal: AbortSignal.timeout(config.requestTimeoutMs),
    body: JSON.stringify({
      model: config.openRouterTextModel,
      response_format: { type: 'json_object' },
      temperature: 0.7,
      messages: [
        { role: 'system', content: buildStoryboardSystemPrompt(request) },
        {
          role: 'user',
          content: `Geschichte von ${request.heroName}:\n${request.storyInput.storyText}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter text error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new Error('OpenRouter returned empty storyboard response');
  }

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  const parsed = JSON.parse(cleaned) as {
    safe?: boolean;
    refusalReason?: string | null;
    title?: string;
    scenes?: Array<{ panelNumber?: number; visualPrompt?: string; caption?: string }>;
  };

  if (parsed.safe === false) {
    return {
      safe: false,
      refusalReason:
        parsed.refusalReason ||
        'Diese Geschichte enthält Inhalte, die nicht für VibeTales geeignet sind.',
      title: `${request.heroName}s Abenteuer`,
      scenes: [],
      provider: 'openrouter',
      model: config.openRouterTextModel,
    };
  }

  const scenes: StoryboardScene[] = (parsed.scenes || [])
    .filter((s) => typeof s.visualPrompt === 'string' && s.visualPrompt.trim().length > 0)
    .map((s, idx) => ({
      panelNumber: s.panelNumber || idx + 1,
      visualPrompt: s.visualPrompt!.trim(),
      caption: (s.caption || '').trim(),
    }));

  if (scenes.length === 0) {
    throw new Error('OpenRouter storyboard contained no valid scenes');
  }

  return {
    safe: true,
    title: (parsed.title || `${request.heroName}s Abenteuer`).trim(),
    scenes,
    provider: 'openrouter',
    model: config.openRouterTextModel,
  };
}

/**
 * Generate or remix a comic panel image via OpenRouter Unified Image API (/api/v1/images).
 */
export async function generateImageWithOpenRouter(
  request: ImageGenerationRequest,
  config: AIProviderConfig
): Promise<ImageGenerationResult> {
  if (!config.openRouterApiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  const body: Record<string, unknown> = {
    model: config.openRouterImageModel,
    prompt: `${request.prompt}. Avoid: ${request.negativePrompt}. Kid-friendly comic book panel, no text overlays.`,
    aspect_ratio: '16:9',
    n: 1,
  };

  // Pass reference portrait or original panel when available (supported by OpenRouter Image API)
  if (
    request.referenceImageDataUrl &&
    (request.referenceImageDataUrl.startsWith('data:image/png') ||
      request.referenceImageDataUrl.startsWith('data:image/jpeg') ||
      request.referenceImageDataUrl.startsWith('data:image/webp') ||
      request.referenceImageDataUrl.startsWith('https://'))
  ) {
    body.input_references = [request.referenceImageDataUrl];
  }

  const response = await fetch(`${OPENROUTER_BASE}/images`, {
    method: 'POST',
    headers: buildHeaders(config),
    signal: AbortSignal.timeout(config.requestTimeoutMs),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter image error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    data?: Array<{ url?: string; b64_json?: string; mime_type?: string }>;
  };

  const first = data.data?.[0];
  if (first?.b64_json) {
    const mime = first.mime_type || 'image/png';
    return {
      imageUrl: `data:${mime};base64,${first.b64_json}`,
      provider: 'openrouter',
      model: config.openRouterImageModel,
    };
  }

  if (first?.url) {
    return {
      imageUrl: first.url,
      provider: 'openrouter',
      model: config.openRouterImageModel,
    };
  }

  throw new Error('OpenRouter image API returned no image URL or base64 payload');
}
