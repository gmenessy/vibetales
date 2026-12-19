import type { HeroAttributes, VibeType, VisualStyle } from '@/types';
import { VIBE_DEFINITIONS, VISUAL_STYLES } from './styles';

export interface PanelRenderOptions {
  scene: string;
  heroName: string;
  heroAttributes?: Partial<HeroAttributes>;
  style: VisualStyle;
  vibe: VibeType;
  sequence: number;
  totalPanels: number;
  seed: number;
  isRemix?: boolean;
  variationNote?: string;
}

interface StylePalette {
  bgStart: string;
  bgEnd: string;
  accent: string;
  secondary: string;
  text: string;
  pattern: 'speedlines' | 'grid' | 'noir' | 'watercolor' | 'pixels' | 'burst';
}

const STYLE_PALETTES: Record<VisualStyle, StylePalette> = {
  anime: {
    bgStart: '#18133a',
    bgEnd: '#3b1d6a',
    accent: '#00f0ff',
    secondary: '#ff5ea8',
    text: '#f8fafc',
    pattern: 'burst',
  },
  cyberpunk: {
    bgStart: '#070b1a',
    bgEnd: '#1a0b2e',
    accent: '#00f0ff',
    secondary: '#f72585',
    text: '#e0f2fe',
    pattern: 'grid',
  },
  'comic-noir': {
    bgStart: '#0d0d12',
    bgEnd: '#262630',
    accent: '#fbbf24',
    secondary: '#94a3b8',
    text: '#f1f5f9',
    pattern: 'noir',
  },
  watercolor: {
    bgStart: '#1b2845',
    bgEnd: '#274060',
    accent: '#4ecdc4',
    secondary: '#f6ad55',
    text: '#f8fafc',
    pattern: 'watercolor',
  },
  'pixel-art': {
    bgStart: '#101828',
    bgEnd: '#1d2939',
    accent: '#22c55e',
    secondary: '#a855f7',
    text: '#ecfdf5',
    pattern: 'pixels',
  },
  manga: {
    bgStart: '#111115',
    bgEnd: '#24242b',
    accent: '#ffffff',
    secondary: '#a1a1aa',
    text: '#ffffff',
    pattern: 'speedlines',
  },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.slice(0, maxCharsPerLine);
      if (lines.length >= maxLines - 1) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines;
}

