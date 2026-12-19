'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AlertCircle, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { ProfileSelector } from '@/components/ProfileSelector';
import { StoryInputModule } from '@/components/StoryInputModule';
import { TechLoader } from '@/components/TechLoader';
import { ComicViewer } from '@/components/ComicViewer';
import { ComicGallery } from '@/components/ComicGallery';
import { AppHeader, type NavTab } from '@/components/AppHeader';
import { AccessGate } from '@/components/AccessGate';
import { aiService } from '@/lib/aiService';
import type { SessionInfo } from '@/lib/auth';
import type { BudgetSummary } from '@/lib/budget';
import type { StoryInput, Comic, TweenProfile } from '@/types';

type AppScreen = 'profile-select' | 'story-input' | 'gallery' | 'generating' | 'comic-view';

export default function Home() {
  const {
    _hasHydrated,
    hydrateFromServer,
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
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const loadServerData = useCallback(async () => {
    try {
      const [profilesRes, comicsRes] = await Promise.all([
        fetch('/api/profiles'),
        fetch('/api/comics'),
      ]);

      if (profilesRes.ok && comicsRes.ok) {
        const profilesData = (await profilesRes.json()) as { profiles?: TweenProfile[] };
        const comicsData = (await comicsRes.json()) as { comics?: Comic[] };
        hydrateFromServer(profilesData.profiles || [], comicsData.comics || []);
      }
    } catch (error) {
      console.warn('Could not load server data:', error);
    }
  }, [hydrateFromServer]);

  const refreshBudget = useCallback(async () => {
    try {
      const res = await fetch('/api/budget');
      if (res.ok) {
        const data = (await res.json()) as { budget?: BudgetSummary };
        if (data.budget) setBudget(data.budget);
      }
    } catch {
      // Non-critical
    }
  }, []);

  // Check friends-circle session & load persisted profiles/comics on mount
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await fetch('/api/auth/session');
        if (res.ok && active) {
          const data = (await res.json()) as {
            session: SessionInfo;
            budget: BudgetSummary | null;
          };
          setSession(data.session);
          setBudget(data.budget);
          if (data.session.authenticated) {
            await loadServerData();
          }
        }
      } catch (error) {
        console.warn('Session check failed:', error);
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [loadServerData]);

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
      void refreshBudget();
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

  const handleLogout = async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
    setCurrentComic(null);
    setCurrentProfile(null);
    setBudget(null);
    setSession({
      authenticated: false,
      gateEnabled: true,
      userId: '',
      displayName: '',
    });
  };

  const handleBackFromViewer = () => {
    setCurrentComic(null);
    setGenerationStatus(null);
    void refreshBudget();
  };

  // Prevent SSR/localStorage hydration mismatch flicker
  if (!_hasHydrated || authLoading) {
    return (
      <main className="min-h-screen bg-dark-bg flex items-center justify-center">
        <div className="text-dark-muted font-mono text-sm animate-pulse">
          Lade VibeTales...
        </div>
      </main>
    );
  }

  // Friends-circle Access Gate when ACCESS_CODE is enabled
  if (session && !session.authenticated) {
    return (
      <AccessGate
        onAuthenticated={async (nextSession, nextBudget) => {
          setSession(nextSession);
          setBudget(nextBudget);
          await loadServerData();
        }}
      />
    );
  }

  return (
    <main className="min-h-screen bg-dark-bg">
      {currentProfile && screen !== 'generating' && (
        <AppHeader
          profile={currentProfile}
          activeTab={screen === 'comic-view' ? 'comic-view' : activeTab}
          comicCount={profileComics.length}
          budget={budget}
          gateEnabled={session?.gateEnabled}
          onNavigate={handleNavigate}
          onSwitchProfile={handleSwitchProfile}
          onLogout={handleLogout}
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
