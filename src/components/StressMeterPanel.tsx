import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  HeartHandshake,
  Smile,
} from 'lucide-react';
import type { SignalId, TemporalAssessment } from '../types/stress';
import type { NotificationPermissionState } from '../utils/notifications';
import { SIGNAL_DEFINITIONS } from '../vision/signalExtractor';

interface StressMeterPanelProps {
  assessment: TemporalAssessment | null;
  windowSeconds: number;
  isAway?: boolean;
  onDismissAlert: () => void;
  onStartGuidedBreak: () => void;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermissionState;
  onToggleNotifications: () => void;
}

const ORDERED_SIGNALS: SignalId[] = [
  'DESK_SLUMP',
  'HAND_ON_FOREHEAD',
  'HEAD_IN_HANDS',
  'NECK_RUB',
  'FORWARD_HUNCH',
  'SHOULDER_TENSION',
  'BROW_FURROW',
  'TENSE_EXPRESSION',
  'EYE_FATIGUE',
  'HIGH_FIDGETING',
];

export function StressMeterPanel({
  assessment,
  windowSeconds,
  isAway = false,
  onDismissAlert,
  onStartGuidedBreak,
  notificationsEnabled,
  notificationPermission,
  onToggleNotifications,
}: StressMeterPanelProps) {
  const [showAllSignals, setShowAllSignals] = useState(false);

  const score = assessment?.stressScore ?? 0;
  const level = assessment?.level ?? 'low';

  const colorConfig =
    level === 'high'
      ? {
          stroke: 'rgba(253, 164, 175, 0.92)',
          badge: 'border-rose-300/30 bg-rose-300/12 text-rose-100',
          label: 'High Stress',
        }
      : level === 'moderate'
        ? {
            stroke: 'rgba(252, 211, 77, 0.9)',
            badge: 'border-amber-200/30 bg-amber-200/10 text-amber-100',
            label: 'Mild Strain',
          }
        : {
            stroke: 'rgba(110, 231, 183, 0.85)',
            badge: 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100',
            label: 'Relaxed',
          };

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progressOffset = circumference - (score / 100) * circumference;

  const subBars = [
    { label: 'Posture', value: assessment?.subScores.posture ?? 0, color: 'bg-sky-200/80' },
    { label: 'Gestures', value: assessment?.subScores.gesture ?? 0, color: 'bg-rose-200/80' },
    { label: 'Facial Cues', value: assessment?.subScores.emotion ?? 0, color: 'bg-amber-100/80' },
    { label: 'Movement', value: assessment?.subScores.movement ?? 0, color: 'bg-zinc-300/75' },
  ];

  const activeOrVerifying = ORDERED_SIGNALS.filter((id) => {
    const st = assessment?.signals[id];
    return st && (st.isConfirmed || st.isRawActive || st.persistenceRatio >= 0.08);
  });

  const visibleSignals = showAllSignals ? ORDERED_SIGNALS : activeOrVerifying;

  return (
    <div className="liquid-glass flex h-full flex-col justify-between gap-4 rounded-3xl p-4 sm:p-5">
      <div className="space-y-4">
        {/* Wellness Alert Card */}
        {assessment?.activeAlert && (
          <div className="rounded-2xl border border-rose-300/25 bg-rose-300/[0.08] p-3.5 backdrop-blur-md">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-200" />
                <div>
                  <p className="text-xs font-semibold text-rose-100">
                    {assessment.activeAlert.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {assessment.activeAlert.recommendation}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onDismissAlert();
                  onStartGuidedBreak();
                }}
                className="inline-flex w-full shrink-0 items-center justify-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 sm:w-auto sm:py-1 sm:text-[11px]"
              >
                <Coffee className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                Break &amp; Remedies
              </button>
            </div>
          </div>
        )}

        {/* Score Gauge + Mood */}
        <div className="flex items-center gap-3.5 sm:gap-4">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center sm:h-28 sm:w-28">
            <svg className="h-24 w-24 -rotate-90 sm:h-28 sm:w-28" viewBox="0 0 120 120">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="rgba(255, 255, 255, 0.08)"
                strokeWidth="7.5"
              />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={colorConfig.stroke}
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={progressOffset}
                className="transition-all duration-300 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-semibold tracking-tight text-white">{score}</span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                Stress
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2">
            <span
              className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${colorConfig.badge}`}
            >
              {level === 'low' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              {colorConfig.label}
            </span>

            <div className="liquid-glass-subtle rounded-2xl px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Smile className="h-3.5 w-3.5 text-zinc-300" />
                Current Mood
              </div>
              <p className="mt-0.5 text-sm font-medium text-zinc-100">
                {isAway ? 'Away from desk' : (assessment?.emotion ?? 'Waiting for feed')}
              </p>
            </div>
          </div>
        </div>

        {/* Clean 2x2 Frosted Modality Grid */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-white/[0.08] pt-3.5">
          {subBars.map((bar) => (
            <div key={bar.label} className="liquid-glass-subtle rounded-2xl p-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">{bar.label}</span>
                <span className="font-mono text-[11px] font-medium text-zinc-200">
                  {bar.value}%
                </span>
              </div>
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${bar.color}`}
                  style={{ width: `${bar.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Active Detections (Progressive Disclosure) */}
        <div className="space-y-2 border-t border-white/[0.08] pt-3.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-300">
              {showAllSignals ? `All Indicators (${windowSeconds}s)` : 'Active Stress Signs'}
            </p>
            <button
              type="button"
              onClick={() => setShowAllSignals((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 transition hover:text-white"
            >
              {showAllSignals ? 'Active only' : `View all ${ORDERED_SIGNALS.length}`}
              {showAllSignals ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {visibleSignals.length === 0 ? (
            <div className="liquid-glass-subtle flex items-center gap-2 rounded-2xl px-3 py-2.5 text-xs text-zinc-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300/80" />
              <span>All posture and facial cues look relaxed.</span>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
              {visibleSignals.map((id) => {
                const st = assessment?.signals[id];
                const persistencePct = Math.round((st?.persistenceRatio ?? 0) * 100);
                const isConfirmed = st?.isConfirmed ?? false;
                const isRaw = st?.isRawActive ?? false;

                return (
                  <div
                    key={id}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-xs transition ${
                      isConfirmed
                        ? 'border-rose-300/30 bg-rose-300/[0.09] text-rose-100'
                        : isRaw
                          ? 'border-amber-200/25 bg-amber-200/[0.06] text-amber-100'
                          : 'border-white/[0.07] bg-white/[0.025] text-zinc-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isConfirmed
                            ? 'bg-rose-300'
                            : isRaw
                              ? 'animate-pulse bg-amber-200'
                              : 'bg-zinc-600'
                        }`}
                      />
                      <span className="truncate font-medium">
                        {SIGNAL_DEFINITIONS[id].shortLabel}
                      </span>
                      {isRaw && !isConfirmed && (
                        <span className="text-[10px] text-amber-200/80">holding...</span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-zinc-300">
                      {persistencePct}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Always-available Relief & Alert Quick Actions */}
      <div className="flex flex-wrap gap-2 border-t border-white/[0.08] pt-3.5">
        <button
          type="button"
          onClick={onStartGuidedBreak}
          className="liquid-pill inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.12]"
        >
          <HeartHandshake className="h-3.5 w-3.5 text-emerald-200" />
          Reset &amp; Remedies
        </button>
        {notificationPermission !== 'unsupported' && (
          <button
            type="button"
            onClick={onToggleNotifications}
            disabled={notificationPermission === 'denied'}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
              notificationsEnabled
                ? 'border-sky-300/30 bg-sky-300/15 text-sky-100'
                : 'border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09]'
            }`}
            title={
              notificationPermission === 'denied'
                ? 'Notifications are blocked in your browser settings'
                : 'Send browser notifications with stress-relief remedies'
            }
          >
            {notificationsEnabled ? (
              <Bell className="h-3.5 w-3.5" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            <span>
              {notificationPermission === 'denied'
                ? 'Blocked'
                : notificationsEnabled
                  ? 'Alerts On'
                  : 'Alerts'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
