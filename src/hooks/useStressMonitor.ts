import { useCallback, useEffect, useRef, useState } from 'react';
import { TemporalStressEngine } from '../engine/temporalStressEngine';
import type { DemoAvatarId, Demo3DRenderer } from '../services/demo3DRenderer';
import { generateDemoScene, type DemoSceneState } from '../services/demoScenario';
import {
  clearAllStoredData,
  loadSavedEvents,
  loadSessions,
  saveEvents,
  saveSession,
} from '../services/sessionStorage';
import type {
  CalibrationBaseline,
  FrameSignals,
  ObservationWindowSec,
  SensitivityConfig,
  SessionRecord,
  SignalDiagnostics,
  SignalId,
  StressEvent,
  TemporalAssessment,
  TimelinePoint,
} from '../types/stress';
import { createBackgroundTicker } from '../utils/backgroundTimer';
import {
  buildNotificationRemedySummary,
  getNotificationPermission,
  requestNotificationPermission,
  sendStressNotification,
  type NotificationPermissionState,
} from '../utils/notifications';
import { playGentleAlertChime } from '../utils/soundChime';
import { drawVisionOverlay } from '../vision/canvasOverlay';
import { LandmarkSmoother } from '../vision/landmarkSmoother';
import { getSharedMediaPipeRunner } from '../vision/mediapipeRunner';
import {
  computeCalibrationBaseline,
  DEFAULT_BASELINE,
  DEFAULT_SENSITIVITY,
  extractFrameSignals,
  SIGNAL_DEFINITIONS,
  type BlinkTrackerState,
  type MotionHistorySample,
  type RawLandmarkInput,
} from '../vision/signalExtractor';

export type VideoSourceType = 'none' | 'webcam' | 'video' | 'demo';

export interface SessionStats {
  startedAt: number;
  sumStress: number;
  samples: number;
  peakStress: number;
  highStressMs: number;
  triggerCounts: Partial<Record<SignalId, number>>;
  events: StressEvent[];
  timeline: { timeLabel: string; stressScore: number }[];
}

interface CachedOverlayFrame {
  assessment: TemporalAssessment | null;
  frameSignals: FrameSignals | null;
  demoScene: DemoSceneState | null;
}

export interface UseStressMonitorOptions {
  onOpenBreakModal?: () => void;
}

const BG_PREF_KEY = 'pulseguard:background-enabled';
const NOTIF_PREF_KEY = 'pulseguard:notifications-enabled';

