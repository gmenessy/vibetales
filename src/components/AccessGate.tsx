'use client';

import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Lock, Sparkles, User, ArrowRight } from 'lucide-react';
import type { SessionInfo } from '@/lib/auth';
import type { BudgetSummary } from '@/lib/budget';

interface AccessGateProps {
  onAuthenticated: (session: SessionInfo, budget: BudgetSummary | null) => void;
}

export function AccessGate({ onAuthenticated }: AccessGateProps) {
  const [displayName, setDisplayName] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: displayName.trim(),
          accessCode,
        }),
      });

      const data = (await response.json()) as {
        session?: SessionInfo;
        budget?: BudgetSummary | null;
        error?: string;
      };

      if (!response.ok || !data.session?.authenticated) {
        setError(data.error || 'Anmeldung fehlgeschlagen.');
        return;
      }

      onAuthenticated(data.session, data.budget || null);
    } catch {
      setError('Verbindung zum Server fehlgeschlagen. Bitte versuche es erneut.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-dark-surface border-2 border-dark-border rounded-2xl p-8 shadow-2xl"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-dark-elevated border-2 border-glow-cyan/50 mb-4">
            <Sparkles className="w-8 h-8 text-glow-cyan" />
          </div>
          <h1 className="text-3xl font-bold text-dark-text mb-2">
            VibeTales <span className="text-glow-cyan">Freundeskreis</span>
          </h1>
          <p className="text-sm text-dark-muted">
            Gib deinen Namen und den Einladungscode ein, um loszulegen.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-dark-text mb-2">
              Dein Name / Familienname
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="z. B. Familie Müller oder Alex"
                required
                minLength={2}
                className="w-full pl-11 pr-4 py-3 bg-dark-bg border-2 border-dark-border rounded-xl text-dark-text placeholder-dark-muted focus:border-glow-cyan focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-dark-text mb-2">
              Einladungscode
            </label>
            <div className="relative">
              <Lock className="w-5 h-5 text-dark-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full pl-11 pr-4 py-3 bg-dark-bg border-2 border-dark-border rounded-xl text-dark-text placeholder-dark-muted focus:border-glow-cyan focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-500/15 border border-red-500/50 text-sm text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || displayName.trim().length < 2 || !accessCode}
            className="w-full min-h-[52px] py-3.5 rounded-xl bg-gradient-to-r from-glow-cyan to-glow-purple text-white font-bold flex items-center justify-center gap-2 hover:shadow-lg hover:shadow-glow-cyan/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>{isSubmitting ? 'Prüfe Zugang...' : 'Eintreten'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </form>
      </motion.div>
    </div>
  );
}
