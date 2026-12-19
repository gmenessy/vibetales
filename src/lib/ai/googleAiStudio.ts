import { buildHeroDescription } from '@/lib/promptBuilder';
import { getStylePromptKeywords, getVibePromptModifiers } from '@/lib/styles';
import type {
  AIProviderConfig,
  ImageGenerationRequest,
  ImageGenerationResult,
  StoryboardRequest,
  StoryboardResult,
  StoryboardScene,
} from './types';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const CHILD_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_LOW_AND_ABOVE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_LOW_AND_ABOVE' },
];

function parseDataUrl(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  maxRetries: number = 1
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }

      return response;
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Google AI Studio request failed');
}

export function buildStoryboardSystemPrompt(request: StoryboardRequest): string {
  const targetPanels = request.targetPanels || 4;
  const heroDesc = buildHeroDescription(request.heroAttributes);
  const styleKeywords = getStylePromptKeywords(request.storyInput.style).join(', ');
  const vibeModifiers = getVibePromptModifiers(request.storyInput.vibe).join(', ');

  return [
    'Du bist ein kreativer Comic-Storyboard-Autor für Kinder und Jugendliche (8-13 Jahre).',
    `Verwandle die folgende Alltagsgeschichte in genau ${targetPanels} spannende, altersgerechte Comic-Panels.`,
    'Prüfe zuerst, ob die Geschichte sicher und jugendfrei (8-13 Jahre) ist.',
    'Antworte ausschließlich als valides JSON-Objekt mit genau dieser Struktur:',
    '{"safe": boolean, "refusalReason": string | null, "title": string, "scenes": [{"panelNumber": number, "visualPrompt": string, "caption": string}]}',
    'Regeln:',
    '- "title": kurzer, cooler deutscher Comic-Titel (max. 6 Wörter).',
    '- "caption": lebendige deutsche Comic-Bildunterschrift (1-2 kurze Sätze).',
    `- "visualPrompt": detaillierter englischer Bild-Prompt im Stil (${styleKeywords}) mit Vibe (${vibeModifiers}), konsistentem Helden (${request.heroName}: ${heroDesc}), ohne Text/Sprechblasen im Bild.`,
    request.storyInput.directorNotes
      ? `- Berücksichtige diese Regieanweisung: ${request.storyInput.directorNotes}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function parseStoryboardJson(rawText: string, fallbackTitle: string): {
  safe: boolean;
  refusalReason?: string;
  title: string;
  scenes: StoryboardScene[];
} {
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
      title: fallbackTitle,
      scenes: [],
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
    throw new Error('Storyboard response contained no valid scenes');
  }

  return {
    safe: true,
    title: (parsed.title || fallbackTitle).trim(),
    scenes,
  };
}

/**
 * Generate a comic storyboard via Google AI Studio (Gemini API).
 */
export async function generateStoryboardWithGoogle(
  request: StoryboardRequest,
  config: AIProviderConfig
): Promise<StoryboardResult> {
  if (!config.googleApiKey) {
    throw new Error('GOOGLE_AI_STUDIO_API_KEY is not configured');
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(config.geminiTextModel)}:generateContent`;

  const response = await fetchWithRetry(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.googleApiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildStoryboardSystemPrompt(request) }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Geschichte von ${request.heroName}:\n${request.storyInput.storyText}` }],
          },
        ],
        safetySettings: CHILD_SAFETY_SETTINGS,
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7,
        },
      }),
    },
    config.requestTimeoutMs
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google AI Studio text error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    promptFeedback?: { blockReason?: string };
  };

  if (data.promptFeedback?.blockReason) {
    return {
      safe: false,
      refusalReason:
        'Deine Geschichte wurde vom Jugendschutz-Filter blockiert. Bitte formuliere sie etwas anders.',
      title: `${request.heroName}s Abenteuer`,
      scenes: [],
      provider: 'google',
      model: config.geminiTextModel,
    };
  }

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Google AI Studio returned empty storyboard response');
  }

  const parsed = parseStoryboardJson(rawText, `${request.heroName}s Abenteuer`);

  return {
    ...parsed,
    provider: 'google',
    model: config.geminiTextModel,
  };
}

/**
 * Generate or edit a comic panel image via Google AI Studio (Nano Banana / Gemini Image API).
 */
export async function generateImageWithGoogle(
  request: ImageGenerationRequest,
  config: AIProviderConfig
): Promise<ImageGenerationResult> {
  if (!config.googleApiKey) {
    throw new Error('GOOGLE_AI_STUDIO_API_KEY is not configured');
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(config.geminiImageModel)}:generateContent`;

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  const refImage = parseDataUrl(request.referenceImageDataUrl);
  if (refImage) {
    parts.push({
      inlineData: {
        mimeType: refImage.mimeType,
        data: refImage.data,
      },
    });
  }

  const instructionPrefix = refImage
    ? request.isRemix
      ? 'Edit and reimagine this comic panel while keeping the hero recognizable. '
      : 'Keep the hero from the reference portrait visually consistent in this comic panel. '
    : '';

  const fullPrompt = `${instructionPrefix}${request.prompt}. Avoid: ${request.negativePrompt}. Aspect ratio 16:9, kid-friendly comic book art, no speech bubbles or text overlays.`;
  parts.push({ text: fullPrompt });

  const response = await fetchWithRetry(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.googleApiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        safetySettings: CHILD_SAFETY_SETTINGS,
        generationConfig: {
          responseModalities: ['IMAGE'],
        },
      }),
    },
    config.requestTimeoutMs
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google AI Studio image error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };

  const imagePart = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    throw new Error('Google AI Studio returned no image data');
  }

  const mimeType = imagePart.inlineData.mimeType || 'image/png';
  return {
    imageUrl: `data:${mimeType};base64,${imagePart.inlineData.data}`,
    provider: 'google',
    model: config.geminiImageModel,
  };
}

/**
 * Transcribe spoken German audio via Google AI Studio (Gemini Flash native audio input).
 */
export async function transcribeAudioWithGoogle(
  audioBase64: string,
  mimeType: string,
  config: AIProviderConfig
): Promise<string> {
  if (!config.googleApiKey) {
    throw new Error('GOOGLE_AI_STUDIO_API_KEY is not configured');
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(config.geminiTextModel)}:generateContent`;

  const response = await fetchWithRetry(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.googleApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || 'audio/webm',
                  data: audioBase64,
                },
              },
              {
                text: 'Transkribiere diese deutsche Sprachaufnahme wortgetreu als normalen Text ohne Zeitstempel oder Kommentare.',
              },
            ],
          },
        ],
        safetySettings: CHILD_SAFETY_SETTINGS,
        generationConfig: {
          temperature: 0.1,
        },
      }),
    },
    config.requestTimeoutMs
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google AI Studio audio error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    throw new Error('Keine Sprache in der Aufnahme erkannt.');
  }

  return text;
}
