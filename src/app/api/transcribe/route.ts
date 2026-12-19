import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { checkRateLimit, getClientIdentifier } from '@/lib/rateLimit';
import { getAIProviderConfig } from '@/lib/ai/config';
import { transcribeAudioWithGoogle } from '@/lib/ai/googleAiStudio';

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json(
      { error: 'Bitte melde dich zuerst mit dem Einladungscode an.' },
      { status: 401 }
    );
  }

  const clientId = session.userId || getClientIdentifier(request);
  const rate = checkRateLimit(`transcribe:${clientId}`, 30);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Zu viele Sprachaufnahmen in kurzer Zeit. Bitte warte kurz!' },
      { status: 429 }
    );
  }

  const config = getAIProviderConfig();
  if (!config.googleApiKey) {
    return NextResponse.json(
      {
        error:
          'Server-Spracherkennung benötigt einen GOOGLE_AI_STUDIO_API_KEY. Tippe deine Story einfach direkt ein!',
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const audio = formData.get('audio');

    if (!(audio instanceof Blob)) {
      return NextResponse.json({ error: 'Keine Audiodatei empfangen.' }, { status: 400 });
    }

    if (audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: 'Audiodatei ist leer oder zu groß (max. 5 MB).' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await audio.arrayBuffer());
    const text = await transcribeAudioWithGoogle(
      buffer.toString('base64'),
      audio.type || 'audio/webm',
      config
    );

    return NextResponse.json({ text });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Transkription fehlgeschlagen.';
    console.error('Error in /api/transcribe:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
