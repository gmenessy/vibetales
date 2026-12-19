import { describe, it, expect } from 'vitest';
import { getRandomSpark, getSparksByCategory, STORY_SPARKS } from '@/lib/storySparks';

describe('storySparks', () => {
  it('returns an age-appropriate spark for 8-year-olds', () => {
    for (let i = 0; i < 20; i++) {
      const spark = getRandomSpark(8);
      expect(spark).toBeDefined();
      expect(spark.ageRange[0]).toBeLessThanOrEqual(8);
      expect(spark.ageRange[1]).toBeGreaterThanOrEqual(8);
    }
  });

  it('falls back safely when age is outside 8-13 range', () => {
    const spark = getRandomSpark(99);
    expect(spark).toBeDefined();
    expect(STORY_SPARKS).toContainEqual(spark);
  });

  it('avoids repeating excluded spark ID when multiple sparks exist', () => {
    const first = STORY_SPARKS[0];
    for (let i = 0; i < 20; i++) {
      const next = getRandomSpark(11, first.id);
      expect(next.id).not.toBe(first.id);
    }
  });

  it('filters sparks by category', () => {
    const creative = getSparksByCategory('creative');
    expect(creative.length).toBeGreaterThan(0);
    expect(creative.every((s) => s.category === 'creative')).toBe(true);
  });
});
