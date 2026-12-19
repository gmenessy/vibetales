import { describe, it, expect, beforeEach } from 'vitest';
import { useStore } from '@/store/useStore';
import type { TweenProfile, Comic } from '@/types';

const mockProfile: TweenProfile = {
  id: 'profile-1',
  name: 'Luna',
  heroAttributes: {
    age: 10,
    hairColor: 'schwarz',
    hairStyle: 'lang',
    eyeColor: 'braun',
    skinTone: 'hell',
    hasGlasses: false,
  },
  preferredStyle: 'anime',
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockComic: Comic = {
  id: 'comic-1',
  profileId: 'profile-1',
  title: 'Lunas Abenteuer',
  panels: [
    {
      id: 'panel-1',
      imageUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E',
      caption: 'Erste Szene',
      sequence: 1,
    },
  ],
  storyInput: {
    profileId: 'profile-1',
    storyText: 'Erste Szene einer tollen Geschichte.',
    vibe: 'epic',
    style: 'anime',
  },
  createdAt: new Date(),
  isRemixed: false,
};

describe('useStore', () => {
  beforeEach(() => {
    useStore.getState().reset();
  });

  it('adds and deletes profiles along with their comics', () => {
    const store = useStore.getState();
    store.addProfile(mockProfile);
    store.setCurrentProfile(mockProfile);
    store.addComic(mockComic);
    store.setCurrentComic(mockComic);

    expect(useStore.getState().profiles).toHaveLength(1);
    expect(useStore.getState().comics).toHaveLength(1);

    useStore.getState().deleteProfile('profile-1');

    expect(useStore.getState().profiles).toHaveLength(0);
    expect(useStore.getState().comics).toHaveLength(0);
    expect(useStore.getState().currentProfile).toBeNull();
    expect(useStore.getState().currentComic).toBeNull();
  });

  it('deletes a single comic and clears currentComic if active', () => {
    const store = useStore.getState();
    store.addProfile(mockProfile);
    store.addComic(mockComic);
    store.setCurrentComic(mockComic);

    useStore.getState().deleteComic('comic-1');

    expect(useStore.getState().comics).toHaveLength(0);
    expect(useStore.getState().currentComic).toBeNull();
  });
});
