import { describe, it, expect } from 'vitest';
import {
  sanitizeText,
  checkContentSafety,
  validateStoryInput,
} from '@/lib/contentSafety';
import type { StoryInput } from '@/types';

describe('contentSafety', () => {
  it('sanitizes control characters and collapses whitespace', () => {
    expect(sanitizeText('  Hallo\u0000   Welt\t\n!  ')).toBe('Hallo Welt !');
  });

  it('accepts safe kid-friendly stories', () => {
    const result = checkContentSafety(
      'Heute habe ich im Mathe-Bossfight alle Aufgaben gelöst und bin mit dem Fahrrad heimgefahren.'
    );
    expect(result.safe).toBe(true);
  });

  it('blocks unsafe terms while returning a friendly German explanation', () => {
    const result = checkContentSafety('Das war ein nsfw Bild');
    expect(result.safe).toBe(false);
    expect(result.reason).toContain('nicht für VibeTales geeignet');
    expect(result.flaggedTerms).toContain('nsfw');
  });

  it('validates complete StoryInput including minimum length and directorNotes safety', () => {
    const tooShort: StoryInput = {
      profileId: 'p1',
      storyText: 'Kurz',
      vibe: 'epic',
      style: 'anime',
    };
    expect(validateStoryInput(tooShort).valid).toBe(false);

    const unsafeNotes: StoryInput = {
      profileId: 'p1',
      storyText: 'Wir haben heute eine coole Schnitzeljagd im Park gemacht.',
      vibe: 'adventure',
      style: 'manga',
      directorNotes: 'mit gore und folter',
    };
    expect(validateStoryInput(unsafeNotes).valid).toBe(false);

    const validInput: StoryInput = {
      profileId: 'p1',
      storyText: 'Wir haben heute eine coole Schnitzeljagd im Park gemacht.',
      vibe: 'adventure',
      style: 'manga',
      directorNotes: 'Viele Speedlines!',
    };
    expect(validateStoryInput(validInput).valid).toBe(true);
  });
});
