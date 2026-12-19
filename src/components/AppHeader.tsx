'use client';

import { Sparkles, BookOpen, PenTool, Users, Wallet, LogOut } from 'lucide-react';
import type { TweenProfile } from '@/types';
import type { BudgetSummary } from '@/lib/budget';
import { VISUAL_STYLES } from '@/lib/styles';

export type NavTab = 'story-input' | 'gallery';

interface AppHeaderProps {
  profile: TweenProfile;
  activeTab: NavTab | 'comic-view';
  comicCount: number;
  budget?: BudgetSummary | null;
  gateEnabled?: boolean;
  onNavigate: (tab: NavTab) => void;
  onSwitchProfile: () => void;
  onLogout?: () => void;
}

function formatEur(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export function AppHeader({
  profile,
  activeTab,
  comicCount,
  budget,
  gateEnabled,
  onNavigate,
  onSwitchProfile,
  onLogout,
}: AppHeaderProps) {
  const styleDef = VISUAL_STYLES[profile.preferredStyle];

  return (
    <header className="sticky top-0 z-30 bg-dark-surface/90 backdrop-blur-md border-b-2 border-dark-border print:hidden">
      <div className="max-w-6xl mx-auto px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand + Active Hero + Yearly Budget Pill */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-glow-cyan" />
            <span className="font-bold text-lg text-dark-text tracking-tight">
              VibeTales
            </span>
          </div>
          <span className="text-dark-border hidden sm:inline">|</span>
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-dark-elevated border border-dark-border text-sm">
            <span aria-hidden="true">{styleDef?.icon || '🦸'}</span>
            <span className="font-semibold text-dark-text">{profile.name}</span>
          </div>

          {budget && (
            <div
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-dark-bg border border-dark-border text-xs font-mono text-dark-muted"
              title={`Dein Jahresbudget ${budget.year}: ${formatEur(budget.userRemainingEur)} € von ${formatEur(budget.userLimitEur)} € übrig · Gemeinsamer Pool: ${formatEur(budget.globalRemainingEur)} € von ${formatEur(budget.globalLimitEur)} €`}
            >
              <Wallet className="w-3.5 h-3.5 text-glow-gold" />
              <span className="text-dark-text font-semibold">
                {formatEur(budget.userRemainingEur)} €
              </span>
              <span className="hidden md:inline">
                / {formatEur(budget.userLimitEur)} €
              </span>
            </div>
          )}
        </div>

        {/* Navigation Actions */}
        <nav className="flex items-center gap-2" aria-label="Hauptnavigation">
          <button
            type="button"
            onClick={() => onNavigate('story-input')}
            className={`min-h-[44px] px-4 py-2 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all border-2 ${
              activeTab === 'story-input'
                ? 'bg-glow-cyan/15 border-glow-cyan text-glow-cyan'
                : 'bg-dark-bg border-dark-border text-dark-text hover:border-dark-muted'
            }`}
          >
            <PenTool className="w-4 h-4" />
            <span>Neue Story</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className={`min-h-[44px] px-4 py-2 rounded-xl font-semibold text-sm flex items-center gap-2 transition-all border-2 ${
              activeTab === 'gallery'
                ? 'bg-glow-purple/15 border-glow-purple text-glow-purple'
                : 'bg-dark-bg border-dark-border text-dark-text hover:border-dark-muted'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Meine Comics</span>
            {comicCount > 0 && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-dark-elevated text-dark-text border border-dark-border">
                {comicCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onSwitchProfile}
            className="min-h-[44px] px-3 py-2 rounded-xl font-semibold text-sm flex items-center gap-2 bg-dark-bg border-2 border-dark-border text-dark-muted hover:text-dark-text hover:border-dark-muted transition-all"
            title="Helden-Profil wechseln"
            aria-label="Helden-Profil wechseln"
          >
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline">Held wechseln</span>
          </button>

          {gateEnabled && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl bg-dark-bg border-2 border-dark-border text-dark-muted hover:text-red-400 hover:border-red-500/50 transition-all flex items-center justify-center"
              title="Abmelden"
              aria-label="Abmelden"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
