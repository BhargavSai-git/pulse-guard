import { useRef, type ChangeEvent, type RefObject } from 'react';
import {
  ArrowLeft,
  Camera,
  Crosshair,
  EyeOff,
  Pause,
  PictureInPicture2,
  Play,
  Square,
  Upload,
  Video,
} from 'lucide-react';
import type { VideoSourceType } from '../hooks/useStressMonitor';
import type {
  CalibrationBaseline,
  SignalDiagnostics,
  TemporalAssessment,
} from '../types/stress';
import { SIGNAL_DEFINITIONS } from '../vision/signalExtractor';

export type VideoViewMode = 'camera-trace' | 'trace-only' | 'video-only';

interface VideoStageProps {
  videoRef: RefObject<HTMLVideoElement>;
  canvasRef: RefObject<HTMLCanvasElement>;
  sourceType: VideoSourceType;
  isPaused: boolean;
  isAway: boolean;
  modelStatus: 'idle' | 'loading' | 'ready' | 'error';
  modelMessage: string;
  errorMessage: string | null;
  viewMode: VideoViewMode;
  onChangeViewMode: (mode: VideoViewMode) => void;
  isCalibrating: boolean;
  calibrationSecondsLeft: number;
  showCalibrationPrompt: boolean;
  onDismissCalibrationPrompt: () => void;
  baseline: CalibrationBaseline;
  diagnostics: SignalDiagnostics | null;
  assessment: TemporalAssessment | null;
  onStartWebcam: () => void;
  onUploadVideo: (file: File) => void;
  onGoToDemo: () => void;
  onTogglePause: () => void;
  onStop: () => void;
  onStartCalibration: () => void;
  backgroundEnabled: boolean;
  isRunningInBackground: boolean;
  onToggleBackground: () => void;
  pipSupported: boolean;
  isPipActive: boolean;
  onTogglePip: () => void;
}

const VIEW_MODES: { value: VideoViewMode; label: string; shortLabel: string }[] = [
  { value: 'camera-trace', label: 'Camera + Trace', shortLabel: 'Cam+Trace' },
  { value: 'trace-only', label: 'Trace Only', shortLabel: 'Trace' },
  { value: 'video-only', label: 'Video Only', shortLabel: 'Video' },
];

