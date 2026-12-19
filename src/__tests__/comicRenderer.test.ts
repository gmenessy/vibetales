import { describe, it, expect } from 'vitest';
import { renderComicPanelSvg } from '@/lib/comicRenderer';

describe('comicRenderer', () => {
  it('renders a valid SVG data URI with escaped XML and metadata', () => {
    const uri = renderComicPanelSvg({
      scene: 'Max & Mia <entdecken> ein geheimes Portal!',
      heroName: 'Max',
      heroAttributes: { hasGlasses: true, favoriteAccessory: 'Cap' },
      style: 'cyberpunk',
      vibe: 'mysterious',
      sequence: 2,
      totalPanels: 4,
      seed: 123456,
    });

    expect(uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const decoded = decodeURIComponent(uri.replace('data:image/svg+xml;charset=utf-8,', ''));
    expect(decoded).toContain('<svg');
    expect(decoded).toContain('SZENE 2/4');
    expect(decoded).toContain('Max &amp; Mia &lt;entdecken&gt;');
    expect(decoded).toContain('Seed #123456');
  });

  it('produces distinct outputs for different remix seeds', () => {
    const base = {
      scene: 'Ein epischer Sprung über den Schulhof.',
      heroName: 'Mia',
      style: 'manga' as const,
      vibe: 'epic' as const,
      sequence: 1,
      totalPanels: 3,
      isRemix: true,
    };

    const first = renderComicPanelSvg({ ...base, seed: 100, variationNote: 'Mehr Action' });
    const second = renderComicPanelSvg({ ...base, seed: 205, variationNote: 'Andere Perspektive' });
    expect(first).not.toBe(second);
  });
});
