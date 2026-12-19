import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TweenProfile, Comic, GenerationStatus } from '@/types';

interface StoreState {
  // Hydration state for Next.js SSR safety
  _hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;

  // Profile management
  profiles: TweenProfile[];
  currentProfile: TweenProfile | null;
  addProfile: (profile: TweenProfile) => void;
  updateProfile: (id: string, updates: Partial<TweenProfile>) => void;
  deleteProfile: (id: string) => void;
  setCurrentProfile: (profile: TweenProfile | null) => void;

  // Comic management
  comics: Comic[];
  currentComic: Comic | null;
  addComic: (comic: Comic) => void;
  updateComic: (id: string, updates: Partial<Comic>) => void;
  deleteComic: (id: string) => void;
  setCurrentComic: (comic: Comic | null) => void;

  // Generation status
  generationStatus: GenerationStatus | null;
  setGenerationStatus: (status: GenerationStatus | null) => void;
  isGenerating: boolean;
  setIsGenerating: (isGenerating: boolean) => void;

  // Reset
  reset: () => void;
}

const initialState = {
  _hasHydrated: false,
  profiles: [] as TweenProfile[],
  currentProfile: null as TweenProfile | null,
  comics: [] as Comic[],
  currentComic: null as Comic | null,
  generationStatus: null as GenerationStatus | null,
  isGenerating: false,
};

export const useStore = create<StoreState>()(
  persist(
    (set) => ({
      ...initialState,

      setHasHydrated: (hydrated) => set({ _hasHydrated: hydrated }),

      addProfile: (profile) =>
        set((state) => ({
          profiles: [...state.profiles, profile],
        })),

      updateProfile: (id, updates) =>
        set((state) => ({
          profiles: state.profiles.map((p) =>
            p.id === id ? { ...p, ...updates, updatedAt: new Date() } : p
          ),
          currentProfile:
            state.currentProfile?.id === id
              ? { ...state.currentProfile, ...updates, updatedAt: new Date() }
              : state.currentProfile,
        })),

      deleteProfile: (id) =>
        set((state) => {
          const remainingProfiles = state.profiles.filter((p) => p.id !== id);
          const remainingComics = state.comics.filter((c) => c.profileId !== id);
          const isCurrentDeleted = state.currentProfile?.id === id;
          const isCurrentComicDeleted = state.currentComic?.profileId === id;

          return {
            profiles: remainingProfiles,
            comics: remainingComics,
            currentProfile: isCurrentDeleted ? null : state.currentProfile,
            currentComic: isCurrentComicDeleted ? null : state.currentComic,
          };
        }),

      setCurrentProfile: (profile) =>
        set({
          currentProfile: profile,
          currentComic: null,
        }),

      addComic: (comic) =>
        set((state) => ({
          comics: [comic, ...state.comics],
        })),

      updateComic: (id, updates) =>
        set((state) => ({
          comics: state.comics.map((c) =>
            c.id === id ? { ...c, ...updates } : c
          ),
          currentComic:
            state.currentComic?.id === id
              ? { ...state.currentComic, ...updates }
              : state.currentComic,
        })),

      deleteComic: (id) =>
        set((state) => ({
          comics: state.comics.filter((c) => c.id !== id),
          currentComic: state.currentComic?.id === id ? null : state.currentComic,
        })),

      setCurrentComic: (comic) => set({ currentComic: comic }),

      setGenerationStatus: (status) => set({ generationStatus: status }),

      setIsGenerating: (isGenerating) => set({ isGenerating }),

      reset: () =>
        set({
          ...initialState,
          _hasHydrated: true,
        }),
    }),
    {
      name: 'vibetales-storage',
      partialize: (state) => ({
        profiles: state.profiles,
        currentProfile: state.currentProfile,
        comics: state.comics,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
