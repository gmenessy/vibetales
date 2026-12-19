import { NextResponse } from 'next/server';
import type { ComicPanel, HeroAttributes, VibeType, VisualStyle } from '@/types';
import { checkContentSafety, MAX_DIRECTOR_NOTES_LENGTH, sanitizeText } from '@/lib/contentSafety';
import { routeImageGeneration } from '@/lib/ai/providerRouter';
import { checkRateLimit, getClientIdentifier } from '@/lib/rateLimit';

interface RemixPanelRequest {
  originalPanel: ComicPanel;
  variations?: string;
  heroName?: string;
  heroAttributes?: Partial<HeroAttributes>;
  style?: VisualStyle;
  vibe?: VibeType;
  totalPanels?: number;
}

const NEGATIVE_PROMPT =
  'nsfw, nude, explicit, gore, violence, inappropriate, low quality, blurry, distorted, text, watermark';

export async function POST(request: Request) {
  const clientId = getClientIdentifier(request);
  const rate = checkRateLimit(`remix:${clientId}`, 30);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Zu viele Remix-Anfragen in kurzer Zeit. Bitte warte einen Moment!' },
      { status: 429 }
    );
  }

  try {
    const body = (await request.json()) as Partial<RemixPanelRequest>;

    if (!body.originalPanel) {
      return NextResponse.json(
        { error: 'Original-Panel fehlt für den Remix.' },
        { status: 400 }
      );
    }

    const cleanedVariations = body.variations
      ? sanitizeText(body.variations, MAX_DIRECTOR_NOTES_LENGTH)
      : '';

    if (cleanedVariations) {
      const safety = checkContentSafety(cleanedVariations);
      if (!safety.safe) {
        return NextResponse.json(
          { error: safety.reason || 'Remix-Anweisung enthält ungeeignete Begriffe.' },
          { status: 400 }
        );
      }
    }

    const original = body.originalPanel;
    const modifiedPrompt = cleanedVariations
      ? `${original.generationMetadata?.prompt || original.caption}, ${cleanedVariations}`
      : original.generationMetadata?.prompt || original.caption;

    const previousSeed = original.generationMetadata?.seed || 100000;
    const newSeed = previousSeed + Math.floor(Math.random() * 900) + 17;

    const generated = await routeImageGeneration({
      prompt: modifiedPrompt,
      negativePrompt: NEGATIVE_PROMPT,
      scene: original.caption,
      heroName: body.heroName || 'Held',
      heroAttributes: body.heroAttributes,
      style: body.style || 'anime',
      vibe: body.vibe || 'epic',
      sequence: original.sequence || 1,
      totalPanels: body.totalPanels || Math.max(original.sequence || 1, 4),
      seed: newSeed,
      referenceImageDataUrl: original.imageUrl,
      isRemix: true,
      variationNote: cleanedVariations || 'Neue Perspektive',
    });

    const remixedPanel: ComicPanel = {
      ...original,
      id: `panel-${Date.now()}-remix-${newSeed}`,
      imageUrl: generated.imageUrl,
      generationMetadata: {
        prompt: modifiedPrompt,
        seed: newSeed,
        model: `${generated.provider}:${generated.model}`,
      },
    };

    return NextResponse.json({ panel: remixedPanel });
  } catch (error) {
    console.error('Error in /api/remix-panel:', error);
    return NextResponse.json(
      { error: 'Remix fehlgeschlagen. Bitte versuche es erneut.' },
      { status: 500 }
    );
  }
}
