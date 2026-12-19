import { NextResponse } from 'next/server';
import type { ComicPanel, GenerationStatus, HeroAttributes, StoryInput } from '@/types';
import { sanitizeText, validateStoryInput } from '@/lib/contentSafety';
import {
  routeImageGeneration,
  routeStoryboardGeneration,
} from '@/lib/ai/providerRouter';
import { checkRateLimit, getClientIdentifier } from '@/lib/rateLimit';
import { getSessionFromRequest } from '@/lib/auth';
import {
  checkBudgetAllowance,
  estimatePreflightCostEur,
  getImageUnitCostEur,
  getStoryboardCostEur,
  recordBudgetSpend,
} from '@/lib/budget';
import { saveImageAsset } from '@/lib/storage/mediaStorage';

interface GenerateComicRequest {
  storyInput: StoryInput;
  heroAttributes: HeroAttributes;
  heroName: string;
  heroAvatarUrl?: string;
}

const NEGATIVE_PROMPT =
  'nsfw, nude, explicit, gore, violence, inappropriate, low quality, blurry, distorted, ugly, bad anatomy, text, watermark';

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json(
      { error: 'Bitte melde dich zuerst mit dem Einladungscode an.' },
      { status: 401 }
    );
  }

  const maxPerHour = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '20', 10);
  const clientId = session.userId || getClientIdentifier(request);
  const rate = checkRateLimit(`generate:${clientId}`, Number.isFinite(maxPerHour) ? maxPerHour : 20);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Zu viele Comic-Anfragen in kurzer Zeit. Bitte warte einen Moment!' },
      { status: 429 }
    );
  }

  // Pre-flight yearly budget check (5 EUR per user + 25 EUR global)
  const estimatedCost = estimatePreflightCostEur('generate-comic', 4);
  const budgetCheck = await checkBudgetAllowance(session.userId, estimatedCost);
  if (!budgetCheck.allowed) {
    return NextResponse.json(
      { error: budgetCheck.reason, budget: budgetCheck.summary },
      { status: 402 }
    );
  }

  let body: Partial<GenerateComicRequest>;
  try {
    body = (await request.json()) as Partial<GenerateComicRequest>;
  } catch {
    return NextResponse.json({ error: 'Ungültiges JSON-Format.' }, { status: 400 });
  }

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
  const wantsStream = (request.headers.get('accept') || '').includes('text/event-stream');

  const runPipeline = async (
    emitStatus?: (status: GenerationStatus) => void
  ): Promise<{ title: string; panels: ComicPanel[] }> => {
    emitStatus?.({
      phase: 'initializing',
      message: 'Verbinde mit KI-Studio...',
      progress: 8,
    });

    emitStatus?.({
      phase: 'processing-text',
      message: 'Erstelle Storyboard & prüfe Jugendschutz...',
      progress: 20,
    });

    const storyboard = await routeStoryboardGeneration({
      storyInput: sanitizedStoryInput,
      heroAttributes: body.heroAttributes!,
      heroName: safeHeroName,
    });

    if (!storyboard.safe) {
      throw new Error(
        storyboard.refusalReason ||
          'Deine Geschichte enthält ungeeignete Inhalte. Bitte passe sie kurz an.'
      );
    }

    let totalActualCostEur = getStoryboardCostEur(storyboard.provider);
    let lastProvider = storyboard.provider;
    let lastModel = storyboard.model;

    const total = storyboard.scenes.length;
    const panels: ComicPanel[] = [];

    for (let i = 0; i < total; i++) {
      const scene = storyboard.scenes[i];
      const sequence = i + 1;

      emitStatus?.({
        phase: 'generating-panels',
        message: `Generiere Panel ${sequence}/${total}...`,
        progress: 25 + Math.round((i / total) * 65),
        currentPanel: sequence,
        totalPanels: total,
      });

      const seed = Math.floor(Math.random() * 900000) + 100000;
      const generated = await routeImageGeneration({
        prompt: scene.visualPrompt,
        negativePrompt: NEGATIVE_PROMPT,
        scene: scene.caption || scene.visualPrompt,
        heroName: safeHeroName,
        heroAttributes: body.heroAttributes,
        style: sanitizedStoryInput.style,
        vibe: sanitizedStoryInput.vibe,
        sequence,
        totalPanels: total,
        seed,
        referenceImageDataUrl: body.heroAvatarUrl,
      });

      totalActualCostEur += getImageUnitCostEur(generated.provider, generated.model);
      lastProvider = generated.provider;
      lastModel = generated.model;

      // Persist image to local volume or S3 so URLs stay small and fast
      const persistedUrl = await saveImageAsset(generated.imageUrl, `panel-${sequence}`);

      panels.push({
        id: `panel-${Date.now()}-${sequence}-${seed}`,
        imageUrl: persistedUrl,
        caption: scene.caption,
        sequence,
        generationMetadata: {
          prompt: scene.visualPrompt,
          seed,
          model: `${generated.provider}:${generated.model}`,
        },
      });
    }

    await recordBudgetSpend({
      userId: session.userId,
      amountEur: totalActualCostEur,
      action: 'generate-comic',
      provider: lastProvider,
      model: lastModel,
    });

    emitStatus?.({
      phase: 'finalizing',
      message: 'Finalisiere deinen Comic...',
      progress: 96,
    });

    emitStatus?.({
      phase: 'complete',
      message: 'Comic erfolgreich erstellt!',
      progress: 100,
    });

    return { title: storyboard.title, panels };
  };

  if (wantsStream) {
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          const result = await runPipeline((status) => {
            controller.enqueue(encodeSseEvent('status', status));
          });
          controller.enqueue(encodeSseEvent('result', result));
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : 'Bei der Comic-Erstellung ist ein Serverfehler aufgetreten.';
          controller.enqueue(encodeSseEvent('error', { error: message }));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  }

  try {
    const result = await runPipeline();
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Bei der Comic-Erstellung ist ein Serverfehler aufgetreten.';
    console.error('Error in /api/generate-comic:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
