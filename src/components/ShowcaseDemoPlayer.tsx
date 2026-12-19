import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Sparkles } from 'lucide-react';
import { TemporalStressEngine } from '../engine/temporalStressEngine';
import type { Demo3DRenderer, DemoAvatarId } from '../services/demo3DRenderer';
import { generateDemoScene, DEMO_DURATION_MS, type DemoSceneState } from '../services/demoScenario';
import type { TemporalAssessment } from '../types/stress';
import { drawVisionOverlay } from '../vision/canvasOverlay';
import { LandmarkSmoother } from '../vision/landmarkSmoother';
import {
  DEFAULT_BASELINE,
  DEFAULT_SENSITIVITY,
  extractFrameSignals,
  SIGNAL_DEFINITIONS,
  type BlinkTrackerState,
  type MotionHistorySample,
} from '../vision/signalExtractor';

const PHASE_CHAPTERS: { index: number; label: string; startSec: number }[] = [
  { index: 1, label: 'Calm', startSec: 0 },
  { index: 2, label: 'Hunch', startSec: 5.5 },
  { index: 3, label: 'Brow Strain', startSec: 9.5 },
  { index: 4, label: 'Finger-Drum', startSec: 15.5 },
  { index: 5, label: 'Neck Rub', startSec: 21.5 },
  { index: 6, label: 'Temple Rub', startSec: 27.5 },
  { index: 7, label: 'Yawn & Eyes', startSec: 33.5 },
  { index: 8, label: 'Desk Slump', startSec: 41.5 },
  { index: 9, label: 'Recovery', startSec: 50.5 },
];

