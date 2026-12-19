import type {
  StoryInput,
  HeroAttributes,
  ComicPanel,
  GenerationStatus,
  VisualStyle,
  VibeType,
} from '@/types';
import { validateStoryInput } from './contentSafety';
import { renderComicPanelSvg } from './comicRenderer';

export type StatusCallback = (status: GenerationStatus) => void;

export interface RemixContext {
  heroName?: string;
  heroAttributes?: Partial<HeroAttributes>;
  style?: VisualStyle;
  vibe?: VibeType;
  totalPanels?: number;
}

export class AIService {
  /**
   * Generate comic panels via the server-side /api/generate-comic pipeline.
   * API credentials stay strictly server-side (OPENAI_API_KEY env var).
   */
  async generateComic(
    storyInput: StoryInput,
    heroAttributes: HeroAttributes,
    heroName: string,
    onStatusUpdate: StatusCallback
  ): Promise<ComicPanel[]> {
    const validation = validateStoryInput(storyInput);
    if (!validation.valid) {
      throw new Error(validation.error || 'Ungültige Eingabe.');
    }

    onStatusUpdate({
      phase: 'initializing',
      message: 'Initialisiere KI-Pipeline...',
      progress: 10,
    });

    await this.delay(350);

    onStatusUpdate({
      phase: 'processing-text',
      message: 'Prüfe Story & erstelle Szenen-Prompts...',
      progress: 30,
    });

    const response = await fetch('/api/generate-comic', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storyInput,
        heroAttributes,
        heroName,
      }),
    });

    const payload = (await response.json()) as { panels?: ComicPanel[]; error?: string };

    if (!response.ok || !payload.panels) {
      throw new Error(payload.error || 'Comic konnte nicht erstellt werden.');
    }

    const total = payload.panels.length;
    for (let i = 0; i < total; i++) {
      onStatusUpdate({
        phase: 'generating-panels',
        message: `Rendere Panel ${i + 1}/${total}...`,
        progress: 35 + Math.round(((i + 1) / total) * 50),
        currentPanel: i + 1,
        totalPanels: total,
      });
      await this.delay(300);
    }

    onStatusUpdate({
      phase: 'finalizing',
      message: 'Finalisiere deinen Comic...',
      progress: 95,
    });

    await this.delay(250);

    onStatusUpdate({
      phase: 'complete',
      message: 'Comic erfolgreich erstellt!',
      progress: 100,
    });

    return payload.panels;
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
   * Generate stylized avatar preview locally as SVG data URL.
   */
  async generateAvatarPreview(
    heroAttributes: HeroAttributes,
    style: VisualStyle,
    heroName: string
  ): Promise<string> {
    return renderComicPanelSvg({
      scene: `${heroName} ist bereit für das nächste Abenteuer!`,
      heroName,
      heroAttributes,
      style,
      vibe: 'epic',
      sequence: 1,
      totalPanels: 1,
      seed: 42,
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const aiService = new AIService();
