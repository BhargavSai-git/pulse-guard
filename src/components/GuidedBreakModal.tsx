import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, HeartHandshake, RotateCcw, Sparkles, X } from 'lucide-react';
import type { SignalId } from '../types/stress';
import { getRemediesForSignals } from '../utils/notifications';

interface GuidedBreakModalProps {
  open: boolean;
  onClose: () => void;
  activeSignalIds?: SignalId[];
}

const TOTAL_BREAK_SECONDS = 60;

export function GuidedBreakModal({
  open,
  onClose,
  activeSignalIds = [],
}: GuidedBreakModalProps) {
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_BREAK_SECONDS);

  useEffect(() => {
    if (!open) {
      setSecondsLeft(TOTAL_BREAK_SECONDS);
      return;
    }
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [open]);

  if (!open) return null;

  const elapsed = TOTAL_BREAK_SECONDS - secondsLeft;
  const cycleSec = elapsed % 14;
  const breathPhase =
    cycleSec < 4
      ? { label: 'Inhale Slowly', scale: 'scale-110', hint: 'Breathe in deeply through your nose (4s)' }
      : cycleSec < 8
        ? { label: 'Hold Gently', scale: 'scale-110', hint: 'Drop your shoulders away from your ears (4s)' }
        : { label: 'Exhale & Relax', scale: 'scale-90', hint: 'Let tension release from jaw and brow (6s)' };

  const progress = Math.round((elapsed / TOTAL_BREAK_SECONDS) * 100);
  const remedies = getRemediesForSignals(activeSignalIds, 3);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-4">
      <div className="liquid-glass relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 text-center shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3.5 top-3.5 rounded-full p-2 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          title="Close"
          aria-label="Close guided reset"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-zinc-300">
          <Sparkles className="h-3 w-3 text-sky-200" />
          60-Second Guided Reset &amp; Remedies
        </div>

        <h2 className="mt-3 text-lg font-semibold text-white">
          {secondsLeft === 0 ? 'Reset Complete' : breathPhase.label}
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          {secondsLeft === 0
            ? 'Your shoulders and eyes should feel noticeably lighter.'
            : breathPhase.hint}
        </p>

        {/* Animated Liquid Glass Breathing Ring */}
        <div className="my-5 flex items-center justify-center sm:my-6">
          <div
            className={`relative flex h-32 w-32 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] shadow-[0_0_50px_rgba(186,230,253,0.12)] transition-transform duration-[3800ms] ease-in-out sm:h-36 sm:w-36 ${
              secondsLeft === 0 ? 'scale-100' : breathPhase.scale
            }`}
          >
            <div className="flex flex-col items-center">
              {secondsLeft === 0 ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-300" />
              ) : (
                <>
                  <span className="font-mono text-3xl font-semibold text-white">
                    {secondsLeft}s
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Remaining
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Quick Ergonomic Reminders */}
        <div className="liquid-glass-subtle mb-4 grid grid-cols-1 gap-2 rounded-2xl p-3 text-left text-xs text-zinc-300 sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-200" />
            <span>Look 20 ft away to relax eye focus.</span>
          </div>
          <div className="flex items-start gap-2">
            <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-200" />
            <span>Sit tall, unclench jaw, roll shoulders back.</span>
          </div>
        </div>

        {/* Targeted Remedies Matched to Detected Signals */}
        <div className="space-y-2 text-left">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <HeartHandshake className="h-3.5 w-3.5 text-emerald-200" />
            {activeSignalIds.length > 0 ? 'Recommended for Your Signals' : 'Quick Stress Remedies'}
          </div>
          <div className="space-y-2">
            {remedies.map((remedy) => (
              <div
                key={remedy.id}
                className="liquid-glass-subtle rounded-2xl p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-zinc-100">{remedy.title}</p>
                  <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                    {remedy.duration}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">{remedy.summary}</p>
                <ul className="mt-2 space-y-1 text-[11px] leading-snug text-zinc-300">
                  {remedy.steps.map((step, i) => (
                    <li key={i} className="flex gap-1.5">
                      <span className="font-mono text-zinc-500">{i + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Progress Bar + Action */}
        <div className="mt-5 space-y-3">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-zinc-200 transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-full bg-white/95 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white"
          >
            {secondsLeft === 0 ? 'Return to Monitor' : 'Done Early'}
          </button>
        </div>
      </div>
    </div>
  );
}