function loadBoolPref(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function saveBoolPref(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function useStressMonitor(options: UseStressMonitorOptions = {}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const engineRef = useRef<TemporalStressEngine>(new TemporalStressEngine(30, DEFAULT_SENSITIVITY));
  const smootherRef = useRef<LandmarkSmoother>(new LandmarkSmoother());
  const demo3DRendererRef = useRef<Demo3DRenderer | null>(null);
  const motionBufferRef = useRef<MotionHistorySample[]>([]);
  const blinkStateRef = useRef<BlinkTrackerState>({ wasClosed: false, blinkTimestamps: [] });
  const streamRef = useRef<MediaStream | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const bgTickerRef = useRef<{ stop: () => void } | null>(null);
  const visibilityCleanupRef = useRef<(() => void) | null>(null);
  const onOpenBreakModalRef = useRef(options.onOpenBreakModal);

  useEffect(() => {
    onOpenBreakModalRef.current = options.onOpenBreakModal;
  }, [options.onOpenBreakModal]);

  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [modelMessage, setModelMessage] = useState<string>('Initializing AI models...');
  const [sourceType, setSourceType] = useState<VideoSourceType>('none');
  const [isPaused, setIsPaused] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [traceOnly, setTraceOnly] = useState(false);
  const [soundChimeEnabled, setSoundChimeEnabled] = useState(false);
  const [backgroundEnabled, setBackgroundEnabledState] = useState<boolean>(() =>
    loadBoolPref(BG_PREF_KEY)
  );
  const [isRunningInBackground, setIsRunningInBackground] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermission());
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    () => getNotificationPermission() === 'granted' && loadBoolPref(NOTIF_PREF_KEY)
  );
  const [isPipActive, setIsPipActive] = useState(false);
  const pipSupported =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean((document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled);
  const [demoAvatar, setDemoAvatar] = useState<DemoAvatarId>('male');
  const [isDemoLoading, setIsDemoLoading] = useState(false);

  const [windowSeconds, setWindowSecondsState] = useState<ObservationWindowSec>(30);
  const [sensitivity, setSensitivityState] = useState<SensitivityConfig>(DEFAULT_SENSITIVITY);
  const [baseline, setBaseline] = useState<CalibrationBaseline>(DEFAULT_BASELINE);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrationSecondsLeft, setCalibrationSecondsLeft] = useState(0);

  const [assessment, setAssessment] = useState<TemporalAssessment | null>(null);
  const [diagnostics, setDiagnostics] = useState<SignalDiagnostics | null>(null);
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [events, setEvents] = useState<StressEvent[]>(() => loadSavedEvents());
  const [sessions, setSessions] = useState<SessionRecord[]>(() => loadSessions());

  // Mutable refs accessed inside animation loop
  const sourceTypeRef = useRef<VideoSourceType>('none');
  const isPausedRef = useRef(false);
  const showLandmarksRef = useRef(true);
  const traceOnlyRef = useRef(false);
  const soundChimeRef = useRef(false);
  const backgroundEnabledRef = useRef(backgroundEnabled);
  const notificationsEnabledRef = useRef(notificationsEnabled);
  const baselineRef = useRef<CalibrationBaseline>(DEFAULT_BASELINE);
  const sensitivityRef = useRef<SensitivityConfig>(DEFAULT_SENSITIVITY);
  const calibratingUntilRef = useRef<number | null>(null);
  const calibrationSamplesRef = useRef<RawLandmarkInput[]>([]);
  const sessionStatsRef = useRef<SessionStats | null>(null);
  const lastSampleTickRef = useRef<number>(0);
  const demoElapsedRef = useRef<number>(0);
  const cachedOverlayRef = useRef<CachedOverlayFrame>({
    assessment: null,
    frameSignals: null,
    demoScene: null,
  });

  useEffect(() => {
    sourceTypeRef.current = sourceType;
  }, [sourceType]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    showLandmarksRef.current = showLandmarks;
  }, [showLandmarks]);

  useEffect(() => {
    traceOnlyRef.current = traceOnly;
  }, [traceOnly]);

  useEffect(() => {
    soundChimeRef.current = soundChimeEnabled;
  }, [soundChimeEnabled]);

  useEffect(() => {
    backgroundEnabledRef.current = backgroundEnabled;
    saveBoolPref(BG_PREF_KEY, backgroundEnabled);
  }, [backgroundEnabled]);

  useEffect(() => {
    notificationsEnabledRef.current = notificationsEnabled;
    saveBoolPref(NOTIF_PREF_KEY, notificationsEnabled);
  }, [notificationsEnabled]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onEnter = () => setIsPipActive(true);
    const onLeave = () => setIsPipActive(false);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, []);

  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
    engineRef.current.setSensitivity(sensitivity);
  }, [sensitivity]);

  const ensureModelsLoaded = useCallback(async () => {
    const runner = getSharedMediaPipeRunner();
    if (runner.isReady()) {
      setModelStatus('ready');
      setModelMessage('Vision models ready');
      return true;
    }
    setModelStatus('loading');
    try {
      await runner.init((msg) => setModelMessage(msg));
      setModelStatus('ready');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load MediaPipe vision models.';
      setModelStatus('error');
      setModelMessage(msg);
      setErrorMessage(msg);
      return false;
    }
  }, []);

  useEffect(() => {
    void ensureModelsLoaded();
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      bgTickerRef.current?.stop();
      bgTickerRef.current = null;
      visibilityCleanupRef.current?.();
      visibilityCleanupRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      demo3DRendererRef.current?.dispose();
      demo3DRendererRef.current = null;
    };
  }, [ensureModelsLoaded]);

  const finalizeCurrentSession = useCallback(
    (endedSource: VideoSourceType, windowSec: ObservationWindowSec) => {
      const stats = sessionStatsRef.current;
      if (!stats || stats.samples < 5 || endedSource === 'none') {
        sessionStatsRef.current = null;
        return;
      }
      const endedAt = Date.now();
      const durationSec = Math.max(1, Math.round((endedAt - stats.startedAt) / 1000));
      if (durationSec < 4) {
        sessionStatsRef.current = null;
        return;
      }

      const topTriggers = Object.entries(stats.triggerCounts)
        .map(([id, count]) => ({
          id: id as SignalId,
          label: SIGNAL_DEFINITIONS[id as SignalId].shortLabel,
          count: count ?? 0,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 4);

      const record: SessionRecord = {
        id: `sess-${stats.startedAt}`,
        startedAt: stats.startedAt,
        endedAt,
        durationSec,
        windowSeconds: windowSec,
        avgStressScore: Math.round(stats.sumStress / stats.samples),
        peakStressScore: stats.peakStress,
        highStressDurationSec: Math.round(stats.highStressMs / 1000),
        topTriggers,
        eventsCount: stats.events.length,
        sourceType: endedSource,
        events: stats.events.slice(0, 40),
        timeline: stats.timeline.slice(-120),
      };

      const updated = saveSession(record);
      setSessions(updated);
      sessionStatsRef.current = null;
    },
    []
  );

  const stopMediaTracks = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    bgTickerRef.current?.stop();
    bgTickerRef.current = null;
    visibilityCleanupRef.current?.();
    visibilityCleanupRef.current = null;
    setIsRunningInBackground(false);
    if (typeof document !== 'undefined' && document.pictureInPictureElement) {
      void document.exitPictureInPicture().catch(() => undefined);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
      video.removeAttribute('src');
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    demo3DRendererRef.current?.dispose();
    demo3DRendererRef.current = null;
    smootherRef.current.reset();
    cachedOverlayRef.current = { assessment: null, frameSignals: null, demoScene: null };
  }, []);

  const processExtractedFrame = useCallback(
    (
      input: RawLandmarkInput,
      dtMs: number,
      wallNow: number,
      lastUiSyncRef: { value: number },
      lastChartRef: { value: number },
      demoScene: DemoSceneState | null
    ) => {
      smootherRef.current.setTargets(
        input.poseLandmarks,
        input.faceLandmarks,
        input.handLandmarks ?? []
      );

      if (calibratingUntilRef.current !== null) {
        calibrationSamplesRef.current.push(input);
        const remainingMs = calibratingUntilRef.current - wallNow;
        setCalibrationSecondsLeft(Math.max(1, Math.ceil(remainingMs / 1000)));

        cachedOverlayRef.current = {
          assessment: null,
          frameSignals: null,
          demoScene,
        };

        if (remainingMs <= 0) {
          const newBaseline = computeCalibrationBaseline(calibrationSamplesRef.current);
          calibratingUntilRef.current = null;
          calibrationSamplesRef.current = [];
          setIsCalibrating(false);
          setCalibrationSecondsLeft(0);
          if (newBaseline) {
            setBaseline(newBaseline);
          }
        }
        return;
      }

      const frameSignals = extractFrameSignals(
        input,
        baselineRef.current,
        sensitivityRef.current,
        motionBufferRef.current,
        blinkStateRef.current
      );

      const { assessment: nextAssessment, newEvents } = engineRef.current.update(frameSignals);

      cachedOverlayRef.current = {
        assessment: nextAssessment,
        frameSignals,
        demoScene,
      };

      if (sessionStatsRef.current) {
        const st = sessionStatsRef.current;
        st.sumStress += nextAssessment.stressScore;
        st.samples += 1;
        if (nextAssessment.stressScore > st.peakStress) {
          st.peakStress = nextAssessment.stressScore;
        }
        if (nextAssessment.level === 'high') {
          st.highStressMs += dtMs;
        }
        for (const ev of newEvents) {
          if (ev.type === 'signal_confirmed' && ev.signalId) {
            st.triggerCounts[ev.signalId] = (st.triggerCounts[ev.signalId] ?? 0) + 1;
          }
          st.events.unshift(ev);
        }
      }

      if (newEvents.length > 0) {
        const alertEvent = newEvents.find((e) => e.type === 'high_stress_alert');
        if (alertEvent) {
          if (soundChimeRef.current) {
            playGentleAlertChime();
          }
          if (notificationsEnabledRef.current) {
            sendStressNotification({
              title: `PulseGuard · High Stress (${nextAssessment.stressScore}/100)`,
              body: buildNotificationRemedySummary(
                nextAssessment.activeConfirmedIds,
                alertEvent.detail
              ),
              tag: 'pulseguard-high-stress',
              onClick: () => onOpenBreakModalRef.current?.(),
            });
          }
        }
        setEvents((prev) => {
          const merged = [...newEvents.reverse(), ...prev].slice(0, 80);
          saveEvents(merged);
          return merged;
        });
      }

      if (wallNow - lastUiSyncRef.value >= 180) {
        lastUiSyncRef.value = wallNow;
        setAssessment(nextAssessment);
        setDiagnostics(frameSignals.diagnostics);
      }

      if (wallNow - lastChartRef.value >= 1000) {
        lastChartRef.value = wallNow;
        const d = new Date(wallNow);
        const timeLabel = d.toLocaleTimeString([], {
          minute: '2-digit',
          second: '2-digit',
        });
        const point: TimelinePoint = {
          timestamp: wallNow,
          timeLabel,
          stressScore: nextAssessment.stressScore,
          postureScore: nextAssessment.subScores.posture,
          gestureScore: nextAssessment.subScores.gesture,
          emotionScore: nextAssessment.subScores.emotion,
          movementScore: nextAssessment.subScores.movement,
        };
        if (sessionStatsRef.current) {
          sessionStatsRef.current.timeline.push({
            timeLabel,
            stressScore: nextAssessment.stressScore,
          });
        }
        setTimeline((prev) => [...prev.slice(-179), point]);
      }
    },
    []
  );

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    bgTickerRef.current?.stop();
    bgTickerRef.current = null;
    visibilityCleanupRef.current?.();
    visibilityCleanupRef.current = null;

    let lastInferPerfAt = 0;
    let lastDemoStepPerfAt = performance.now();
    const lastUiSyncRef = { value: 0 };
    const lastChartRef = { value: 0 };
    let inferCount = 0;
    let fpsWindowStart = performance.now();
    let currentInferFps = 0;

    const runStep = (drawFrame: boolean) => {
      const canvas = canvasRef.current;
      const perfNow = performance.now();
      const wallNow = Date.now();
      const isDemo = sourceTypeRef.current === 'demo';

      if (isDemo) {
        if (canvas && (canvas.width !== 960 || canvas.height !== 540)) {
          canvas.width = 960;
          canvas.height = 540;
        }
        const frameDt = Math.min(500, perfNow - lastDemoStepPerfAt);
        lastDemoStepPerfAt = perfNow;

        if (!isPausedRef.current) {
          demoElapsedRef.current += frameDt;
          const scene = generateDemoScene(demoElapsedRef.current, wallNow);
          if (perfNow - lastInferPerfAt >= (drawFrame ? 66 : 250)) {
            const dtMs = lastSampleTickRef.current ? Math.min(1000, wallNow - lastSampleTickRef.current) : 66;
            lastInferPerfAt = perfNow;
            lastSampleTickRef.current = wallNow;
            processExtractedFrame(scene.input, dtMs, wallNow, lastUiSyncRef, lastChartRef, scene);
          } else {
            cachedOverlayRef.current = {
              ...cachedOverlayRef.current,
              demoScene: scene,
            };
          }
        }

        if (!drawFrame || !canvas) return;
        const scene =
          cachedOverlayRef.current.demoScene ?? generateDemoScene(demoElapsedRef.current, wallNow);
        const rendered3D = demo3DRendererRef.current?.render(
          scene,
          canvas.width,
          canvas.height
        );

        const smoothed = smootherRef.current.step(0.45);
        drawVisionOverlay(canvas, {
          demoScene: scene,
          demo3DCanvas: rendered3D?.canvas ?? null,
          demoProjected: rendered3D?.projected ?? null,
          traceOnly: traceOnlyRef.current,
          mirror: false,
          showLandmarks: calibratingUntilRef.current !== null ? true : showLandmarksRef.current,
          poseLandmarks: rendered3D?.projected?.poseLandmarks ?? smoothed.poseLandmarks,
          faceLandmarks: smoothed.faceLandmarks,
          handLandmarks: rendered3D?.projected?.handLandmarks ?? smoothed.handLandmarks,
          assessment: cachedOverlayRef.current.assessment,
          frameSignals: cachedOverlayRef.current.frameSignals,
        });
        return;
      }

      const video = videoRef.current;
      const runner = getSharedMediaPipeRunner();
      if (!video) return;
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;

      if (canvas && (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const minInferInterval = drawFrame ? 66 : 250;
      if (!isPausedRef.current && !video.paused && runner.isReady() && perfNow - lastInferPerfAt >= minInferInterval) {
        const dtMs = lastSampleTickRef.current ? Math.min(1000, wallNow - lastSampleTickRef.current) : 66;
        lastInferPerfAt = perfNow;
        lastSampleTickRef.current = wallNow;

        try {
          const detected = runner.detectFrame(video, wallNow, perfNow);
          if (detected) {
            inferCount += 1;
            if (perfNow - fpsWindowStart >= 1000) {
              currentInferFps = Math.round((inferCount * 1000) / (perfNow - fpsWindowStart));
              inferCount = 0;
              fpsWindowStart = perfNow;
            }
            processExtractedFrame(detected.input, dtMs, wallNow, lastUiSyncRef, lastChartRef, null);
          }
        } catch (err) {
          console.warn('Frame inference error (recovered):', err);
        }
      }

      if (!drawFrame || !canvas) return;
      const smoothed = smootherRef.current.step(0.38);
      drawVisionOverlay(canvas, {
        video,
        traceOnly: traceOnlyRef.current,
        mirror: sourceTypeRef.current === 'webcam',
        showLandmarks: calibratingUntilRef.current !== null ? true : showLandmarksRef.current,
        poseLandmarks: smoothed.poseLandmarks,
        faceLandmarks: smoothed.faceLandmarks,
        handLandmarks: smoothed.handLandmarks,
        assessment: cachedOverlayRef.current.assessment,
        frameSignals: cachedOverlayRef.current.frameSignals,
        fps: currentInferFps,
      });
    };

    const startForegroundLoop = () => {
      bgTickerRef.current?.stop();
      bgTickerRef.current = null;
      setIsRunningInBackground(false);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      const tick = () => {
        rafRef.current = requestAnimationFrame(tick);
        runStep(true);
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    const startBackgroundLoop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      bgTickerRef.current?.stop();
      bgTickerRef.current = createBackgroundTicker(() => {
        if (sourceTypeRef.current === 'none') return;
        runStep(false);
      }, 300);
      setIsRunningInBackground(true);
    };

    const syncVisibilityMode = () => {
      if (sourceTypeRef.current === 'none') return;
      if (document.hidden) {
        if (backgroundEnabledRef.current) {
          startBackgroundLoop();
        } else {
          setIsRunningInBackground(false);
        }
      } else {
        if (videoRef.current && sourceTypeRef.current !== 'demo' && !isPausedRef.current) {
          void videoRef.current.play().catch(() => undefined);
        }
        lastDemoStepPerfAt = performance.now();
        startForegroundLoop();
      }
    };

    document.addEventListener('visibilitychange', syncVisibilityMode);
    visibilityCleanupRef.current = () => {
      document.removeEventListener('visibilitychange', syncVisibilityMode);
    };

    if (document.hidden && backgroundEnabledRef.current) {
      startBackgroundLoop();
    } else {
      startForegroundLoop();
    }
  }, [processExtractedFrame]);

  const resetActiveMonitoringState = useCallback(() => {
    engineRef.current.reset();
    smootherRef.current.reset();
    motionBufferRef.current = [];
    blinkStateRef.current = { wasClosed: false, blinkTimestamps: [] };
    lastSampleTickRef.current = 0;
    demoElapsedRef.current = 0;
    cachedOverlayRef.current = { assessment: null, frameSignals: null, demoScene: null };
    setAssessment(null);
    setDiagnostics(null);
    setTimeline([]);
  }, []);

  const startWebcam = useCallback(async () => {
    setErrorMessage(null);
    const loaded = await ensureModelsLoaded();
    if (!loaded) return;

    finalizeCurrentSession(sourceTypeRef.current, windowSeconds);
    stopMediaTracks();
    resetActiveMonitoringState();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;

      video.srcObject = stream;
      video.loop = false;
      video.muted = true;
      video.playsInline = true;
      sourceTypeRef.current = 'webcam';
      setSourceType('webcam');
      setIsPaused(false);
      await video.play();

      if (canvasRef.current && video.videoWidth > 0 && video.videoHeight > 0) {
        canvasRef.current.width = video.videoWidth;
        canvasRef.current.height = video.videoHeight;
      }

      sessionStatsRef.current = {
        startedAt: Date.now(),
        sumStress: 0,
        samples: 0,
        peakStress: 0,
        highStressMs: 0,
        triggerCounts: {},
        events: [],
        timeline: [],
      };

      startLoop();
    } catch (err) {
      const msg =
        err instanceof Error
          ? `Camera access failed (${err.message}). Try Interactive Demo or upload a video clip.`
          : 'Unable to access webcam. Try Interactive Demo or upload a demo video.';
      setErrorMessage(msg);
      sourceTypeRef.current = 'none';
      setSourceType('none');
    }
  }, [
    ensureModelsLoaded,
    finalizeCurrentSession,
    resetActiveMonitoringState,
    startLoop,
    stopMediaTracks,
    windowSeconds,
  ]);

  const loadVideoFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      const loaded = await ensureModelsLoaded();
      if (!loaded) return;

      finalizeCurrentSession(sourceTypeRef.current, windowSeconds);
      stopMediaTracks();
      resetActiveMonitoringState();

      const objectUrl = URL.createObjectURL(file);
      videoUrlRef.current = objectUrl;
      const video = videoRef.current;
      if (!video) return;

      video.srcObject = null;
      video.src = objectUrl;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;

      try {
        sourceTypeRef.current = 'video';
        setSourceType('video');
        setIsPaused(false);
        await video.play();
        if (canvasRef.current && video.videoWidth > 0 && video.videoHeight > 0) {
          canvasRef.current.width = video.videoWidth;
          canvasRef.current.height = video.videoHeight;
        }
        sessionStatsRef.current = {
          startedAt: Date.now(),
          sumStress: 0,
          samples: 0,
          peakStress: 0,
          highStressMs: 0,
          triggerCounts: {},
          events: [],
          timeline: [],
        };
        startLoop();
      } catch (err) {
        const msg =
          err instanceof Error ? `Could not play video file: ${err.message}` : 'Video playback failed.';
        setErrorMessage(msg);
        sourceTypeRef.current = 'none';
        setSourceType('none');
      }
    },
    [
      ensureModelsLoaded,
      finalizeCurrentSession,
      resetActiveMonitoringState,
      startLoop,
      stopMediaTracks,
      windowSeconds,
    ]
  );

  const startDemoScenario = useCallback(async (avatarId?: DemoAvatarId) => {
    setErrorMessage(null);
    finalizeCurrentSession(sourceTypeRef.current, windowSeconds);
    stopMediaTracks();
    resetActiveMonitoringState();

    const chosenAvatar = avatarId ?? demoAvatar;
    sourceTypeRef.current = 'demo';
    setSourceType('demo');
    setIsPaused(false);
    setIsDemoLoading(true);

    sessionStatsRef.current = {
      startedAt: Date.now(),
      sumStress: 0,
      samples: 0,
      peakStress: 0,
      highStressMs: 0,
      triggerCounts: {},
      events: [],
      timeline: [],
    };

    try {
      const { Demo3DRenderer } = await import('../services/demo3DRenderer');
      const renderer = new Demo3DRenderer(960, 540);
      demo3DRendererRef.current = renderer;
      startLoop();
      await renderer.loadAvatar(chosenAvatar);
    } catch (err) {
      console.warn('3D GLB avatar unavailable, using fallback backdrop:', err);
      startLoop();
    } finally {
      setIsDemoLoading(false);
    }
  }, [demoAvatar, finalizeCurrentSession, resetActiveMonitoringState, startLoop, stopMediaTracks, windowSeconds]);

  const changeDemoAvatar = useCallback(async (nextAvatar: DemoAvatarId) => {
    setDemoAvatar(nextAvatar);
    if (sourceTypeRef.current === 'demo' && demo3DRendererRef.current) {
      setIsDemoLoading(true);
      try {
        await demo3DRendererRef.current.loadAvatar(nextAvatar);
      } finally {
        setIsDemoLoading(false);
      }
    }
  }, []);

  const stopMonitor = useCallback(() => {
    finalizeCurrentSession(sourceTypeRef.current, windowSeconds);
    stopMediaTracks();
    sourceTypeRef.current = 'none';
    setSourceType('none');
    setIsPaused(false);
    setIsCalibrating(false);
    calibratingUntilRef.current = null;
  }, [finalizeCurrentSession, stopMediaTracks, windowSeconds]);

  const togglePause = useCallback(async () => {
    if (sourceTypeRef.current === 'none') return;
    if (sourceTypeRef.current === 'demo') {
      setIsPaused((p) => !p);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (isPausedRef.current) {
      await video.play();
      setIsPaused(false);
    } else {
      video.pause();
      setIsPaused(true);
    }
  }, []);

  const startCalibration = useCallback(() => {
    if (sourceTypeRef.current === 'none') return;
    calibrationSamplesRef.current = [];
    calibratingUntilRef.current = Date.now() + 5000;
    setIsCalibrating(true);
    setCalibrationSecondsLeft(5);
  }, []);

  const setWindowSeconds = useCallback((sec: ObservationWindowSec) => {
    setWindowSecondsState(sec);
    engineRef.current.setWindowSeconds(sec);
  }, []);

  const setSensitivity = useCallback((next: SensitivityConfig) => {
    setSensitivityState(next);
  }, []);

  const dismissAlert = useCallback(() => {
    engineRef.current.dismissAlert();
    setAssessment((prev) => (prev ? { ...prev, activeAlert: null } : prev));
  }, []);

  const setBackgroundEnabled = useCallback((next: boolean) => {
    setBackgroundEnabledState(next);
    backgroundEnabledRef.current = next;
    saveBoolPref(BG_PREF_KEY, next);
  }, []);

  const togglePictureInPicture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || sourceTypeRef.current === 'none' || sourceTypeRef.current === 'demo') return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof video.requestPictureInPicture === 'function') {
        await video.requestPictureInPicture();
      }
    } catch (err) {
      console.warn('Picture-in-Picture unavailable:', err);
    }
  }, []);

  const toggleNotifications = useCallback(async () => {
    if (notificationsEnabledRef.current) {
      setNotificationsEnabled(false);
      return;
    }
    const perm = getNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setNotificationsEnabled(true);
      return;
    }
    if (perm === 'default') {
      const next = await requestNotificationPermission();
      setNotificationPermission(next);
      setNotificationsEnabled(next === 'granted');
    }
  }, []);

  const sendTestNotification = useCallback(() => {
    if (getNotificationPermission() !== 'granted') return;
    sendStressNotification({
      title: 'PulseGuard · High Stress Alert (Test)',
      body: buildNotificationRemedySummary(
        ['HAND_ON_FOREHEAD', 'NECK_RUB'],
        'Sample alert: sustained stress posture detected.'
      ),
      tag: 'pulseguard-test-alert',
      onClick: () => onOpenBreakModalRef.current?.(),
    });
  }, []);

  const clearHistory = useCallback(() => {
    clearAllStoredData();
    setSessions([]);
    setEvents([]);
  }, []);

  return {
    videoRef,
    canvasRef,
    modelStatus,
    modelMessage,
    sourceType,
    isPaused,
    errorMessage,
    showLandmarks,
    setShowLandmarks,
    traceOnly,
    setTraceOnly,
    soundChimeEnabled,
    setSoundChimeEnabled,
    backgroundEnabled,
    setBackgroundEnabled,
    isRunningInBackground,
    pipSupported,
    isPipActive,
    togglePictureInPicture,
    notificationsEnabled,
    notificationPermission,
    toggleNotifications,
    sendTestNotification,
    demoAvatar,
    isDemoLoading,
    changeDemoAvatar,
    windowSeconds,
    setWindowSeconds,
    sensitivity,
    setSensitivity,
    baseline,
    isCalibrating,
    calibrationSecondsLeft,
    assessment,
    diagnostics,
    timeline,
    events,
    sessions,
    startWebcam,
    loadVideoFile,
    startDemoScenario,
    stopMonitor,
    togglePause,
    startCalibration,
    dismissAlert,
    clearHistory,
  };
}
