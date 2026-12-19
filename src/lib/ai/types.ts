import type { HeroAttributes, StoryInput, VibeType, VisualStyle } from '@/types';

export type AIProviderName = 'google' | 'openrouter' | 'svg-fallback';
export type PrimaryProviderPreference = 'auto' | 'google' | 'openrouter';

export interface AIProviderConfig {
  primaryProvider: PrimaryProviderPreference;
  googleApiKey: string | null;
  geminiTextModel: string;
  geminiImageModel: string;
  openRouterApiKey: string | null;
  openRouterTextModel: string;
  openRouterImageModel: string;
  openRouterAppUrl: string;
  openRouterAppName: string;
  requestTimeoutMs: number;
}

export interface StoryboardScene {
  panelNumber: number;
  visualPrompt: string;
  caption: string;
}

export interface StoryboardResult {
  safe: boolean;
  refusalReason?: string;
  title: string;
  scenes: StoryboardScene[];
  provider: AIProviderName;
  model: string;
}

export interface ImageGenerationRequest {
  prompt: string;
  negativePrompt: string;
  scene: string;
  heroName: string;
  heroAttributes?: Partial<HeroAttributes>;
  style: VisualStyle;
  vibe: VibeType;
  sequence: number;
  totalPanels: number;
  seed: number;
  referenceImageDataUrl?: string;
  isRemix?: boolean;
  variationNote?: string;
}

export interface ImageGenerationResult {
  imageUrl: string;
  provider: AIProviderName;
  model: string;
}

export interface StoryboardRequest {
  storyInput: StoryInput;
  heroAttributes: HeroAttributes;
  heroName: string;
  targetPanels?: number;
}
