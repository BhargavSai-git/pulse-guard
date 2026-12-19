import { Bell, BellOff, EyeOff, RotateCcw, Send, Smartphone, Volume2, VolumeX, X } from 'lucide-react';
import type {
  CalibrationBaseline,
  ObservationWindowSec,
  SensitivityConfig,
  SignalDiagnostics,
} from '../types/stress';
import type { NotificationPermissionState } from '../utils/notifications';
import { DEFAULT_SENSITIVITY } from '../vision/signalExtractor';

interface ExplainabilityDrawerProps {
  open: boolean;
  onClose: () => void;
  diagnostics: SignalDiagnostics | null;
  baseline: CalibrationBaseline;
  windowSeconds: ObservationWindowSec;
  onWindowChange: (sec: ObservationWindowSec) => void;
  sensitivity: SensitivityConfig;
  onChangeSensitivity: (next: SensitivityConfig) => void;
  soundChimeEnabled: boolean;
  onToggleSoundChime: () => void;
  hapticsSupported: boolean;
  hapticsEnabled: boolean;
  onToggleHaptics: () => void;
  backgroundEnabled: boolean;
  onToggleBackground: () => void;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermissionState;
  onToggleNotifications: () => void;
  onTestNotification: () => void;
}

const WINDOW_OPTIONS: { value: ObservationWindowSec; label: string; desc: string }[] = [
  { value: 15, label: '15s Demo', desc: 'Fast response' },
  { value: 30, label: '30s Standard', desc: 'Balanced' },
  { value: 60, label: '60s Extended', desc: 'Strict' },
];

