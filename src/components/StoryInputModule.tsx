'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  MicOff,
  Sparkles,
  Settings,
  Zap,
  Send,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import type { VibeType, VisualStyle, StoryInput, StorySpark } from '@/types';
import { useStore } from '@/store/useStore';
import { getRandomSpark } from '@/lib/storySparks';
import { VISUAL_STYLES, VIBE_DEFINITIONS } from '@/lib/styles';
import { MIN_STORY_LENGTH, MAX_STORY_LENGTH } from '@/lib/contentSafety';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface StoryInputModuleProps {
  onSubmit: (input: StoryInput) => void;
}

export function StoryInputModule({ onSubmit }: StoryInputModuleProps) {
  const { currentProfile } = useStore();
  const [storyText, setStoryText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [vibe, setVibe] = useState<VibeType>('epic');
  const [style, setStyle] = useState<VisualStyle>(
    currentProfile?.preferredStyle || 'anime'
  );
  const [directorNotes, setDirectorNotes] = useState('');
  const [showDirectorNotes, setShowDirectorNotes] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [currentSpark, setCurrentSpark] = useState<StorySpark | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Sync preferred style when profile changes
  useEffect(() => {
    if (currentProfile?.preferredStyle) {
      setStyle(currentProfile.preferredStyle);
    }
  }, [currentProfile?.preferredStyle]);

  // Clean up speech recognition & audio recorder on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current = null;
      }
    };
  }, []);

  const handleStorySpark = () => {
    const spark = getRandomSpark(currentProfile?.heroAttributes.age, currentSpark?.id);
    setCurrentSpark(spark);
  };

  const handleStartServerRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (audioBlob.size === 0) return;

        setIsTranscribing(true);
        try {
          const formData = new FormData();
          formData.append('audio', audioBlob, 'story.webm');
          const resp = await fetch('/api/transcribe', {
            method: 'POST',
            body: formData,
          });
          const data = (await resp.json()) as { text?: string; error?: string };
          if (!resp.ok || !data.text) {
            setVoiceMessage(data.error || 'Transkription fehlgeschlagen.');
          } else {
            setStoryText((prev) =>
              prev.trim() ? `${prev.trim()} ${data.text!.trim()}` : data.text!.trim()
            );
          }
        } catch {
          setVoiceMessage('Sprachaufnahme konnte nicht transkribiert werden.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setVoiceMessage(
        'Mikrofon-Zugriff wurde blockiert. Bitte erlaube das Mikrofon in den Browser-Einstellungen.'
      );
    }
  };

  const handleStartRecording = () => {
    setVoiceMessage(null);
    const SpeechRecognitionCtor = getSpeechRecognitionCtor();

    if (!SpeechRecognitionCtor) {
      if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
        void handleStartServerRecording();
        return;
      }
      setVoiceMessage(
        'Spracherkennung wird in diesem Browser leider nicht unterstützt. Tippe deine Story einfach direkt ins Textfeld!'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'de-DE';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalText += transcript;
          } else {
            interimText += transcript;
          }
        }

        if (finalText.trim()) {
          setStoryText((prev) =>
            prev.trim() ? `${prev.trim()} ${finalText.trim()}` : finalText.trim()
          );
        }
        setInterimTranscript(interimText);
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceMessage(
            'Mikrofon-Zugriff wurde blockiert. Bitte erlaube das Mikrofon in den Browser-Einstellungen.'
          );
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceMessage(`Spracherkennung unterbrochen (${event.error}). Bitte versuche es erneut.`);
        }
        setIsRecording(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        setIsRecording(false);
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setVoiceMessage('Spracherkennung konnte nicht gestartet werden.');
      setIsRecording(false);
    }
  };

  const handleStopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
    setInterimTranscript('');
  };

  const trimmedLength = storyText.trim().length;
  const canSubmit = trimmedLength >= MIN_STORY_LENGTH && Boolean(currentProfile);

  const handleSubmit = () => {
    if (!currentProfile || !canSubmit) return;

    if (isRecording) {
      handleStopRecording();
    }

    const input: StoryInput = {
      profileId: currentProfile.id,
      storyText: storyText.trim(),
      vibe,
      style,
      directorNotes: directorNotes.trim() || undefined,
      sparkUsed: currentSpark?.id,
    };

    onSubmit(input);
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-dark-bg p-6 md:p-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl mx-auto"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-dark-text mb-2">
            Erzähl deine Story, <span className="text-glow-cyan">{currentProfile?.name}</span>
          </h1>
          <p className="text-dark-muted">
            Verwandle deinen Tag in ein episches Comic-Abenteuer
          </p>
        </div>

        {/* Story Spark */}
        <motion.div
          initial={{ scale: 0.98 }}
          animate={{ scale: 1 }}
          className="mb-6"
        >
          <AnimatePresence mode="wait">
            {currentSpark ? (
              <motion.div
                key={currentSpark.id}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="bg-gradient-to-r from-vibe-epic/20 to-vibe-mysterious/20 border-2 border-vibe-epic/50 rounded-xl p-6 mb-4"
              >
                <div className="flex items-start gap-4">
                  <Sparkles className="w-6 h-6 text-vibe-epic flex-shrink-0 mt-1" />
                  <div className="flex-1">
                    <h3 className="text-sm uppercase tracking-wider font-bold text-vibe-epic mb-1">
                      Story Spark
                    </h3>
                    <p className="text-dark-text text-lg font-medium">{currentSpark.question}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleStorySpark}
                      aria-label="Nächsten Story Spark anzeigen"
                      title="Nächster Spark"
                      className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-dark-bg/60 hover:bg-dark-bg text-dark-text transition-colors flex items-center justify-center"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentSpark(null)}
                      aria-label="Story Spark schließen"
                      className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-dark-bg/60 hover:bg-dark-bg text-dark-muted hover:text-dark-text transition-colors text-xl leading-none"
                    >
                      ×
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.button
                type="button"
                key="spark-button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={handleStorySpark}
                className="w-full min-h-[56px] bg-dark-surface border-2 border-dark-border rounded-xl p-5 hover:border-vibe-epic hover:bg-dark-elevated transition-all group"
              >
                <div className="flex items-center justify-center gap-3">
                  <Sparkles className="w-6 h-6 text-dark-muted group-hover:text-vibe-epic transition-colors" />
                  <span className="text-base md:text-lg font-semibold text-dark-text">
                    Brauchst du Inspiration? Klick für einen Story Spark!
                  </span>
                </div>
              </motion.button>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Main Input Area */}
        <div className="bg-dark-surface border-2 border-dark-border rounded-2xl p-6 mb-6">
          {/* Voice Recording */}
          <div className="flex items-center gap-4 mb-4">
            <button
              type="button"
              onClick={isRecording ? handleStopRecording : handleStartRecording}
              disabled={isTranscribing}
              aria-label={isRecording ? 'Sprachaufnahme stoppen' : 'Sprachaufnahme starten'}
              className={`
                min-w-[56px] min-h-[56px] p-4 rounded-full transition-all flex items-center justify-center disabled:opacity-50
                ${
                  isRecording
                    ? 'bg-red-500 hover:bg-red-600 animate-pulse'
                    : 'bg-glow-cyan hover:bg-glow-cyan/90'
                }
              `}
            >
              {isRecording ? (
                <MicOff className="w-6 h-6 text-white" />
              ) : (
                <Mic className="w-6 h-6 text-dark-bg" />
              )}
            </button>
            <div className="flex-1">
              {isTranscribing ? (
                <p className="text-glow-cyan font-semibold animate-pulse">
                  Transkribiere deine Sprachaufnahme...
                </p>
              ) : isRecording ? (
                <div>
                  <p className="text-red-400 font-semibold">
                    🔴 Aufnahme läuft (Deutsch)... Klick nochmal zum Stoppen
                  </p>
                  {interimTranscript && (
                    <p className="text-sm text-glow-cyan italic mt-1">
                      „{interimTranscript}“
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-dark-muted">
                  Klicke auf das Mikrofon für Live-Spracheingabe oder tippe deine Geschichte
                </p>
              )}
            </div>
          </div>

          {voiceMessage && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-dark-elevated border border-vibe-adventure/60 text-sm text-dark-text">
              {voiceMessage}
            </div>
          )}

          {/* Text Input */}
          <textarea
            value={storyText}
            onChange={(e) => setStoryText(e.target.value.slice(0, MAX_STORY_LENGTH))}
            placeholder="Oder schreib deine Geschichte hier... Was ist heute passiert? Tipp: Trenne einzelne Szenen mit Punkten!"
            rows={7}
            className="w-full bg-dark-bg border-2 border-dark-border rounded-xl p-4 text-dark-text placeholder-dark-muted focus:border-glow-cyan focus:outline-none resize-none transition-colors"
          />

          <div className="flex items-center justify-between mt-2">
            <p className="text-sm text-dark-muted">
              {trimmedLength} / {MAX_STORY_LENGTH} Zeichen
            </p>
            {trimmedLength > 0 && trimmedLength < MIN_STORY_LENGTH && (
              <p className="text-sm text-vibe-funny">
                Noch {MIN_STORY_LENGTH - trimmedLength} Zeichen — erzähl uns ein bisschen mehr!
              </p>
            )}
          </div>
        </div>

        {/* Vibe Selector */}
        <div className="bg-dark-surface border-2 border-dark-border rounded-2xl p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Zap className="w-5 h-5 text-glow-gold" />
            <h3 className="text-lg font-bold text-dark-text">
              Wähle deinen Vibe
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(Object.keys(VIBE_DEFINITIONS) as VibeType[]).map((vibeKey) => {
              const vibeDef = VIBE_DEFINITIONS[vibeKey];
              const isSelected = vibe === vibeKey;

              return (
                <button
                  type="button"
                  key={vibeKey}
                  onClick={() => setVibe(vibeKey)}
                  className={`
                    min-h-[88px] p-4 rounded-xl border-2 transition-all
                    ${
                      isSelected
                        ? 'border-current bg-dark-elevated shadow-lg'
                        : 'border-dark-border bg-dark-bg hover:border-dark-muted'
                    }
                  `}
                  style={{
                    borderColor: isSelected ? vibeDef.color : undefined,
                    boxShadow: isSelected ? `0 0 20px ${vibeDef.color}40` : undefined,
                  }}
                >
                  <div className="text-3xl mb-2">{vibeDef.emoji}</div>
                  <div
                    className="text-sm font-bold"
                    style={{ color: isSelected ? vibeDef.color : undefined }}
                  >
                    {vibeDef.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Style Selector */}
        <div className="bg-dark-surface border-2 border-dark-border rounded-2xl p-6 mb-6">
          <h3 className="text-lg font-bold text-dark-text mb-4">
            Comic-Style
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {(Object.keys(VISUAL_STYLES) as VisualStyle[]).map((styleKey) => {
              const styleDef = VISUAL_STYLES[styleKey];
              const isSelected = style === styleKey;

              return (
                <button
                  type="button"
                  key={styleKey}
                  onClick={() => setStyle(styleKey)}
                  className={`
                    min-h-[84px] p-4 rounded-xl border-2 transition-all text-left
                    ${
                      isSelected
                        ? 'border-glow-purple bg-dark-elevated shadow-lg shadow-glow-purple/20'
                        : 'border-dark-border bg-dark-bg hover:border-dark-muted'
                    }
                  `}
                >
                  <div className="text-2xl mb-2">{styleDef.icon}</div>
                  <div className="text-sm font-bold text-dark-text">
                    {styleDef.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Director Notes (Advanced) */}
        <div className="bg-dark-surface border-2 border-dark-border rounded-2xl p-6 mb-6">
          <button
            type="button"
            onClick={() => setShowDirectorNotes(!showDirectorNotes)}
            className="w-full min-h-[44px] flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-glow-purple" />
              <h3 className="text-lg font-bold text-dark-text">
                Regieanweisungen (Experten-Modus)
              </h3>
            </div>
            {showDirectorNotes ? (
              <ChevronUp className="w-5 h-5 text-dark-muted" />
            ) : (
              <ChevronDown className="w-5 h-5 text-dark-muted" />
            )}
          </button>

          <AnimatePresence>
            {showDirectorNotes && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <p className="text-sm text-dark-muted mt-4 mb-3">
                  Hier kannst du der KI direkte Anweisungen geben, wie dein Comic aussehen soll.
                  Z.B. &bdquo;Mach den Hintergrund düsterer&ldquo; oder &bdquo;Mehr Action!&ldquo;
                </p>
                <textarea
                  value={directorNotes}
                  onChange={(e) => setDirectorNotes(e.target.value)}
                  placeholder="Deine Anweisungen an die KI..."
                  rows={3}
                  className="w-full bg-dark-bg border-2 border-dark-border rounded-xl p-4 text-dark-text placeholder-dark-muted focus:border-glow-purple focus:outline-none resize-none transition-colors"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Submit Button */}
        <motion.button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          whileHover={canSubmit ? { scale: 1.02 } : {}}
          whileTap={canSubmit ? { scale: 0.98 } : {}}
          className={`
            w-full py-5 md:py-6 rounded-2xl font-bold text-lg transition-all
            flex items-center justify-center gap-3
            ${
              canSubmit
                ? 'bg-gradient-to-r from-glow-cyan to-glow-purple text-white hover:shadow-2xl hover:shadow-glow-cyan/50'
                : 'bg-dark-border text-dark-muted cursor-not-allowed'
            }
          `}
        >
          <Send className="w-6 h-6" />
          Comic generieren
        </motion.button>
      </motion.div>
    </div>
  );
}