export function ShowcaseDemoPlayer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Demo3DRenderer | null>(null);
  const engineRef = useRef<TemporalStressEngine>(new TemporalStressEngine(15, DEFAULT_SENSITIVITY));
  const smootherRef = useRef<LandmarkSmoother>(new LandmarkSmoother());
  const motionBufferRef = useRef<MotionHistorySample[]>([]);
  const blinkStateRef = useRef<BlinkTrackerState>({ wasClosed: false, blinkTimestamps: [] });
  const elapsedRef = useRef<number>(0);
  const lastSampleWallRef = useRef<number>(0);
  const latestSceneRef = useRef<DemoSceneState | null>(null);
  const latestAssessmentRef = useRef<TemporalAssessment | null>(null);
  const isPausedRef = useRef<boolean>(false);
  const traceOnlyRef = useRef<boolean>(false);
  const inViewRef = useRef<boolean>(true);

  const [avatar, setAvatar] = useState<DemoAvatarId>('male');
  const [isLoading, setIsLoading] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [traceOnly, setTraceOnly] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(1);
  const [phaseLabel, setPhaseLabel] = useState('1/9 · Calm Focused Coding');
  const [cycleSec, setCycleSec] = useState(0);
  const [assessment, setAssessment] = useState<TemporalAssessment | null>(null);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    traceOnlyRef.current = traceOnly;
  }, [traceOnly]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let rafId: number | null = null;
    let lastPerf = performance.now();
    let lastInferPerf = 0;
    let lastUiSync = 0;

    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = 960;
      canvas.height = 540;
    }

    const init3D = async () => {
      try {
        const { Demo3DRenderer } = await import('../services/demo3DRenderer');
        if (cancelled) return;
        const renderer = new Demo3DRenderer(960, 540);
        rendererRef.current = renderer;
        await renderer.loadAvatar('male');
      } catch (err) {
        console.warn('3D GLB avatar unavailable, falling back to 2D trace backdrop:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void init3D();

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (cancelled || document.hidden || !inViewRef.current) {
        lastPerf = performance.now();
        return;
      }

      const targetCanvas = canvasRef.current;
      if (!targetCanvas) return;

      const perfNow = performance.now();
      const wallNow = Date.now();
      const frameDt = Math.min(100, perfNow - lastPerf);
      lastPerf = perfNow;

      if (!isPausedRef.current) {
        elapsedRef.current += frameDt;
      }

      const scene = generateDemoScene(elapsedRef.current, wallNow);
      latestSceneRef.current = scene;

      if (!isPausedRef.current && perfNow - lastInferPerf >= 66) {
        const dtMs = lastSampleWallRef.current ? Math.min(500, wallNow - lastSampleWallRef.current) : 66;
        lastInferPerf = perfNow;
        lastSampleWallRef.current = wallNow;

        const signals = extractFrameSignals(
          scene.input,
          DEFAULT_BASELINE,
          DEFAULT_SENSITIVITY,
          motionBufferRef.current,
          blinkStateRef.current
        );
        smootherRef.current.setTargets(
          scene.input.poseLandmarks,
          scene.input.faceLandmarks,
          scene.input.handLandmarks ?? []
        );
        const { assessment: next } = engineRef.current.update(signals);
        latestAssessmentRef.current = next;

        if (wallNow - lastUiSync >= 200) {
          lastUiSync = wallNow;
          setPhaseIndex(scene.phaseIndex);
          setPhaseLabel(scene.phaseLabel);
          setCycleSec(scene.cycleSec);
          setAssessment(next);
          void dtMs;
        }
      }

      const rendered3D = rendererRef.current?.render(
        scene,
        targetCanvas.width,
        targetCanvas.height
      );
      const smoothed = smootherRef.current.step(0.45);
      drawVisionOverlay(targetCanvas, {
        demoScene: scene,
        demo3DCanvas: rendered3D?.canvas ?? null,
        demoProjected: rendered3D?.projected ?? null,
        traceOnly: traceOnlyRef.current,
        mirror: false,
        showLandmarks: true,
        poseLandmarks: rendered3D?.projected?.poseLandmarks ?? smoothed.poseLandmarks,
        faceLandmarks: smoothed.faceLandmarks,
        handLandmarks: rendered3D?.projected?.handLandmarks ?? smoothed.handLandmarks,
        assessment: latestAssessmentRef.current,
        frameSignals: null,
      });
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  const handleAvatarChange = async (next: DemoAvatarId) => {
    setAvatar(next);
    if (!rendererRef.current) return;
    setIsLoading(true);
    try {
      await rendererRef.current.loadAvatar(next);
    } finally {
      setIsLoading(false);
    }
  };

  const handleJumpToPhase = (startSec: number) => {
    // Fast-forward engine cleanly from 1.5s earlier so temporal debounce confirms the posture immediately
    const targetMs = startSec * 1000;
    const prewarmStartMs = Math.max(0, targetMs - 2400);
    engineRef.current.reset();
    motionBufferRef.current = [];
    blinkStateRef.current = { wasClosed: false, blinkTimestamps: [] };
    smootherRef.current.reset();

    const baseWall = Date.now() - (targetMs - prewarmStartMs);
    let lastAssessment: TemporalAssessment | null = null;
    for (let ms = prewarmStartMs; ms <= targetMs; ms += 200) {
      const wall = baseWall + (ms - prewarmStartMs);
      const scene = generateDemoScene(ms, wall);
      const sig = extractFrameSignals(
        scene.input,
        DEFAULT_BASELINE,
        DEFAULT_SENSITIVITY,
        motionBufferRef.current,
        blinkStateRef.current
      );
      lastAssessment = engineRef.current.update(sig).assessment;
    }

    elapsedRef.current = targetMs;
    lastSampleWallRef.current = Date.now();
    const sceneNow = generateDemoScene(targetMs, Date.now());
    latestSceneRef.current = sceneNow;
    latestAssessmentRef.current = lastAssessment;
    setPhaseIndex(sceneNow.phaseIndex);
    setPhaseLabel(sceneNow.phaseLabel);
    setCycleSec(sceneNow.cycleSec);
    setAssessment(lastAssessment);
    setIsPaused(false);
  };

  const score = assessment?.stressScore ?? 0;
  const level = assessment?.level ?? 'low';
  const activeSignals = assessment?.activeConfirmedIds ?? [];

  const scoreBadge =
    level === 'high'
      ? 'border-rose-300/35 bg-rose-300/15 text-rose-100'
      : level === 'moderate'
        ? 'border-amber-200/30 bg-amber-200/12 text-amber-100'
        : 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100';

  return (
    <div ref={containerRef} className="liquid-glass overflow-hidden rounded-[2rem]">
      {/* Top Frosted Control Bar */}
      <div className="flex flex-col gap-2.5 border-b border-white/[0.08] px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-sky-200" />
          <span className="text-[13px] font-semibold text-white">60s Interactive 3D Demo</span>
          <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${scoreBadge}`}>
            {score}/100
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Avatar Switch */}
          <div className="liquid-pill flex items-center rounded-full p-0.5">
            {(['male', 'female'] as DemoAvatarId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => void handleAvatarChange(id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                  avatar === id ? 'bg-white/[0.14] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {id === 'male' ? 'Employee A' : 'Employee B'}
              </button>
            ))}
          </div>

          {/* View Mode */}
          <div className="liquid-pill flex items-center rounded-full p-0.5">
            <button
              type="button"
              onClick={() => setTraceOnly(false)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                !traceOnly ? 'bg-white/[0.14] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              3D + Trace
            </button>
            <button
              type="button"
              onClick={() => setTraceOnly(true)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                traceOnly ? 'bg-white/[0.14] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Trace Only
            </button>
          </div>

          {/* Play / Pause */}
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-zinc-100 transition hover:bg-white/[0.12]"
          >
            {isPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            {isPaused ? 'Play' : 'Pause'}
          </button>
        </div>
      </div>

      {/* 3D Canvas Viewport */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/60 sm:aspect-video">
        <canvas ref={canvasRef} className="h-full w-full object-contain" />

        {isLoading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 backdrop-blur-xs">
            <div className="liquid-glass rounded-full px-5 py-2 text-xs font-medium text-zinc-200">
              Loading 3D Office Avatar...
            </div>
          </div>
        )}

        {/* Active Signals Pills Overlay */}
        {activeSignals.length > 0 && (
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex max-w-[92%] flex-wrap gap-1.5 sm:left-4 sm:top-4">
            {activeSignals.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/35 bg-zinc-950/75 px-2.5 py-0.5 text-[11px] font-medium text-rose-100 backdrop-blur-xl sm:px-3 sm:py-1 sm:text-xs"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-300" />
                {SIGNAL_DEFINITIONS[id].shortLabel}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Interactive 9-Phase Chapter Bar + 60s Scrub Slider */}
      <div className="border-t border-white/[0.08] px-4 py-3.5 sm:px-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-zinc-200">{phaseLabel}</span>
          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
            <span className="font-mono text-zinc-300">
              {String(Math.floor(cycleSec)).padStart(2, '0')}s / {DEMO_DURATION_MS / 1000}s
            </span>
            <span>
              Mood: <span className="text-zinc-200">{assessment?.emotion ?? 'Calm / Focused'}</span>
            </span>
          </div>
        </div>

        {/* Slim Interactive Progress Scrub Bar */}
        <div className="mb-3 flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={DEMO_DURATION_MS / 1000 - 0.1}
            step={0.5}
            value={cycleSec}
            onChange={(e) => handleJumpToPhase(parseFloat(e.target.value))}
            aria-label="Scrub 60-second demo timeline"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/[0.12] accent-white"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {PHASE_CHAPTERS.map((ch) => {
            const active = phaseIndex === ch.index;
            return (
              <button
                key={ch.index}
                type="button"
                onClick={() => handleJumpToPhase(ch.startSec)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                  active
                    ? 'border-white/25 bg-white/[0.15] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                    : 'border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200'
                }`}
              >
                <span className="mr-1 font-mono text-[10px] opacity-60">{ch.index}</span>
                {ch.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
