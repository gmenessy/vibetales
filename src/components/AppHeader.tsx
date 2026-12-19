'use client';

import { useState } from 'react';
import { Sparkles, BookOpen, PenTool, Users, Wallet, LogOut, ShieldCheck, X } from 'lucide-react';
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
  const [showInfoModal, setShowInfoModal] = useState(false);

  const userPct = budget && budget.userLimitEur > 0
    ? Math.min(100, Math.round((budget.userSpentEur / budget.userLimitEur) * 100))
    : 0;
  const globalPct = budget && budget.globalLimitEur > 0
    ? Math.min(100, Math.round((budget.globalSpentEur / budget.globalLimitEur) * 100))
    : 0;

  return (
    <>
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
              <button
                type="button"
                onClick={() => setShowInfoModal(true)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-dark-bg border border-dark-border hover:border-glow-gold/70 text-xs font-mono text-dark-muted transition-colors"
                title="Budget- & Datenschutz-Übersicht öffnen"
              >
                <Wallet className="w-3.5 h-3.5 text-glow-gold" />
                <span className="text-dark-text font-semibold">
                  {formatEur(budget.userRemainingEur)} €
                </span>
                <span className="hidden md:inline">
                  / {formatEur(budget.userLimitEur)} €
                </span>
              </button>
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

      {/* Budget & Datenschutz-Info Modal */}
      {showInfoModal && budget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Budget und Datenschutz"
        >
          <div className="max-w-lg w-full bg-dark-surface border-2 border-dark-border rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-dark-text flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-glow-cyan" />
                Budget &amp; Datenschutz ({budget.year})
              </h2>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                aria-label="Dialog schließen"
                className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-dark-elevated flex items-center justify-center text-dark-muted hover:text-dark-text"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-dark-bg border border-dark-border rounded-xl p-4">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="text-dark-muted">Dein persönliches Jahresbudget</span>
                  <span className="font-mono font-bold text-dark-text">
                    {formatEur(budget.userRemainingEur)} € / {formatEur(budget.userLimitEur)} € übrig
                  </span>
                </div>
                <div className="h-2.5 bg-dark-surface rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-glow-cyan to-glow-purple rounded-full"
                    style={{ width: `${userPct}%` }}
                  />
                </div>
              </div>

              <div className="bg-dark-bg border border-dark-border rounded-xl p-4">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="text-dark-muted">Gemeinsamer Freundeskreis-Pool</span>
                  <span className="font-mono font-bold text-dark-text">
                    {formatEur(budget.globalRemainingEur)} € / {formatEur(budget.globalLimitEur)} € übrig
                  </span>
                </div>
                <div className="h-2.5 bg-dark-surface rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-glow-gold to-vibe-epic rounded-full"
                    style={{ width: `${globalPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-dark-muted space-y-2 leading-relaxed border-t border-dark-border pt-4">
              <p>
                <strong className="text-dark-text">Datenschutz &amp; Jugendschutz (DSGVO):</strong>{' '}
                VibeTales ist privat für unseren Freundeskreis (begleitete Nutzung mit Eltern).
                Profile und Comics werden auf unserem eigenen Server gespeichert und können jederzeit
                mit einem Klick vollständig gelöscht werden.
              </p>
              <p>
                Geschichten durchlaufen vor der KI-Generierung einen automatischen Jugendschutz-Filter
                (8–13 Jahre). Es gibt keine Werbung und kein Tracking.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowInfoModal(false)}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-dark-elevated hover:bg-dark-border text-dark-text font-semibold text-sm transition-colors"
            >
              Schließen
            </button>
          </div>
        </div>
      )}
    </>
  );
}
