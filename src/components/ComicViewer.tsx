'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ZoomIn,
  ZoomOut,
  RefreshCw,
  Download,
  Share2,
  ArrowLeft,
  Sparkles,
  Printer,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { Comic } from '@/types';
import { useStore } from '@/store/useStore';
import { aiService } from '@/lib/aiService';
import { exportComicAsPng } from '@/lib/comicExporter';
import { VIBE_DEFINITIONS, VISUAL_STYLES } from '@/lib/styles';

interface ComicViewerProps {
  comic: Comic;
  onBack: () => void;
}

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

const ZOOM_LEVELS = [0.6, 0.8, 1.0, 1.2];

export function ComicViewer({ comic, onBack }: ComicViewerProps) {
  const { updateComic, currentProfile } = useStore();
  const [zoomIndex, setZoomIndex] = useState(2); // 100%
  const [remixingPanel, setRemixingPanel] = useState<number | null>(null);
  const [remixInstructions, setRemixInstructions] = useState('');
  const [showRemixDialog, setShowRemixDialog] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const zoom = ZOOM_LEVELS[zoomIndex];

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleZoomIn = () => setZoomIndex((i) => Math.min(i + 1, ZOOM_LEVELS.length - 1));
  const handleZoomOut = () => setZoomIndex((i) => Math.max(i - 1, 0));

  const handleRemixPanel = async (panelIndex: number) => {
    const panel = comic.panels[panelIndex];
    setRemixingPanel(panelIndex);
    setShowRemixDialog(null);

    try {
      const remixedPanel = await aiService.remixPanel(panel, remixInstructions, {
        heroName: currentProfile?.name,
        heroAttributes: currentProfile?.heroAttributes,
        style: comic.storyInput.style,
        vibe: comic.storyInput.vibe,
        totalPanels: comic.panels.length,
      });

      const updatedPanels = [...comic.panels];
      updatedPanels[panelIndex] = remixedPanel;

      updateComic(comic.id, {
        panels: updatedPanels,
        isRemixed: true,
      });
      setToast({
        type: 'success',
        message: `Panel ${panel.sequence || panelIndex + 1} wurde erfolgreich geremixt!`,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Remix fehlgeschlagen. Bitte versuche es erneut.';
      console.error('Remix error:', error);
      setToast({ type: 'error', message });
    } finally {
      setRemixingPanel(null);
      setRemixInstructions('');
    }
  };

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      await exportComicAsPng(comic);
      setToast({ type: 'success', message: 'Comic als PNG gespeichert!' });
    } catch (error) {
      console.error('Export error:', error);
      setToast({
        type: 'error',
        message: 'PNG-Export fehlgeschlagen. Nutze alternativ die Drucken/PDF-Funktion.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: comic.title,
          text: 'Schau dir meinen VibeTales Comic an!',
          url: window.location.href,
        });
      } catch (error) {
        if ((error as Error)?.name !== 'AbortError') {
          console.error('Share error:', error);
        }
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(window.location.href);
      setToast({ type: 'success', message: 'Link in die Zwischenablage kopiert!' });
    }
  };

  const vibeDef = VIBE_DEFINITIONS[comic.storyInput.vibe];
  const styleDef = VISUAL_STYLES[comic.storyInput.style];

  // Clean width-based zoom prevents panel overlap
  const panelMaxWidthPx = Math.round(920 * zoom);

  return (
    <div className="min-h-[calc(100vh-72px)] bg-dark-bg p-6 md:p-8">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="max-w-6xl mx-auto"
      >
        {/* Toast Feedback */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              role="status"
              className={`mb-6 p-4 rounded-xl border-2 flex items-center gap-3 print:hidden ${
                toast.type === 'success'
                  ? 'bg-green-500/15 border-green-500/50 text-green-200'
                  : 'bg-red-500/15 border-red-500/50 text-red-200'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
              )}
              <span className="text-sm font-medium">{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              aria-label="Zurück"
              className="min-h-[44px] min-w-[44px] p-3 rounded-xl bg-dark-surface border-2 border-dark-border hover:border-dark-muted transition-colors flex items-center justify-center print:hidden"
            >
              <ArrowLeft className="w-5 h-5 text-dark-text" />
            </button>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-dark-text flex items-center gap-2">
                <Sparkles className="w-7 h-7 text-glow-gold" />
                {comic.title || 'Dein Comic'}
              </h1>
              {comic.isRemixed && (
                <p className="text-sm text-glow-purple mt-1">
                  ✨ Remixed Edition
                </p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 md:gap-3 print:hidden">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomIndex <= 0}
              aria-label="Verkleinern"
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-dark-surface border-2 border-dark-border hover:border-dark-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              <ZoomOut className="w-5 h-5 text-dark-text" />
            </button>
            <span className="text-dark-text font-mono text-sm min-w-[48px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomIndex >= ZOOM_LEVELS.length - 1}
              aria-label="Vergrößern"
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-dark-surface border-2 border-dark-border hover:border-dark-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
            >
              <ZoomIn className="w-5 h-5 text-dark-text" />
            </button>

            <div className="w-px h-8 bg-dark-border mx-1 hidden sm:block" />

            <button
              type="button"
              onClick={handleDownload}
              disabled={isExporting}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-dark-surface border-2 border-dark-border hover:border-glow-cyan hover:bg-dark-elevated transition-all flex items-center gap-2 text-sm font-semibold text-dark-text disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'Exportiere...' : 'PNG'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              aria-label="Als PDF drucken"
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-dark-surface border-2 border-dark-border hover:border-glow-purple hover:bg-dark-elevated transition-all flex items-center gap-2 text-sm font-semibold text-dark-text"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">PDF / Drucken</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-glow-cyan to-glow-purple text-white font-semibold text-sm hover:shadow-lg hover:shadow-glow-cyan/30 transition-all flex items-center gap-2"
            >
              <Share2 className="w-4 h-4" />
              Teilen
            </button>
          </div>
        </div>

        {/* Comic Panels (overlap-free width zoom) */}
        <div
          className="space-y-8 mx-auto transition-all duration-300"
          style={{ maxWidth: `${panelMaxWidthPx}px` }}
        >
          {comic.panels.map((panel, index) => {
            const panelNumber = panel.sequence || index + 1;

            return (
              <motion.div
                key={panel.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.12 }}
                className="relative break-inside-avoid"
              >
                {/* Panel Container */}
                <div className="bg-dark-surface border-2 border-dark-border rounded-2xl overflow-hidden shadow-2xl">
                  {/* Panel Image */}
                  <div className="relative aspect-video bg-dark-bg">
                    <img
                      src={panel.imageUrl}
                      alt={`Panel ${panelNumber}: ${panel.caption}`}
                      className="w-full h-full object-cover"
                    />

                    {/* Panel Number Badge */}
                    <div className="absolute top-4 left-4 bg-dark-bg/90 backdrop-blur-sm px-3 py-1 rounded-full border border-glow-cyan">
                      <span className="text-glow-cyan font-bold text-sm">
                        Panel {panelNumber}
                      </span>
                    </div>

                    {/* Remixing Overlay */}
                    {remixingPanel === index && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="absolute inset-0 bg-dark-bg/85 backdrop-blur-sm flex items-center justify-center"
                      >
                        <div className="text-center">
                          <RefreshCw className="w-12 h-12 text-glow-purple animate-spin mx-auto mb-4" />
                          <p className="text-dark-text font-semibold text-lg">
                            Remixing Panel {panelNumber}...
                          </p>
                          <p className="text-dark-muted text-sm mt-2">
                            Die KI erstellt eine neue Version
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </div>

                  {/* Caption + Always-Accessible Touch Remix Bar */}
                  <div className="p-5 md:p-6 bg-dark-elevated border-t-2 border-dark-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-dark-text text-base md:text-lg italic flex-1">
                      {panel.caption ? `„${panel.caption}“` : `Szene ${panelNumber}`}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setShowRemixDialog(showRemixDialog === index ? null : index)
                      }
                      disabled={remixingPanel !== null}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-glow-purple hover:bg-glow-purple/90 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all flex-shrink-0 print:hidden"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Remix Panel
                    </button>
                  </div>
                </div>

                {/* Inline Remix Dialog */}
                <AnimatePresence>
                  {showRemixDialog === index && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="mt-4 bg-dark-surface border-2 border-glow-purple rounded-xl p-6 shadow-2xl print:hidden"
                    >
                      <h3 className="text-lg font-bold text-dark-text mb-3">
                        Wie soll Panel {panelNumber} verändert werden?
                      </h3>
                      <textarea
                        value={remixInstructions}
                        onChange={(e) => setRemixInstructions(e.target.value)}
                        placeholder="Z.B. 'Mach es düsterer', 'Mehr Action', 'Andere Perspektive'..."
                        rows={3}
                        className="w-full bg-dark-bg border-2 border-dark-border rounded-xl p-3 text-dark-text placeholder-dark-muted focus:border-glow-purple focus:outline-none mb-4 resize-none"
                      />
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => setShowRemixDialog(null)}
                          className="flex-1 min-h-[44px] py-2 px-4 rounded-xl bg-dark-bg text-dark-text border-2 border-dark-border hover:border-dark-muted transition-colors font-semibold"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemixPanel(index)}
                          className="flex-1 min-h-[44px] py-2 px-4 rounded-xl bg-glow-purple text-white font-semibold hover:bg-glow-purple/90 transition-colors"
                        >
                          Remix starten
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>

        {/* Metadata Footer */}
        <div className="mt-12 p-6 bg-dark-surface border-2 border-dark-border rounded-2xl">
          <div className="grid grid-cols-3 gap-6 text-center">
            <div>
              <p className="text-dark-muted text-sm mb-1">Vibe</p>
              <p className="text-dark-text font-bold">
                {vibeDef?.emoji} {vibeDef?.name || comic.storyInput.vibe}
              </p>
            </div>
            <div>
              <p className="text-dark-muted text-sm mb-1">Style</p>
              <p className="text-dark-text font-bold">
                {styleDef?.icon} {styleDef?.name || comic.storyInput.style}
              </p>
            </div>
            <div>
              <p className="text-dark-muted text-sm mb-1">Erstellt</p>
              <p className="text-dark-text font-bold">
                {new Date(comic.createdAt).toLocaleDateString('de-DE')}
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