function renderBackgroundPattern(palette: StylePalette, vibeColor: string, seed: number): string {
  const offset = (seed % 7) * 12;

  switch (palette.pattern) {
    case 'grid':
      return `
        <g opacity="0.22" stroke="${palette.accent}" stroke-width="1">
          ${Array.from({ length: 14 }, (_, i) => `<line x1="${i * 64}" y1="0" x2="${i * 64}" y2="450" />`).join('')}
          ${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="${i * 64}" x2="800" y2="${i * 64}" />`).join('')}
        </g>
        <circle cx="${620 - offset}" cy="${110 + (seed % 5) * 10}" r="90" fill="${palette.secondary}" opacity="0.22" />
      `;
    case 'speedlines':
      return `
        <g opacity="0.22" stroke="${palette.accent}" stroke-width="2">
          ${Array.from({ length: 18 }, (_, i) => {
            const angle = (i * 20 + offset) * (Math.PI / 180);
            const x1 = 400 + Math.cos(angle) * 140;
            const y1 = 225 + Math.sin(angle) * 100;
            const x2 = 400 + Math.cos(angle) * 460;
            const y2 = 225 + Math.sin(angle) * 320;
            return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" />`;
          }).join('')}
        </g>
      `;
    case 'pixels':
      return `
        <g opacity="0.25">
          ${Array.from({ length: 16 }, (_, i) => {
            const x = ((i * 97 + seed * 31) % 740) + 20;
            const y = ((i * 53 + seed * 19) % 360) + 20;
            const color = i % 2 === 0 ? palette.accent : vibeColor;
            return `<rect x="${x}" y="${y}" width="24" height="24" fill="${color}" />`;
          }).join('')}
        </g>
      `;
    case 'watercolor':
      return `
        <g opacity="0.28">
          <circle cx="${160 + offset}" cy="130" r="130" fill="${palette.accent}" />
          <circle cx="${640 - offset}" cy="310" r="150" fill="${vibeColor}" />
          <circle cx="420" cy="90" r="100" fill="${palette.secondary}" />
        </g>
      `;
    case 'noir':
      return `
        <g opacity="0.25">
          <polygon points="0,0 320,0 180,450 0,450" fill="#000000" />
          <polygon points="${540 + offset},0 800,0 800,450 ${420 + offset},450" fill="${vibeColor}" opacity="0.35" />
        </g>
      `;
    case 'burst':
    default:
      return `
        <g opacity="0.24">
          <circle cx="${190 + offset}" cy="120" r="110" fill="${vibeColor}" />
          <circle cx="${630 - offset}" cy="340" r="140" fill="${palette.secondary}" />
          <polygon points="400,20 440,140 560,140 460,210 500,330 400,255 300,330 340,210 240,140 360,140" fill="${palette.accent}" opacity="0.18" />
        </g>
      `;
  }
}

/**
 * Render a stylized, offline-safe, CORS-free SVG comic panel data URI.
 * Used as a rich visual fallback when no external image-generation API key is configured.
 */
export function renderComicPanelSvg(options: PanelRenderOptions): string {
  const palette = STYLE_PALETTES[options.style] || STYLE_PALETTES.anime;
  const vibeDef = VIBE_DEFINITIONS[options.vibe] || VIBE_DEFINITIONS.epic;
  const styleDef = VISUAL_STYLES[options.style] || VISUAL_STYLES.anime;

  const sceneLines = wrapText(options.scene, 42, 3);
  const heroInitial = escapeXml((options.heroName.trim()[0] || 'H').toUpperCase());
  const safeHeroName = escapeXml(options.heroName.trim() || 'Held');
  const safeStyleName = escapeXml(styleDef.name);
  const safeVibeName = escapeXml(vibeDef.name);
  const hasGlasses = Boolean(options.heroAttributes?.hasGlasses);
  const accessory = options.heroAttributes?.favoriteAccessory
    ? escapeXml(options.heroAttributes.favoriteAccessory)
    : '';
  const variationLabel = options.variationNote
    ? escapeXml(options.variationNote.slice(0, 48))
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
  <defs>
    <linearGradient id="bg-${options.seed}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bgStart}" />
      <stop offset="100%" stop-color="${palette.bgEnd}" />
    </linearGradient>
    <linearGradient id="frame-${options.seed}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${palette.accent}" />
      <stop offset="100%" stop-color="${vibeDef.color}" />
    </linearGradient>
  </defs>

  <rect width="800" height="450" fill="url(#bg-${options.seed})" />
  ${renderBackgroundPattern(palette, vibeDef.color, options.seed)}

  <!-- Comic Panel Frame -->
  <rect x="16" y="16" width="768" height="418" rx="18" fill="none" stroke="url(#frame-${options.seed})" stroke-width="4" opacity="0.85" />

  <!-- Top-right Style & Vibe Pill -->
  <rect x="520" y="34" width="244" height="36" rx="18" fill="#0a0e1a" fill-opacity="0.82" stroke="${vibeDef.color}" stroke-width="1.5" />
  <text x="642" y="57" text-anchor="middle" fill="${palette.text}" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700">
    ${safeStyleName} · ${safeVibeName}
  </text>

  <!-- Hero Emblem -->
  <g transform="translate(120, 200)">
    <circle cx="0" cy="0" r="64" fill="#0a0e1a" fill-opacity="0.78" stroke="${palette.accent}" stroke-width="4" />
    <circle cx="0" cy="0" r="52" fill="${vibeDef.color}" fill-opacity="0.22" />
    <text x="0" y="14" text-anchor="middle" fill="${palette.text}" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="800">${heroInitial}</text>
    ${
      hasGlasses
        ? `<g stroke="${palette.accent}" stroke-width="2.5" fill="none" transform="translate(0, -18)">
            <rect x="-24" y="-8" width="18" height="12" rx="3" />
            <rect x="6" y="-8" width="18" height="12" rx="3" />
            <line x1="-6" y1="-2" x2="6" y2="-2" />
          </g>`
        : ''
    }
    <text x="0" y="90" text-anchor="middle" fill="${palette.text}" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="700">${safeHeroName}</text>
    ${
      accessory
        ? `<text x="0" y="110" text-anchor="middle" fill="${palette.accent}" font-family="system-ui, -apple-system, sans-serif" font-size="12">${accessory}</text>`
        : ''
    }
  </g>

  <!-- Speech / Scene Bubble -->
  <g transform="translate(225, 118)">
    <rect x="0" y="0" width="525" height="186" rx="20" fill="#0a0e1a" fill-opacity="0.86" stroke="${palette.accent}" stroke-width="2.5" />
    <polygon points="-24,84 2,68 2,100" fill="#0a0e1a" stroke="${palette.accent}" stroke-width="2" />
    <text x="26" y="34" fill="${vibeDef.color}" font-family="monospace" font-size="13" font-weight="700">
      SZENE ${options.sequence}/${options.totalPanels}${options.isRemix ? ' · REMIX' : ''}
    </text>
    ${sceneLines
      .map(
        (line, idx) =>
          `<text x="26" y="${74 + idx * 32}" fill="${palette.text}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600">${escapeXml(line)}</text>`
      )
      .join('')}
    ${
      variationLabel
        ? `<text x="26" y="168" fill="${palette.accent}" font-family="monospace" font-size="12">Remix: ${variationLabel}</text>`
        : ''
    }
  </g>

  <!-- Footer Metadata -->
  <text x="40" y="416" fill="${palette.text}" opacity="0.65" font-family="monospace" font-size="12">
    VibeTales Studio · Seed #${options.seed}
  </text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
