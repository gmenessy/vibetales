import { NextResponse } from 'next/server';
import type { ComicPanel, HeroAttributes, VibeType, VisualStyle } from '@/types';
import { checkContentSafety, MAX_DIRECTOR_NOTES_LENGTH, sanitizeText } from '@/lib/contentSafety';
import { renderComicPanelSvg } from '@/lib/comicRenderer';

interface RemixPanelRequest {
  originalPanel: ComicPanel;
  variations?: string;
  heroName?: string;
  heroAttributes?: Partial<HeroAttributes>;
  style?: VisualStyle;
  vibe?: VibeType;
  totalPanels?: number;
}

export async function POST(request: Request) {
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

    const openAiKey = process.env.OPENAI_API_KEY;
    let imageUrl: string;
    let model = original.generationMetadata?.model || 'vibetales-svg-studio-v1';

    if (openAiKey) {
      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: modifiedPrompt,
          n: 1,
          size: '1792x1024',
        }),
      });

      if (!response.ok) {
        throw new Error(`OpenAI Remix API error (${response.status})`);
      }

      const data = (await response.json()) as { data?: Array<{ url?: string }> };
      imageUrl = data.data?.[0]?.url || original.imageUrl;
      model = 'dall-e-3';
    } else {
      imageUrl = renderComicPanelSvg({
        scene: original.caption,
        heroName: body.heroName || 'Held',
        heroAttributes: body.heroAttributes,
        style: body.style || 'anime',
        vibe: body.vibe || 'epic',
        sequence: original.sequence,
        totalPanels: body.totalPanels || Math.max(original.sequence, 4),
        seed: newSeed,
        isRemix: true,
        variationNote: cleanedVariations || 'Neue Perspektive',
      });
    }

    const remixedPanel: ComicPanel = {
      ...original,
      id: `panel-${Date.now()}-remix-${newSeed}`,
      imageUrl,
      generationMetadata: {
        prompt: modifiedPrompt,
        seed: newSeed,
        model,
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
