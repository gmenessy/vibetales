'use client';

import { useState, useEffect, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AlertCircle, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { ProfileSelector } from '@/components/ProfileSelector';
import { StoryInputModule } from '@/components/StoryInputModule';
import { TechLoader } from '@/components/TechLoader';
import { ComicViewer } from '@/components/ComicViewer';
import { ComicGallery } from '@/components/ComicGallery';
import { AppHeader, type NavTab } from '@/components/AppHeader';
import { aiService } from '@/lib/aiService';
import type { StoryInput, Comic } from '@/types';

type AppScreen = 'profile-select' | 'story-input' | 'gallery' | 'generating' | 'comic-view';

export default function Home() {
  const {
    _hasHydrated,
    currentProfile,
    setCurrentProfile,
    comics,
    deleteComic,
    generationStatus,
    setGenerationStatus,
    isGenerating,
    setIsGenerating,
    currentComic,
    setCurrentComic,
    addComic,
  } = useStore();

  const [activeTab, setActiveTab] = useState<NavTab>('story-input');
  const [generationError, setGenerationError] = useState<string | null>(null);

  const profileComics = useMemo(
    () => (currentProfile ? comics.filter((c) => c.profileId === currentProfile.id) : []),
    [comics, currentProfile]
  );

  // Derive current screen cleanly from store & navigation state
  const screen: AppScreen = !currentProfile
    ? 'profile-select'
    : isGenerating
    ? 'generating'
    : currentComic
    ? 'comic-view'
    : activeTab;

  // Clear error when switching profiles
  useEffect(() => {
    setGenerationError(null);
  }, [currentProfile?.id]);

  const handleStorySubmit = async (input: StoryInput) => {
    if (!currentProfile) return;

    setGenerationError(null);
    setIsGenerating(true);
    setCurrentComic(null);

    try {
      const result = await aiService.generateComic(
        input,
        currentProfile.heroAttributes,
        currentProfile.name,
        (status) => {
          setGenerationStatus(status);
        },
        currentProfile.avatarPreviewUrl
      );

      const newComic: Comic = {
        id: `comic-${Date.now()}`,
        profileId: currentProfile.id,
        title: result.title || `${currentProfile.name}s Abenteuer`,
        panels: result.panels,
        storyInput: input,
        createdAt: new Date(),
        isRemixed: false,
      };

      addComic(newComic);
      setCurrentComic(newComic);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Ein Fehler ist aufgetreten. Bitte versuche es erneut.';
      console.error('Comic generation error:', error);
      setGenerationError(message);
      setGenerationStatus({
        phase: 'error',
        message,
        progress: 0,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleNavigate = (tab: NavTab) => {
    setCurrentComic(null);
    setGenerationStatus(null);
    setGenerationError(null);
    setActiveTab(tab);
  };

  const handleSwitchProfile = () => {
    setCurrentComic(null);
    setGenerationStatus(null);
    setGenerationError(null);
    setCurrentProfile(null);
  };

  const handleBackFromViewer = () => {
    setCurrentComic(null);
    setGenerationStatus(null);
  };

  // Prevent SSR/localStorage hydration mismatch flicker
  if (!_hasHydrated) {
    return (
      <main className="min-h-screen bg-dark-bg flex items-center justify-center">
        <div className="text-dark-muted font-mono text-sm animate-pulse">
          Lade VibeTales...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-dark-bg">
      {currentProfile && screen !== 'generating' && (
        <AppHeader
          profile={currentProfile}
          activeTab={screen === 'comic-view' ? 'comic-view' : activeTab}
          comicCount={profileComics.length}
          onNavigate={handleNavigate}
          onSwitchProfile={handleSwitchProfile}
        />
      )}

      {/* Visible Error Banner when generation fails */}
      {generationError && screen !== 'generating' && (
        <div className="max-w-4xl mx-auto px-6 pt-6 print:hidden">
          <div
            role="alert"
            className="bg-red-500/15 border-2 border-red-500/60 rounded-xl p-4 flex items-start gap-3 text-red-200"
          >
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1 text-sm">
              <p className="font-bold text-red-300 mb-0.5">
                Comic-Erstellung fehlgeschlagen
              </p>
              <p>{generationError}</p>
            </div>
            <button
              type="button"
              onClick={() => setGenerationError(null)}
              aria-label="Fehlermeldung schließen"
              className="p-1 rounded-lg hover:bg-red-500/20 text-red-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {screen === 'profile-select' && (
          <ProfileSelector key="profile-select" />
        )}

        {screen === 'story-input' && (
          <StoryInputModule
            key="story-input"
            onSubmit={handleStorySubmit}
          />
        )}

        {screen === 'gallery' && currentProfile && (
          <ComicGallery
            key="gallery"
            heroName={currentProfile.name}
            comics={profileComics}
            onSelectComic={(comic) => setCurrentComic(comic)}
            onDeleteComic={deleteComic}
            onCreateNew={() => handleNavigate('story-input')}
          />
        )}

        {screen === 'generating' && generationStatus && (
          <TechLoader key="generating" status={generationStatus} />
        )}

        {screen === 'comic-view' && currentComic && (
          <ComicViewer
            key="comic-view"
            comic={currentComic}
            onBack={handleBackFromViewer}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
