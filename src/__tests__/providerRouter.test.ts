import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  routeImageGeneration,
  routeStoryboardGeneration,
} from '@/lib/ai/providerRouter';
import { getAIProviderConfig } from '@/lib/ai/config';
import type { HeroAttributes, StoryInput } from '@/types';

const sampleHero: HeroAttributes = {
  age: 11,
  hairColor: 'braun',
  hairStyle: 'kurz',
  eyeColor: 'blau',
  skinTone: 'hell',
  hasGlasses: true,
};

const sampleStory: StoryInput = {
  profileId: 'p1',
  storyText: 'Heute habe ich mein Fahrrad repariert. Danach sind wir durch den Park gesaust!',
  vibe: 'adventure',
  style: 'anime',
};

describe('providerRouter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to local promptBuilder and offline SVG studio when no API keys are configured', async () => {
    const config = getAIProviderConfig({});

    const storyboard = await routeStoryboardGeneration(
      { storyInput: sampleStory, heroAttributes: sampleHero, heroName: 'Leo' },
      config
    );
    expect(storyboard.provider).toBe('svg-fallback');
    expect(storyboard.safe).toBe(true);
    expect(storyboard.scenes.length).toBeGreaterThan(0);

    const image = await routeImageGeneration(
      {
        prompt: storyboard.scenes[0].visualPrompt,
        negativePrompt: 'nsfw',
        scene: storyboard.scenes[0].caption,
        heroName: 'Leo',
        heroAttributes: sampleHero,
        style: 'anime',
        vibe: 'adventure',
        sequence: 1,
        totalPanels: 2,
        seed: 12345,
      },
      config
    );
    expect(image.provider).toBe('svg-fallback');
    expect(image.imageUrl.startsWith('data:image/svg+xml')).toBe(true);
  });

  it('uses Google AI Studio as primary when configured', async () => {
    const config = getAIProviderConfig({
      GOOGLE_AI_STUDIO_API_KEY: 'test-google-key',
      OPENROUTER_API_KEY: 'test-openrouter-key',
      AI_PRIMARY_PROVIDER: 'auto',
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('gemini-3.8-flash')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        safe: true,
                        refusalReason: null,
                        title: 'Das große Fahrrad-Rennen',
                        scenes: [
                          {
                            panelNumber: 1,
                            visualPrompt: 'anime boy repairing bike in sunny garage',
                            caption: 'Leo schnappt sich den Schraubenschlüssel!',
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'image/png',
                      data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const storyboard = await routeStoryboardGeneration(
      { storyInput: sampleStory, heroAttributes: sampleHero, heroName: 'Leo' },
      config
    );
    expect(storyboard.provider).toBe('google');
    expect(storyboard.title).toBe('Das große Fahrrad-Rennen');

    const image = await routeImageGeneration(
      {
        prompt: storyboard.scenes[0].visualPrompt,
        negativePrompt: 'nsfw',
        scene: storyboard.scenes[0].caption,
        heroName: 'Leo',
        style: 'anime',
        vibe: 'adventure',
        sequence: 1,
        totalPanels: 1,
        seed: 99,
      },
      config
    );
    expect(image.provider).toBe('google');
    expect(image.imageUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('automatically fails over from Google AI Studio to OpenRouter on error', async () => {
    const config = getAIProviderConfig({
      GOOGLE_AI_STUDIO_API_KEY: 'test-google-key',
      OPENROUTER_API_KEY: 'test-openrouter-key',
      AI_PRIMARY_PROVIDER: 'google',
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      // Google fails with 503
      if (urlStr.includes('generativelanguage.googleapis.com')) {
        return new Response('Service Unavailable', { status: 503 });
      }
      // OpenRouter succeeds for image generation
      if (urlStr.includes('openrouter.ai/api/v1/images')) {
        return new Response(
          JSON.stringify({
            data: [{ b64_json: 'ZmFrZS1pbWFnZS1ieXRlcw==', mime_type: 'image/png' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const image = await routeImageGeneration(
      {
        prompt: 'anime hero riding bicycle',
        negativePrompt: 'nsfw',
        scene: 'Ab durch den Park!',
        heroName: 'Leo',
        style: 'anime',
        vibe: 'adventure',
        sequence: 1,
        totalPanels: 1,
        seed: 777,
      },
      config
    );

    expect(image.provider).toBe('openrouter');
    expect(image.imageUrl).toBe('data:image/png;base64,ZmFrZS1pbWFnZS1ieXRlcw==');
  });
});
