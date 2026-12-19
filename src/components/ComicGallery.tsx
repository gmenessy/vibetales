'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Plus, Trash2, Sparkles, Calendar, Layers } from 'lucide-react';
import type { Comic } from '@/types';
import { VIBE_DEFINITIONS, VISUAL_STYLES } from '@/lib/styles';

interface ComicGalleryProps {
  heroName: string;
  comics: Comic[];
  onSelectComic: (comic: Comic) => void;
  onDeleteComic: (id: string) => void;
  onCreateNew: () => void;
}

export function ComicGallery({
  heroName,
  comics,
  onSelectComic,
  onDeleteComic,
  onCreateNew,
}: ComicGalleryProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="min-h-[calc(100vh-72px)] bg-dark-bg p-6 md:p-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-6xl mx-auto"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-dark-text flex items-center gap-3">
              <BookOpen className="w-8 h-8 text-glow-purple" />
              <span>{heroName}s Comic-Sammlung</span>
            </h1>
            <p className="text-dark-muted mt-1">
              {comics.length === 0
                ? 'Hier erscheinen alle deine erstellten Abenteuer'
                : `${comics.length} ${comics.length === 1 ? 'Abenteuer' : 'Abenteuer'} gespeichert`}
            </p>
          </div>

          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-glow-cyan to-glow-purple text-white font-bold flex items-center gap-2 hover:shadow-lg hover:shadow-glow-cyan/30 transition-all"
          >
            <Plus className="w-5 h-5" />
            Neues Abenteuer
          </button>
        </div>

        {comics.length === 0 ? (
          <div className="bg-dark-surface border-2 border-dashed border-dark-border rounded-2xl p-12 text-center">
            <Sparkles className="w-14 h-14 text-glow-cyan mx-auto mb-4 opacity-80" />
            <h2 className="text-2xl font-bold text-dark-text mb-2">
              Noch keine Comics erstellt
            </h2>
            <p className="text-dark-muted max-w-md mx-auto mb-6">
              Erzähl deine erste Story und verwandle deinen Tag in einen epischen Comic!
            </p>
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-glow-cyan text-dark-bg font-bold hover:bg-glow-cyan/90 transition-all"
            >
              Erste Story starten
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {comics.map((comic, index) => {
              const firstPanel = comic.panels[0];
              const vibeDef = VIBE_DEFINITIONS[comic.storyInput.vibe];
              const styleDef = VISUAL_STYLES[comic.storyInput.style];
              const isConfirming = confirmDeleteId === comic.id;

              return (
                <motion.div
                  key={comic.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="bg-dark-surface border-2 border-dark-border rounded-2xl overflow-hidden flex flex-col hover:border-glow-purple/70 transition-all shadow-lg"
                >
                  {/* Thumbnail */}
                  <button
                    type="button"
                    onClick={() => onSelectComic(comic)}
                    className="relative aspect-video w-full bg-dark-bg overflow-hidden text-left group"
                  >
                    {firstPanel ? (
                      <img
                        src={firstPanel.imageUrl}
                        alt={comic.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-dark-muted">
                        Keine Vorschau
                      </div>
                    )}
                    {comic.isRemixed && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-xs font-bold bg-glow-purple/90 text-white">
                        ✨ Remixed
                      </span>
                    )}
                  </button>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col">
                    <h3 className="text-lg font-bold text-dark-text mb-2 line-clamp-1">
                      {comic.title}
                    </h3>
                    <p className="text-sm text-dark-muted line-clamp-2 mb-4 flex-1">
                      {comic.storyInput.storyText}
                    </p>

                    <div className="flex flex-wrap gap-2 mb-4 text-xs">
                      <span
                        className="px-2.5 py-1 rounded-full bg-dark-elevated border border-dark-border font-semibold"
                        style={{ color: vibeDef?.color }}
                      >
                        {vibeDef?.emoji} {vibeDef?.name || comic.storyInput.vibe}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-dark-elevated border border-dark-border text-dark-text">
                        {styleDef?.icon} {styleDef?.name || comic.storyInput.style}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-dark-muted mb-4">
                      <span className="flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5" />
                        {comic.panels.length} Panels
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(comic.createdAt).toLocaleDateString('de-DE')}
                      </span>
                    </div>

                    {isConfirming ? (
                      <div className="flex items-center gap-2 pt-2 border-t border-dark-border">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-dark-bg border border-dark-border text-dark-text text-sm font-semibold hover:border-dark-muted"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteComic(comic.id);
                            setConfirmDeleteId(null);
                          }}
                          className="flex-1 min-h-[44px] py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
                        >
                          Löschen
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-2 border-t border-dark-border">
                        <button
                          type="button"
                          onClick={() => onSelectComic(comic)}
                          className="flex-1 min-h-[44px] py-2 px-4 rounded-xl bg-dark-elevated hover:bg-glow-cyan hover:text-dark-bg text-dark-text font-semibold text-sm transition-colors"
                        >
                          Comic öffnen
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(comic.id)}
                          aria-label={`Comic ${comic.title} löschen`}
                          className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-dark-bg border border-dark-border text-dark-muted hover:text-red-400 hover:border-red-500/50 transition-colors flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
