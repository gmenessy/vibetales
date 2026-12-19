import { describe, it, expect, vi, afterEach } from 'vitest';
import { transcribeAudioWithGoogle } from '@/lib/ai/googleAiStudio';
import { getAIProviderConfig } from '@/lib/ai/config';

describe('transcribeAudioWithGoogle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('transcribes German audio using Google AI Studio', async () => {
    const config = getAIProviderConfig({ GOOGLE_AI_STUDIO_API_KEY: 'test-key' });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'Heute war der beste Schultag überhaupt!' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const text = await transcribeAudioWithGoogle('ZmFrZS1hdWRpbw==', 'audio/webm', config);
    expect(text).toBe('Heute war der beste Schultag überhaupt!');
  });

  it('throws when GOOGLE_AI_STUDIO_API_KEY is missing', async () => {
    const config = getAIProviderConfig({});
    await expect(
      transcribeAudioWithGoogle('ZmFrZS1hdWRpbw==', 'audio/webm', config)
    ).rejects.toThrow('GOOGLE_AI_STUDIO_API_KEY');
  });
});
