import { NextResponse } from 'next/server';
import type { ComicPanel, HeroAttributes, StoryInput } from '@/types';
import { buildComicPrompts } from '@/lib/promptBuilder';
import { sanitizeText, validateStoryInput } from '@/lib/contentSafety';
import { renderComicPanelSvg } from '@/lib/comicRenderer';

interface GenerateComicRequest {
  storyInput: StoryInput;
  heroAttributes: HeroAttributes;
  heroName: string;
}

async function generateWithOpenAI(prompt: string, apiKey: string): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'dall-e-3',
      prompt,
      n: 1,
      size: '1792x1024',
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { data?: Array<{ url?: string }> };
  const imageUrl = data.data?.[0]?.url;
  if (!imageUrl) {
    throw new Error('OpenAI API returned no image URL');
  }

  return imageUrl;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<GenerateComicRequest>;

    if (!body.storyInput || !body.heroAttributes || !body.heroName) {
      return NextResponse.json(
        { error: 'Unvollständige Anfrage: Story, Helden-Attribute und Name sind erforderlich.' },
        { status: 400 }
      );
    }

    const validation = validateStoryInput(body.storyInput);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const sanitizedStoryInput: StoryInput = {
      ...body.storyInput,
      storyText: sanitizeText(body.storyInput.storyText),
      directorNotes: body.storyInput.directorNotes
        ? sanitizeText(body.storyInput.directorNotes, 500)
        : undefined,
    };

    const safeHeroName = sanitizeText(body.heroName, 60) || 'Held';
    const prompts = buildComicPrompts(sanitizedStoryInput, body.heroAttributes, safeHeroName);

    const openAiKey = process.env.OPENAI_API_KEY;
    const panels: ComicPanel[] = [];

    for (let i = 0; i < prompts.length; i++) {
      const item = prompts[i];
      const seed = Math.floor(Math.random() * 900000) + 100000;
      const sequence = i + 1;

      let imageUrl: string;
      let model = 'vibetales-svg-studio-v1';

      if (openAiKey) {
        imageUrl = await generateWithOpenAI(item.prompt, openAiKey);
        model = 'dall-e-3';
      } else {
        imageUrl = renderComicPanelSvg({
          scene: item.scene,
          heroName: safeHeroName,
          heroAttributes: body.heroAttributes,
          style: sanitizedStoryInput.style,
          vibe: sanitizedStoryInput.vibe,
          sequence,
          totalPanels: prompts.length,
          seed,
        });
      }

      panels.push({
        id: `panel-${Date.now()}-${sequence}-${seed}`,
        imageUrl,
        caption: item.scene,
        sequence,
        generationMetadata: {
          prompt: item.prompt,
          seed,
          model,
        },
      });
    }

    return NextResponse.json({ panels });
  } catch (error) {
    console.error('Error in /api/generate-comic:', error);
    return NextResponse.json(
      { error: 'Bei der Comic-Erstellung ist ein Serverfehler aufgetreten.' },
      { status: 500 }
    );
  }
}
