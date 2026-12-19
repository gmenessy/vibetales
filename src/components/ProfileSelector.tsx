'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { UserCircle, Plus, Sparkles, Trash2, BookOpen } from 'lucide-react';
import type { TweenProfile } from '@/types';
import { useStore } from '@/store/useStore';
import { VISUAL_STYLES } from '@/lib/styles';
import { ProfileCreation } from './ProfileCreation';

export function ProfileSelector() {
  const { profiles, comics, currentProfile, setCurrentProfile, deleteProfile } = useStore();
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSelectProfile = (profile: TweenProfile) => {
    setCurrentProfile(profile);
  };

  if (isCreating) {
    return <ProfileCreation onComplete={() => setIsCreating(false)} />;
  }

  return (
    <div className="min-h-screen bg-dark-bg flex items-center justify-center p-6 md:p-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl w-full"
      >
        {/* Header */}
        <div className="text-center mb-12">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring' }}
            className="inline-block mb-6"
          >
            <Sparkles className="w-16 h-16 text-glow-cyan" />
          </motion.div>
          <h1 className="text-4xl md:text-5xl font-bold text-dark-text mb-4">
            Willkommen bei <span className="text-glow-cyan">VibeTales</span>
          </h1>
          <p className="text-lg md:text-xl text-dark-muted">
            Wähle dein Helden-Profil oder erstelle ein neues
          </p>
        </div>

        {/* Profile Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {profiles.map((profile, index) => {
            const profileComicCount = comics.filter((c) => c.profileId === profile.id).length;
            const styleDef = VISUAL_STYLES[profile.preferredStyle];
            const isConfirming = confirmDeleteId === profile.id;

            return (
              <motion.div
                key={profile.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
                className={`
                  relative p-6 rounded-2xl border-2 transition-all flex flex-col
                  ${
                    currentProfile?.id === profile.id
                      ? 'border-glow-cyan bg-dark-elevated shadow-lg shadow-glow-cyan/20'
                      : 'border-dark-border bg-dark-surface hover:border-dark-muted'
                  }
                `}
              >
                <button
                  type="button"
                  onClick={() => handleSelectProfile(profile)}
                  className="flex-1 text-center w-full"
                >
                  {profile.avatarPreviewUrl ? (
                    <img
                      src={profile.avatarPreviewUrl}
                      alt={profile.name}
                      className="w-24 h-24 rounded-full mx-auto mb-4 object-cover"
                    />
                  ) : (
                    <UserCircle className="w-24 h-24 mx-auto mb-4 text-dark-muted" />
                  )}
                  <h3 className="text-xl font-bold text-dark-text mb-1">
                    {profile.name}
                  </h3>
                  <p className="text-sm text-dark-muted mb-3">
                    {profile.heroAttributes.age} Jahre · {styleDef?.icon} {styleDef?.name}
                  </p>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-dark-bg border border-dark-border text-xs text-dark-muted">
                    <BookOpen className="w-3.5 h-3.5 text-glow-purple" />
                    <span>
                      {profileComicCount} {profileComicCount === 1 ? 'Comic' : 'Comics'}
                    </span>
                  </div>
                </button>

                {/* Delete Controls */}
                <div className="mt-4 pt-3 border-t border-dark-border">
                  {isConfirming ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="flex-1 min-h-[40px] px-2 py-1.5 rounded-lg bg-dark-bg border border-dark-border text-xs font-semibold text-dark-text"
                      >
                        Abbrechen
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteProfile(profile.id);
                          setConfirmDeleteId(null);
                        }}
                        className="flex-1 min-h-[40px] px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
                      >
                        Löschen
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(profile.id)}
                      aria-label={`Profil ${profile.name} löschen`}
                      className="w-full min-h-[40px] py-1.5 rounded-lg text-xs text-dark-muted hover:text-red-400 hover:bg-dark-bg transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Profil entfernen
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}

          {/* Create New Profile Button */}
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: profiles.length * 0.08 }}
            onClick={() => setIsCreating(true)}
            className="
              p-6 rounded-2xl border-2 border-dashed border-dark-border
              bg-dark-surface hover:border-glow-purple hover:bg-dark-elevated
              transition-all group flex flex-col items-center justify-center min-h-[240px]
            "
          >
            <Plus className="w-20 h-20 mb-4 text-dark-muted group-hover:text-glow-purple transition-colors" />
            <h3 className="text-xl font-bold text-dark-text">Neuer Held</h3>
            <p className="text-sm text-dark-muted mt-2">Erstelle dein Profil</p>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
