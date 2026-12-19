import { NextResponse } from 'next/server';
import type { HeroAttributes, VisualStyle } from '@/types';
import { buildAvatarPreviewPrompt } from '@/lib/promptBuilder';
import { sanitizeText } from '@/lib/contentSafety';
import { VISUAL_STYLES } from '@/lib/styles';
import { routeImageGeneration } from '@/lib/ai/providerRouter';
import { checkRateLimit, getClientIdentifier } from '@/lib/rateLimit';
import { getSessionFromRequest } from '@/lib/auth';
import {
  checkBudgetAllowance,
  estimatePreflightCostEur,
  getImageUnitCostEur,
  recordBudgetSpend,
} from '@/lib/budget';
import { saveImageAsset } from '@/lib/storage/mediaStorage';

interface GenerateAvatarRequest {
  heroAttributes: HeroAttributes;
  style: VisualStyle;
  heroName: string;
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json(
      { error: 'Bitte melde dich zuerst mit dem Einladungscode an.' },
      { status: 401 }
    );
  }

  const clientId = session.userId || getClientIdentifier(request);
  const rate = checkRateLimit(`avatar:${clientId}`, 20);

  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Zu viele Avatar-Anfragen. Bitte warte kurz!' },
      { status: 429 }
    );
  }

  const estimatedCost = estimatePreflightCostEur('generate-avatar', 1);
  const budgetCheck = await checkBudgetAllowance(session.userId, estimatedCost);
  if (!budgetCheck.allowed) {
    return NextResponse.json(
      { error: budgetCheck.reason, budget: budgetCheck.summary },
      { status: 402 }
    );
  }

  try {
    const body = (await request.json()) as Partial<GenerateAvatarRequest>;

    if (!body.heroAttributes || !body.heroName || !body.style) {
      return NextResponse.json(
        { error: 'Helden-Attribute, Name und Stil sind erforderlich.' },
        { status: 400 }
      );
    }

    if (!Object.prototype.hasOwnProperty.call(VISUAL_STYLES, body.style)) {
      return NextResponse.json({ error: 'Ungültiger Comic-Stil.' }, { status: 400 });
    }

    const safeHeroName = sanitizeText(body.heroName, 60) || 'Held';
    const prompt = buildAvatarPreviewPrompt(body.heroAttributes, body.style, safeHeroName);
    const seed = Math.floor(Math.random() * 900000) + 100000;

    const generated = await routeImageGeneration({
      prompt,
      negativePrompt: 'nsfw, nude, gore, violence, blurry, ugly, text, watermark',
      scene: `${safeHeroName} — Bereit für das nächste Abenteuer!`,
      heroName: safeHeroName,
      heroAttributes: body.heroAttributes,
      style: body.style,
      vibe: 'epic',
      sequence: 1,
      totalPanels: 1,
      seed,
    });

    const persistedUrl = await saveImageAsset(generated.imageUrl, 'avatar');

    await recordBudgetSpend({
      userId: session.userId,
      amountEur: getImageUnitCostEur(generated.provider, generated.model),
      action: 'generate-avatar',
      provider: generated.provider,
      model: generated.model,
    });

    return NextResponse.json({
      avatarUrl: persistedUrl,
      provider: generated.provider,
      model: generated.model,
    });
  } catch (error) {
    console.error('Error in /api/generate-avatar:', error);
    return NextResponse.json(
      { error: 'Avatar-Vorschau konnte nicht erstellt werden.' },
      { status: 500 }
    );
  }
}
