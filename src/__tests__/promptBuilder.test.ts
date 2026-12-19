import { describe, it, expect } from 'vitest';
import {
  buildHeroDescription,
  splitStoryIntoScenes,
  buildComicPrompts,
} from '@/lib/promptBuilder';
import type { HeroAttributes, StoryInput } from '@/types';

const sampleHero: HeroAttributes = {
  age: 11,
  hairColor: 'braun',
  hairStyle: 'kurz',
  eyeColor: 'grün',
  skinTone: 'mittel',
  hasGlasses: true,
  favoriteAccessory: 'Hoodie',
};

describe('promptBuilder', () => {
  it('builds a descriptive hero string with all attributes', () => {
    const desc = buildHeroDescription(sampleHero);
    expect(desc).toContain('11 year old');
    expect(desc).toContain('with kurz braun hair');
    expect(desc).toContain('grün eyes');
    expect(desc).toContain('wearing glasses');
    expect(desc).toContain('with Hoodie');
  });

  it('splits stories into at most targetPanels scenes', () => {
    const story =
      'Satz eins. Satz zwei. Satz drei. Satz vier. Satz fünf. Satz sechs.';
    const scenes = splitStoryIntoScenes(story, 4);
    expect(scenes.length).toBeGreaterThan(0);
    expect(scenes.length).toBeLessThanOrEqual(4);
  });

  it('returns empty array for blank story text', () => {
    expect(splitStoryIntoScenes('   ')).toEqual([]);
  });

  it('includes original scene text on ComicPrompt for accurate captions', () => {
    const input: StoryInput = {
      profileId: 'p1',
      storyText: 'Ich habe heute ein Tor geschossen. Alle haben gejubelt!',
      vibe: 'epic',
      style: 'anime',
      directorNotes: 'Dramatisches Licht',
    };

    const prompts = buildComicPrompts(input, sampleHero, 'Leo');
    expect(prompts).toHaveLength(2);
    expect(prompts[0].panelNumber).toBe(1);
    expect(prompts[0].scene).toBe('Ich habe heute ein Tor geschossen');
    expect(prompts[0].prompt).toContain('featuring Leo');
    expect(prompts[0].prompt).toContain('Dramatisches Licht');
    expect(prompts[1].panelNumber).toBe(2);
    expect(prompts[1].scene).toBe('Alle haben gejubelt');
  });
});