export function ExplainabilityDrawer({
  open,
  onClose,
  diagnostics,
  baseline,
  windowSeconds,
  onWindowChange,
  sensitivity,
  onChangeSensitivity,
  soundChimeEnabled,
  onToggleSoundChime,
  hapticsSupported,
  hapticsEnabled,
  onToggleHaptics,
  backgroundEnabled,
  onToggleBackground,
  notificationsEnabled,
  notificationPermission,
  onToggleNotifications,
  onTestNotification,
}: ExplainabilityDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/[0.1] bg-zinc-950/88 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl backdrop-blur-3xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-white">Settings &amp; Diagnostics</h2>
            <p className="text-xs text-zinc-400">
              Observation window, sensitivity tuning, and live metrics
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Observation Window */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Analysis Observation Window
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {WINDOW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onWindowChange(opt.value)}
                  className={`rounded-2xl border px-3 py-2.5 text-left transition ${
                    windowSeconds === opt.value
                      ? 'border-white/25 bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'border-white/[0.07] bg-white/[0.03] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                  }`}
                >
                  <p className="text-xs font-semibold">{opt.label}</p>
                  <p className="text-[10px] opacity-70">{opt.desc}</p>
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-white/[0.08] pt-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Background Camera &amp; Alerts
              </h3>

              <button
                type="button"
                onClick={onToggleBackground}
                className="liquid-glass-subtle flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2 text-zinc-200">
                  <EyeOff
                    className={`h-4 w-4 shrink-0 ${
                      backgroundEnabled ? 'text-sky-200' : 'text-zinc-500'
                    }`}
                  />
                  <span>Run Camera in Background</span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    backgroundEnabled ? 'bg-sky-300/20 text-sky-100' : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {backgroundEnabled ? 'On' : 'Off'}
                </span>
              </button>
              <p className="px-1 text-[11px] leading-snug text-zinc-500">
                Uses a lightweight Web Worker ticker when you switch tabs (skipping canvas drawing).
                Tip: use Picture-in-Picture on desktop; mobile OS lock screens may pause cameras.
              </p>

              <button
                type="button"
                onClick={onToggleNotifications}
                disabled={notificationPermission === 'denied' || notificationPermission === 'unsupported'}
                className="liquid-glass-subtle flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.06] disabled:opacity-55"
              >
                <span className="flex items-center gap-2 text-zinc-200">
                  {notificationsEnabled ? (
                    <Bell className="h-4 w-4 shrink-0 text-emerald-200" />
                  ) : (
                    <BellOff className="h-4 w-4 shrink-0 text-zinc-500" />
                  )}
                  <span>High-Stress Notifications &amp; Remedies</span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    notificationsEnabled
                      ? 'bg-emerald-300/20 text-emerald-100'
                      : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {notificationPermission === 'unsupported'
                    ? 'N/A'
                    : notificationPermission === 'denied'
                      ? 'Blocked'
                      : notificationsEnabled
                        ? 'On'
                        : 'Off'}
                </span>
              </button>

              {notificationPermission === 'granted' && (
                <button
                  type="button"
                  onClick={onTestNotification}
                  className="liquid-pill inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.1]"
                >
                  <Send className="h-3 w-3 text-sky-200" />
                  Send Test Notification
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSoundChime}
                className="liquid-glass-subtle flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.06]"
              >
                <span className="flex items-center gap-2 text-zinc-200">
                  {soundChimeEnabled ? (
                    <Volume2 className="h-4 w-4 shrink-0 text-sky-200" />
                  ) : (
                    <VolumeX className="h-4 w-4 shrink-0 text-zinc-500" />
                  )}
                  Gentle Audio Chime on High Stress
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    soundChimeEnabled
                      ? 'bg-white/20 text-white'
                      : 'bg-white/[0.06] text-zinc-400'
                  }`}
                >
                  {soundChimeEnabled ? 'On' : 'Muted'}
                </span>
              </button>

              {hapticsSupported && (
                <button
                  type="button"
                  onClick={onToggleHaptics}
                  className="liquid-glass-subtle flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.06]"
                >
                  <span className="flex items-center gap-2 text-zinc-200">
                    <Smartphone
                      className={`h-4 w-4 shrink-0 ${
                        hapticsEnabled ? 'text-emerald-200' : 'text-zinc-500'
                      }`}
                    />
                    Mobile Vibration Pulse on High Stress
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      hapticsEnabled
                        ? 'bg-emerald-300/20 text-emerald-100'
                        : 'bg-white/[0.06] text-zinc-400'
                    }`}
                  >
                    {hapticsEnabled ? 'On' : 'Off'}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Sensitivity Sliders */}
          <section className="space-y-4 border-t border-white/[0.08] pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Detection Sensitivity
              </h3>
              <button
                type="button"
                onClick={() => onChangeSensitivity(DEFAULT_SENSITIVITY)}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 transition hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>

            <SliderField
              label="Verification Hold Time"
              valueLabel={`${(sensitivity.debounceMs / 1000).toFixed(1)}s`}
              min={800}
              max={5000}
              step={200}
              value={sensitivity.debounceMs}
              hint="How long a posture or gesture must persist before counting as stress."
              onChange={(v) => onChangeSensitivity({ ...sensitivity, debounceMs: v })}
            />

            <SliderField
              label="Posture Slump Sensitivity"
              valueLabel={`${sensitivity.postureThresholdMultiplier.toFixed(2)}x`}
              min={0.75}
              max={1.35}
              step={0.05}
              value={sensitivity.postureThresholdMultiplier}
              hint="Higher values trigger Desk Slump / Hunch earlier."
              onChange={(v) =>
                onChangeSensitivity({ ...sensitivity, postureThresholdMultiplier: v })
              }
            />

            <SliderField
              label="Hand-to-Forehead Reach"
              valueLabel={`${sensitivity.gestureDistanceMultiplier.toFixed(2)}x`}
              min={0.75}
              max={1.4}
              step={0.05}
              value={sensitivity.gestureDistanceMultiplier}
              hint="Expands or tightens forehead/temple proximity radius."
              onChange={(v) =>
                onChangeSensitivity({ ...sensitivity, gestureDistanceMultiplier: v })
              }
            />

            <SliderField
              label="Facial Tension Sensitivity"
              valueLabel={`${sensitivity.emotionSensitivity.toFixed(2)}x`}
              min={0.6}
              max={1.6}
              step={0.05}
              value={sensitivity.emotionSensitivity}
              hint="Scales brow furrow, mouth frown, and eye blink cues."
              onChange={(v) => onChangeSensitivity({ ...sensitivity, emotionSensitivity: v })}
            />

            <SliderField
              label="Fidgeting Motion Sensitivity"
              valueLabel={`${sensitivity.fidgetSensitivity.toFixed(2)}x`}
              min={0.6}
              max={1.6}
              step={0.05}
              value={sensitivity.fidgetSensitivity}
              hint="Adjusts normalized wrist/head movement threshold."
              onChange={(v) => onChangeSensitivity({ ...sensitivity, fidgetSensitivity: v })}
            />
          </section>

          {/* Live Telemetry Ratios */}
          <section className="space-y-2.5 border-t border-white/[0.08] pt-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Live Vision Diagnostics
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <MetricBox
                label="Pose / Face / Hands"
                value={
                  diagnostics
                    ? `${diagnostics.poseDetected ? 'Yes' : 'No'} / ${diagnostics.faceDetected ? 'Yes' : 'No'} / ${diagnostics.handsDetected}`
                    : 'Idle'
                }
              />
              <MetricBox
                label="Neck Ratio (vs Base)"
                value={
                  diagnostics
                    ? `${diagnostics.neckRatio.toFixed(2)} (${baseline.neckRatio.toFixed(2)})`
                    : '—'
                }
              />
              <MetricBox
                label="Pitch / Roll"
                value={
                  diagnostics
                    ? `${diagnostics.headPitchDeg.toFixed(0)}° / ${diagnostics.headRollDeg.toFixed(0)}°`
                    : '—'
                }
              />
              <MetricBox
                label="Hand-Forehead Dist"
                value={
                  diagnostics && diagnostics.handForeheadMinDist > 0
                    ? `${diagnostics.handForeheadMinDist.toFixed(2)}x face`
                    : 'Far'
                }
              />
              <MetricBox
                label="Brow / Yawn"
                value={
                  diagnostics
                    ? `${diagnostics.browFurrowScore.toFixed(2)} / ${diagnostics.yawnScore.toFixed(2)}`
                    : '—'
                }
              />
              <MetricBox
                label="Blinks/min • Motion"
                value={
                  diagnostics
                    ? `${diagnostics.blinksPerMinute} • ${diagnostics.motionEnergy.toFixed(2)}`
                    : '—'
                }
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="liquid-glass-subtle rounded-2xl p-2.5">
      <p className="text-[11px] text-zinc-400">{label}</p>
      <p className="mt-0.5 font-mono text-xs font-medium text-zinc-100">{value}</p>
    </div>
  );
}

function SliderField({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  hint,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  hint: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="font-medium text-zinc-200">{label}</span>
        <span className="font-mono text-zinc-300">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-zinc-200"
      />
      <p className="text-[11px] text-zinc-500">{hint}</p>
    </div>
  );
}
