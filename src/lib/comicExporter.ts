import type { Comic } from '@/types';
import { VIBE_DEFINITIONS, VISUAL_STYLES } from './styles';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild konnte für den Export nicht geladen werden.'));
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Render all panels of a comic into a single high-resolution PNG strip and trigger download.
 */
export async function exportComicAsPng(comic: Comic): Promise<void> {
  const width = 1000;
  const padding = 48;
  const headerHeight = 130;
  const panelWidth = width - padding * 2;
  const panelImgHeight = Math.round((panelWidth * 9) / 16);
  const captionBoxHeight = 92;
  const panelGap = 36;
  const footerHeight = 64;

  const totalHeight =
    headerHeight +
    comic.panels.length * (panelImgHeight + captionBoxHeight + panelGap) +
    footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas-Kontext nicht verfügbar.');
  }

  // Background
  ctx.fillStyle = '#0a0e1a';
  ctx.fillRect(0, 0, width, totalHeight);

  // Header
  const vibeDef = VIBE_DEFINITIONS[comic.storyInput.vibe];
  const styleDef = VISUAL_STYLES[comic.storyInput.style];

  ctx.fillStyle = '#e4e7f0';
  ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
  ctx.fillText(comic.title || 'VibeTales Comic', padding, 66);

  ctx.fillStyle = '#8b92a8';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  const metaText = `${styleDef?.name || comic.storyInput.style} · ${vibeDef?.name || comic.storyInput.vibe} · ${new Date(
    comic.createdAt
  ).toLocaleDateString('de-DE')}`;
  ctx.fillText(metaText, padding, 102);

  // Panels
  let y = headerHeight;
  for (let i = 0; i < comic.panels.length; i++) {
    const panel = comic.panels[i];

    // Panel container
    ctx.fillStyle = '#151924';
    ctx.fillRect(padding, y, panelWidth, panelImgHeight + captionBoxHeight);
    ctx.strokeStyle = '#2a3142';
    ctx.lineWidth = 3;
    ctx.strokeRect(padding, y, panelWidth, panelImgHeight + captionBoxHeight);

    try {
      const img = await loadImage(panel.imageUrl);
      ctx.drawImage(img, padding, y, panelWidth, panelImgHeight);
    } catch {
      ctx.fillStyle = '#1e2330';
      ctx.fillRect(padding, y, panelWidth, panelImgHeight);
    }

    // Panel badge
    const badgeLabel = `Panel ${panel.sequence || i + 1}`;
    ctx.fillStyle = 'rgba(10, 14, 26, 0.88)';
    ctx.fillRect(padding + 16, y + 16, 112, 34);
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(padding + 16, y + 16, 112, 34);
    ctx.fillStyle = '#00f0ff';
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(badgeLabel, padding + 32, y + 39);

    // Caption box
    ctx.fillStyle = '#1e2330';
    ctx.fillRect(padding, y + panelImgHeight, panelWidth, captionBoxHeight);

    ctx.fillStyle = '#e4e7f0';
    ctx.font = 'italic 20px system-ui, -apple-system, sans-serif';
    const lines = wrapCanvasText(ctx, `"${panel.caption || ''}"`, panelWidth - 48).slice(0, 2);
    lines.forEach((line, lineIdx) => {
      ctx.fillText(line, padding + 24, y + panelImgHeight + 38 + lineIdx * 28);
    });

    y += panelImgHeight + captionBoxHeight + panelGap;
  }

  // Footer
  ctx.fillStyle = '#8b92a8';
  ctx.font = '15px monospace';
  ctx.fillText('Erstellt mit VibeTales — Deine Heldenreise als Comic', padding, totalHeight - 24);

  const dataUrl = canvas.toDataURL('image/png');
  const slug = (comic.title || 'vibetales-comic')
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/g, '-')
    .replace(/^-|-$/g, '');

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${slug || 'vibetales-comic'}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
