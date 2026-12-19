import type { StoryInput, VibeType, VisualStyle } from '@/types';
import { VISUAL_STYLES, VIBE_DEFINITIONS } from './styles';

export interface SafetyCheckResult {
  safe: boolean;
  reason?: string;
  flaggedTerms?: string[];
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export const MIN_STORY_LENGTH = 10;
export const MAX_STORY_LENGTH = 2000;
export const MAX_DIRECTOR_NOTES_LENGTH = 500;

// Child-safety word-boundary patterns (ages 8-13, DE + EN)
const BLOCKED_PATTERNS: RegExp[] = [
  /\b(nsfw|porn|porno|nude|nackt|hentai|sexuell|erotik)\b/i,
  /\b(gore|blutbad|verstümmelung|folter|torture)\b/i,
  /\b(suizid|selbstmord|suicide|self[- ]?harm)\b/i,
  /\b(drogen|kokain|heroin|meth|drugs)\b/i,
  /\b(bombenbau|terrorismus|amoklauf)\b/i,
];

/**
 * Strip control characters, collapse excessive whitespace, and clamp length.
 */
export function sanitizeText(input: string, maxLength: number = MAX_STORY_LENGTH): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Check user text against age-appropriate content safety rules (8-13 years).
 */
export function checkContentSafety(text: string): SafetyCheckResult {
  const normalized = sanitizeText(text, MAX_STORY_LENGTH);
  const flaggedTerms: string[] = [];

  for (const pattern of BLOCKED_PATTERNS) {
    const match = normalized.match(pattern);
    if (match) {
      flaggedTerms.push(match[0].toLowerCase());
    }
  }

  if (flaggedTerms.length > 0) {
    return {
      safe: false,
      reason:
        'Deine Geschichte enthält Begriffe, die nicht für VibeTales geeignet sind. Bitte formuliere die Stelle etwas anders.',
      flaggedTerms,
    };
  }

  return { safe: true };
}

/**
 * Validate complete StoryInput on both client and server.
 */
export function validateStoryInput(input: StoryInput): ValidationResult {
  if (!input || typeof input.storyText !== 'string') {
    return { valid: false, error: 'Bitte gib zuerst eine Geschichte ein.' };
  }

  const cleanedStory = sanitizeText(input.storyText, MAX_STORY_LENGTH);
  if (cleanedStory.length < MIN_STORY_LENGTH) {
    return {
      valid: false,
      error: `Deine Geschichte sollte mindestens ${MIN_STORY_LENGTH} Zeichen lang sein.`,
    };
  }

  if (!Object.prototype.hasOwnProperty.call(VIBE_DEFINITIONS, input.vibe as VibeType)) {
    return { valid: false, error: 'Ungültiger Vibe ausgewählt.' };
  }

  if (!Object.prototype.hasOwnProperty.call(VISUAL_STYLES, input.style as VisualStyle)) {
    return { valid: false, error: 'Ungültiger Comic-Stil ausgewählt.' };
  }

  const storySafety = checkContentSafety(cleanedStory);
  if (!storySafety.safe) {
    return { valid: false, error: storySafety.reason };
  }

  if (input.directorNotes) {
    const cleanedNotes = sanitizeText(input.directorNotes, MAX_DIRECTOR_NOTES_LENGTH);
    const notesSafety = checkContentSafety(cleanedNotes);
    if (!notesSafety.safe) {
      return {
        valid: false,
        error: 'Deine Regieanweisungen enthalten ungeeignete Begriffe. Bitte passe sie an.',
      };
    }
  }

  return { valid: true };
}
