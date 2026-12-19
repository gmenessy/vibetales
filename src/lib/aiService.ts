import type {
  StoryInput,
  HeroAttributes,
  ComicPanel,
  GenerationStatus,
  VisualStyle,
  VibeType,
} from '@/types';
import { validateStoryInput } from './contentSafety';

export type StatusCallback = (status: GenerationStatus) => void;

export interface GeneratedComicResult {
  title: string;
  panels: ComicPanel[];
}

export interface RemixContext {
  heroName?: string;
  heroAttributes?: Partial<HeroAttributes>;
  style?: VisualStyle;
  vibe?: VibeType;
  totalPanels?: number;
}

export class AIService {
  /**
   * Generate comic panels via the server-side /api/generate-comic SSE stream.
   * Uses Google AI Studio (primary) -> OpenRouter (fallback) -> Offline SVG Studio.
   */
  async generateComic(
    storyInput: StoryInput,
    heroAttributes: HeroAttributes,
    heroName: string,
    onStatusUpdate: StatusCallback,
    heroAvatarUrl?: string
  ): Promise<GeneratedComicResult> {
    const validation = validateStoryInput(storyInput);
    if (!validation.valid) {
      throw new Error(validation.error || 'Ungültige Eingabe.');
    }

    onStatusUpdate({
      phase: 'initializing',
      message: 'Initialisiere KI-Pipeline...',
      progress: 5,
    });

    const response = await fetch('/api/generate-comic', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        storyInput,
        heroAttributes,
        heroName,
        heroAvatarUrl,
      }),
    });

    const contentType = response.headers.get('content-type') || '';

    // Handle SSE stream for real-time per-panel progress
    if (response.ok && contentType.includes('text/event-stream') && response.body) {
      return this.readComicStream(response.body, heroName, onStatusUpdate);
    }

    // Handle standard JSON response or error
    const payload = (await response.json()) as {
      title?: string;
      panels?: ComicPanel[];
      error?: string;
    };

    if (!response.ok || !payload.panels) {
      throw new Error(payload.error || 'Comic konnte nicht erstellt werden.');
    }

    onStatusUpdate({
      phase: 'complete',
      message: 'Comic erfolgreich erstellt!',
      progress: 100,
    });

    return {
      title: payload.title || `${heroName}s Abenteuer`,
      panels: payload.panels,
    };
  }

  private async readComicStream(
    body: ReadableStream<Uint8Array>,
    heroName: string,
    onStatusUpdate: StatusCallback
  ): Promise<GeneratedComicResult> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: GeneratedComicResult | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const lines = block.split('\n');
        let eventName = 'message';
        let dataStr = '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataStr += line.slice(5).trim();
          }
        }

        if (!dataStr) continue;
        const parsed = JSON.parse(dataStr) as Record<string, unknown>;

        if (eventName === 'status') {
          onStatusUpdate(parsed as unknown as GenerationStatus);
        } else if (eventName === 'result') {
          finalResult = {
            title: (parsed.title as string) || `${heroName}s Abenteuer`,
            panels: (parsed.panels as ComicPanel[]) || [],
          };
        } else if (eventName === 'error') {
          throw new Error((parsed.error as string) || 'Comic-Erstellung fehlgeschlagen.');
        }
      }
    }

    if (!finalResult || finalResult.panels.length === 0) {
      throw new Error('Die KI hat keine Comic-Panels zurückgegeben.');
    }

    return finalResult;
  }

  /**
   * Regenerate a specific panel via the server-side /api/remix-panel route.
   */
  async remixPanel(
    originalPanel: ComicPanel,
    variations?: string,
    context?: RemixContext
  ): Promise<ComicPanel> {
    const response = await fetch('/api/remix-panel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalPanel,
        variations,
        ...context,
      }),
    });

    const payload = (await response.json()) as { panel?: ComicPanel; error?: string };

    if (!response.ok || !payload.panel) {
      throw new Error(payload.error || 'Remix fehlgeschlagen. Bitte versuche es erneut.');
    }

    return payload.panel;
  }

  /**
   * Generate a stylized hero avatar preview via /api/generate-avatar.
   */
  async generateAvatarPreview(
    heroAttributes: HeroAttributes,
    style: VisualStyle,
    heroName: string
  ): Promise<string> {
    const response = await fetch('/api/generate-avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        heroAttributes,
        style,
        heroName,
      }),
    });

    const payload = (await response.json()) as { avatarUrl?: string; error?: string };

    if (!response.ok || !payload.avatarUrl) {
      throw new Error(payload.error || 'Avatar-Vorschau konnte nicht erstellt werden.');
    }

    return payload.avatarUrl;
  }
}

export const aiService = new AIService();