export function VideoStage({
  videoRef,
  canvasRef,
  sourceType,
  isPaused,
  isAway,
  modelStatus,
  modelMessage,
  errorMessage,
  viewMode,
  onChangeViewMode,
  isCalibrating,
  calibrationSecondsLeft,
  showCalibrationPrompt,
  onDismissCalibrationPrompt,
  baseline,
  diagnostics,
  assessment,
  onStartWebcam,
  onUploadVideo,
  onGoToDemo,
  onTogglePause,
  onStop,
  onStartCalibration,
  backgroundEnabled,
  isRunningInBackground,
  onToggleBackground,
  pipSupported,
  isPipActive,
  onTogglePip,
}: VideoStageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadVideo(file);
      e.target.value = '';
    }
  };

  const activeSignals = assessment?.activeConfirmedIds ?? [];

  return (
    <div className="liquid-glass flex flex-col overflow-hidden rounded-3xl">
      {/* Frosted Stage Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-white/[0.08] px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-2 w-2 rounded-full ${
                sourceType !== 'none' && !isPaused && !isAway
                  ? 'animate-pulse bg-emerald-300/90'
                  : sourceType !== 'none'
                    ? 'bg-amber-200/90'
                    : 'bg-zinc-600'
              }`}
            />
            <span className="text-[13px] font-semibold text-zinc-100">
              {sourceType === 'webcam'
                ? 'Live Camera'
                : sourceType === 'video'
                  ? 'Demo Video'
                  : 'Workstation Camera'}
            </span>
            {isAway && (
              <span className="rounded-full border border-amber-200/30 bg-amber-200/12 px-2 py-0.5 text-[10px] font-medium text-amber-100">
                Away · Paused
              </span>
            )}
            {isRunningInBackground && !isAway && (
              <span className="rounded-full border border-sky-300/25 bg-sky-300/10 px-2 py-0.5 text-[10px] font-medium text-sky-100">
                Background
              </span>
            )}
          </div>

          {sourceType !== 'none' && (
            <div className="flex items-center gap-1 text-[10px] text-zinc-400 sm:gap-1.5 sm:text-[11px]">
              <LockDot active={Boolean(diagnostics?.faceDetected)} label="Face" />
              <LockDot active={(diagnostics?.handsDetected ?? 0) > 0} label="Hands" />
              <LockDot active={Boolean(diagnostics?.poseDetected)} label="Pose" />
            </div>
          )}
        </div>

        {sourceType !== 'none' && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Segmented Frosted View Mode */}
            <div className="liquid-pill flex items-center rounded-full p-0.5">
              {VIEW_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => onChangeViewMode(m.value)}
                  className={`rounded-full px-2 py-1 text-[11px] font-medium whitespace-nowrap transition sm:px-2.5 ${
                    viewMode === m.value
                      ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className="sm:hidden">{m.shortLabel}</span>
                  <span className="hidden sm:inline">{m.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleBackground}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                backgroundEnabled
                  ? 'border-sky-300/35 bg-sky-300/15 text-sky-100'
                  : 'border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:bg-white/[0.09] hover:text-zinc-200'
              }`}
              title="Keep monitoring stress using a background worker when you switch tabs"
            >
              <EyeOff className="h-3 w-3" />
              {backgroundEnabled ? 'BG On' : 'BG'}
            </button>

            {pipSupported && (sourceType === 'webcam' || sourceType === 'video') && (
              <button
                type="button"
                onClick={onTogglePip}
                className={`inline-flex items-center justify-center rounded-full border p-1.5 transition ${
                  isPipActive
                    ? 'border-emerald-300/35 bg-emerald-300/15 text-emerald-100'
                    : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                }`}
                title={isPipActive ? 'Close Picture-in-Picture' : 'Float Camera (Picture-in-Picture)'}
                aria-label="Toggle Picture-in-Picture"
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onStartCalibration}
              disabled={isCalibrating}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition disabled:opacity-60 sm:gap-1.5 sm:px-3 sm:text-xs ${
                baseline.isDefault
                  ? 'border-white/20 bg-white/[0.1] text-white hover:bg-white/[0.16]'
                  : 'border-white/[0.08] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09] hover:text-white'
              }`}
              title="Sit upright for 5 seconds to personalize posture baseline"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {isCalibrating
                ? `${calibrationSecondsLeft}s`
                : baseline.isDefault
                  ? 'Calibrate'
                  : 'Recalibrate'}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] p-1.5 text-zinc-300 transition hover:bg-white/[0.1] hover:text-white"
              title={isPaused ? 'Resume' : 'Pause'}
              aria-label={isPaused ? 'Resume monitoring' : 'Pause monitoring'}
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 rounded-full border border-rose-300/25 bg-rose-300/10 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-rose-200 transition hover:bg-rose-300/20 sm:px-3 sm:text-xs"
            >
              <Square className="h-3 w-3" />
              Stop
            </button>
          </div>
        )}
      </div>

      {/* Video + Canvas Viewport */}
      <div
        className={`relative w-full overflow-hidden bg-black/50 ${
          sourceType === 'none'
            ? 'min-h-[360px] sm:min-h-0 sm:aspect-video'
            : 'aspect-[4/3] sm:aspect-video'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-contain opacity-0"
        />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 z-10 h-full w-full object-contain ${
            sourceType === 'none' ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Calibration Glass Card */}
        {isCalibrating && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 backdrop-blur-md">
            <div className="liquid-glass rounded-3xl px-7 py-5 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-300">
                Neutral Posture Calibration
              </p>
              <p className="mt-1.5 text-3xl font-semibold tracking-tight text-white">
                {calibrationSecondsLeft}s
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Sit comfortably upright looking straight at your screen.
              </p>
            </div>
          </div>
        )}

        {/* Calibration First-Time Prompt Banner */}
        {sourceType === 'webcam' && showCalibrationPrompt && !isCalibrating && (
          <div className="absolute inset-x-3 bottom-3 z-20 flex flex-col gap-2 rounded-2xl border border-white/15 bg-zinc-950/82 p-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-zinc-200">
              <Crosshair className="h-4 w-4 shrink-0 text-sky-200" />
              <span>Sit upright for 5s to calibrate posture accuracy for your camera angle.</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onStartCalibration}
                className="rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-zinc-950 transition hover:bg-white"
              >
                Calibrate 5s
              </button>
              <button
                type="button"
                onClick={onDismissCalibrationPrompt}
                className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 transition hover:bg-white/10"
              >
                Later
              </button>
            </div>
          </div>
        )}

        {/* Active Confirmed Detection Pills Overlay */}
        {sourceType !== 'none' && activeSignals.length > 0 && !isCalibrating && !isAway && (
          <div className="pointer-events-none absolute left-3.5 top-3.5 z-20 flex max-w-[90%] flex-wrap gap-1.5">
            {activeSignals.map((id) => {
              const st = assessment?.signals[id];
              const sec = st ? (st.currentBoutMs / 1000).toFixed(1) : '0.0';
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/35 bg-zinc-950/75 px-3 py-1 text-xs font-medium text-rose-100 shadow-lg backdrop-blur-xl"
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-300" />
                  {SIGNAL_DEFINITIONS[id].shortLabel} · {sec}s
                </span>
              );
            })}
          </div>
        )}

        {/* Idle / Welcome State */}
        {sourceType === 'none' && (
          <div className="relative z-20 flex h-full flex-col items-center justify-center p-6 text-center">
            <div className="liquid-glass-subtle mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-200">
              <Video className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-white">
              Ready to Monitor Stress &amp; Posture
            </h2>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
              Detects sustained slouching, hand-on-forehead gestures, restlessness, and facial
              tension locally on your device.
            </p>

            <div className="mt-3.5 flex flex-wrap justify-center gap-1.5 text-[11px] text-zinc-300">
              <span className="liquid-pill rounded-full px-3 py-1">Posture &amp; Slump</span>
              <span className="liquid-pill rounded-full px-3 py-1">Hand on Forehead</span>
              <span className="liquid-pill rounded-full px-3 py-1">Eye &amp; Brow Tension</span>
            </div>

            <div className="mt-5 flex w-full max-w-sm flex-col items-stretch justify-center gap-2.5 sm:max-w-none sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <button
                type="button"
                onClick={onStartWebcam}
                disabled={modelStatus === 'loading'}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white/95 px-5 py-2.5 text-sm font-semibold text-zinc-950 shadow-lg transition hover:bg-white disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
                {modelStatus === 'loading' ? 'Loading AI...' : 'Start Live Camera'}
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={modelStatus === 'loading'}
                className="liquid-pill inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.1] hover:text-white disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                Upload Video
              </button>

              <button
                type="button"
                onClick={onGoToDemo}
                className="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium text-zinc-400 transition hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to 3D Showcase
              </button>
            </div>

            {modelStatus === 'loading' && (
              <p className="mt-3 text-[11px] text-zinc-400">{modelMessage}</p>
            )}

            {errorMessage && (
              <div className="mt-4 max-w-md rounded-2xl border border-rose-300/30 bg-rose-300/10 px-4 py-2.5 text-xs text-rose-100">
                {errorMessage}
              </div>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
}

function LockDot({ active, label }: { active: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] px-2 py-0.5">
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? 'bg-emerald-300/90' : 'bg-zinc-600'
        }`}
      />
      <span>{label}</span>
    </span>
  );
}
