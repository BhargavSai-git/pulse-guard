import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, RotateCcw, Sparkles, X } from 'lucide-react';

interface GuidedBreakModalProps {
  open: boolean;
  onClose: () => void;
}

const TOTAL_BREAK_SECONDS = 60;

export function GuidedBreakModal({ open, onClose }: GuidedBreakModalProps) {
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md">
      <div className="liquid-glass relative w-full max-w-md rounded-3xl p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          title="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-zinc-300">
          <Sparkles className="h-3 w-3 text-sky-200" />
          60-Second Guided Reset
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
        <div className="my-7 flex items-center justify-center">
          <div
            className={`relative flex h-36 w-36 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] shadow-[0_0_50px_rgba(186,230,253,0.12)] transition-transform duration-[3800ms] ease-in-out ${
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

        {/* Ergonomic Checklist */}
        <div className="liquid-glass-subtle space-y-2 rounded-2xl p-3.5 text-left text-xs text-zinc-300">
          <div className="flex items-center gap-2">
            <Eye className="h-3.5 w-3.5 shrink-0 text-sky-200" />
            <span>Look 20 feet away from your screen to relax eye focus.</span>
          </div>
          <div className="flex items-center gap-2">
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-emerald-200" />
            <span>Sit tall, unclench your jaw, and roll shoulders back.</span>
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
