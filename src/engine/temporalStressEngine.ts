import {
  SIGNAL_DEFINITIONS,
  DEFAULT_SENSITIVITY,
} from '../vision/signalExtractor';
import type {
  FrameSignals,
  ObservationWindowSec,
  SensitivityConfig,
  SignalId,
  SignalTemporalState,
  StressEvent,
  StressLevel,
  TemporalAssessment,
} from '../types/stress';

const ALL_SIGNAL_IDS = Object.keys(SIGNAL_DEFINITIONS) as SignalId[];
const RAW_ACTIVE_THRESHOLD = 0.32;
const DROPOUT_GRACE_MS = 450;

interface InternalSignalTracker {
  rawActiveSince: number | null;
  lastRawActiveAt: number | null;
  isConfirmed: boolean;
  confirmedAt: number | null;
  history: { timestamp: number; confirmed: boolean; intensity: number }[];
  episodeTimestamps: number[];
}

function clamp100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export class TemporalStressEngine {
  private windowMs: number;
  private sensitivity: SensitivityConfig;
  private trackers: Record<SignalId, InternalSignalTracker>;
  private smoothedScore = 8;
  private lastTimestamp: number | null = null;
  private highStressSince: number | null = null;
  private wasInHighStress = false;
  private lastAlertEmittedAt: number | null = null;
  private activeAlert: TemporalAssessment['activeAlert'] = null;
  private eventCounter = 0;

  constructor(
    windowSeconds: ObservationWindowSec = 30,
    sensitivity: SensitivityConfig = DEFAULT_SENSITIVITY
  ) {
    this.windowMs = windowSeconds * 1000;
    this.sensitivity = { ...sensitivity };
    this.trackers = this.createEmptyTrackers();
  }

  private createEmptyTrackers(): Record<SignalId, InternalSignalTracker> {
    const map = {} as Record<SignalId, InternalSignalTracker>;
    for (const id of ALL_SIGNAL_IDS) {
      map[id] = {
        rawActiveSince: null,
        lastRawActiveAt: null,
        isConfirmed: false,
        confirmedAt: null,
        history: [],
        episodeTimestamps: [],
      };
    }
    return map;
  }

  public setWindowSeconds(seconds: ObservationWindowSec): void {
    this.windowMs = seconds * 1000;
  }

  public setSensitivity(config: SensitivityConfig): void {
    this.sensitivity = { ...config };
  }

  public dismissAlert(): void {
    this.activeAlert = null;
  }

  public reset(): void {
    this.trackers = this.createEmptyTrackers();
    this.smoothedScore = 8;
    this.lastTimestamp = null;
    this.highStressSince = null;
    this.wasInHighStress = false;
    this.lastAlertEmittedAt = null;
    this.activeAlert = null;
  }

  public update(frame: FrameSignals): {
    assessment: TemporalAssessment;
    newEvents: StressEvent[];
  } {
    const now = frame.timestamp;
    const dtMs = this.lastTimestamp !== null ? Math.max(16, Math.min(1000, now - this.lastTimestamp)) : 100;
    this.lastTimestamp = now;

    const newEvents: StressEvent[] = [];
    const signalStates = {} as Record<SignalId, SignalTemporalState>;
    const activeConfirmedIds: SignalId[] = [];

    const windowStart = now - this.windowMs;
    const debounceMs = this.sensitivity.debounceMs;

    // 1. Update per-signal debounce & sliding window persistence
    for (const id of ALL_SIGNAL_IDS) {
      const tracker = this.trackers[id];
      const intensity = frame.intensities[id] ?? 0;
      const isRawActive = intensity >= RAW_ACTIVE_THRESHOLD;

      if (isRawActive) {
        if (tracker.rawActiveSince === null) {
          tracker.rawActiveSince = now;
        }
        tracker.lastRawActiveAt = now;

        if (!tracker.isConfirmed && now - tracker.rawActiveSince >= debounceMs) {
          tracker.isConfirmed = true;
          tracker.confirmedAt = now;
          tracker.episodeTimestamps.push(now);

          newEvents.push({
            id: `evt-${now}-${++this.eventCounter}`,
            timestamp: now,
            type: 'signal_confirmed',
            title: `${SIGNAL_DEFINITIONS[id].label} Confirmed`,
            detail: `Sustained for ${(debounceMs / 1000).toFixed(1)}s — added to rolling stress analysis.`,
            severity: SIGNAL_DEFINITIONS[id].weight >= 0.85 ? 'warning' : 'info',
            signalId: id,
            stressScore: Math.round(this.smoothedScore),
          });
        }
      } else {
        // Allow short landmark dropout grace before breaking a continuous bout
        if (
          tracker.lastRawActiveAt !== null &&
          now - tracker.lastRawActiveAt > DROPOUT_GRACE_MS
        ) {
          tracker.rawActiveSince = null;
          tracker.lastRawActiveAt = null;
          tracker.isConfirmed = false;
          tracker.confirmedAt = null;
        }
      }

      tracker.history.push({
        timestamp: now,
        confirmed: tracker.isConfirmed,
        intensity,
      });

      // Prune sliding window
      while (tracker.history.length > 0 && tracker.history[0].timestamp < windowStart) {
        tracker.history.shift();
      }
      while (tracker.episodeTimestamps.length > 0 && tracker.episodeTimestamps[0] < windowStart) {
        tracker.episodeTimestamps.shift();
      }

      const totalSamples = tracker.history.length;
      const confirmedSamples = tracker.history.filter((s) => s.confirmed).length;
      const persistenceRatio = totalSamples > 0 ? confirmedSamples / totalSamples : 0;

      if (tracker.isConfirmed) {
        activeConfirmedIds.push(id);
      }

      signalStates[id] = {
        id,
        label: SIGNAL_DEFINITIONS[id].label,
        category: SIGNAL_DEFINITIONS[id].category,
        instantIntensity: intensity,
        isRawActive,
        isConfirmed: tracker.isConfirmed,
        currentBoutMs: tracker.isConfirmed && tracker.confirmedAt ? now - tracker.confirmedAt : 0,
        persistenceRatio,
        episodeCount: tracker.episodeTimestamps.length,
      };
    }

    // 2. Compute category sub-scores (0..100) driven by confirmed persistence + intensity
    const computeCategoryScore = (ids: SignalId[]): number => {
      let maxWeighted = 0;
      let sumBonus = 0;
      for (const id of ids) {
        const st = signalStates[id];
        const def = SIGNAL_DEFINITIONS[id];
        const activeBoost = st.isConfirmed ? 0.55 + st.instantIntensity * 0.45 : st.instantIntensity * 0.18;
        const persistenceContribution = Math.min(1, st.persistenceRatio * 1.45);
        const episodeBonus = Math.min(0.25, Math.max(0, st.episodeCount - 1) * 0.1);

        const signalScore = Math.min(
          1,
          (activeBoost * 0.5 + persistenceContribution * 0.5 + episodeBonus) * def.weight
        );
        if (signalScore > maxWeighted) {
          maxWeighted = signalScore;
        }
        if (st.isConfirmed) {
          sumBonus += signalScore * 0.2;
        }
      }
      return clamp100(Math.min(1, maxWeighted + sumBonus * 0.35) * 100);
    };

    const postureScore = computeCategoryScore(['DESK_SLUMP', 'FORWARD_HUNCH', 'SHOULDER_TENSION']);
    const gestureScore = computeCategoryScore(['HAND_ON_FOREHEAD', 'HEAD_IN_HANDS', 'NECK_RUB']);
    const emotionScore = computeCategoryScore(['BROW_FURROW', 'TENSE_EXPRESSION', 'EYE_FATIGUE']);
    const movementScore = computeCategoryScore(['HIGH_FIDGETING']);

    // 3. Multi-modal synergy & sustained dominant signal escalation
    const activeCategories = new Set(
      activeConfirmedIds.map((id) => SIGNAL_DEFINITIONS[id].category)
    );
    const coOccurringModalities = activeCategories.size;

    let rawComposite =
      postureScore * 0.35 +
      gestureScore * 0.35 +
      emotionScore * 0.2 +
      movementScore * 0.1;

    if (coOccurringModalities >= 3) {
      rawComposite += 22;
    } else if (coOccurringModalities === 2) {
      rawComposite += 12;
    }

    // Dominant-signal escalation: if a strong indicator (e.g., desk slump or hand on forehead)
    // persists across the observation window, ensure score isn't overly diluted by calm categories
    const maxSingleCategory = Math.max(postureScore, gestureScore);
    if (maxSingleCategory >= 65) {
      rawComposite = Math.max(rawComposite, maxSingleCategory * 0.88);
    }
    rawComposite = Math.min(100, rawComposite);

    // 4. Asymmetric Exponential Moving Average (EMA) smoothing
    // Normalize smoothing rate to frame delta (~100ms reference)
    const timeFactor = Math.min(1, dtMs / 100);
    const alpha = rawComposite > this.smoothedScore ? 0.22 * timeFactor : 0.10 * timeFactor;
    this.smoothedScore = this.smoothedScore + alpha * (rawComposite - this.smoothedScore);
    const stressScore = clamp100(this.smoothedScore);

    const level: StressLevel =
      stressScore >= 65 ? 'high' : stressScore >= 35 ? 'moderate' : 'low';

    // 5. High-stress alert & recovery tracking
    if (stressScore >= 65) {
      if (this.highStressSince === null) {
        this.highStressSince = now;
      }
      if (now - this.highStressSince >= 3500) {
        this.wasInHighStress = true;
        const recommendation = this.buildRecommendation(activeConfirmedIds);
        if (!this.activeAlert) {
          this.activeAlert = {
            title: 'Sustained Stress Pattern Detected',
            recommendation,
            triggeredAt: now,
          };
        } else {
          this.activeAlert = {
            ...this.activeAlert,
            recommendation,
          };
        }

        if (this.lastAlertEmittedAt === null || now - this.lastAlertEmittedAt >= 20_000) {
          this.lastAlertEmittedAt = now;
          newEvents.push({
            id: `alert-${now}-${++this.eventCounter}`,
            timestamp: now,
            type: 'high_stress_alert',
            title: `High Stress Alert (${stressScore}/100)`,
            detail: recommendation,
            severity: 'critical',
            stressScore,
          });
        }
      }
    } else {
      this.highStressSince = null;
      if (this.wasInHighStress && stressScore < 32) {
        this.wasInHighStress = false;
        this.activeAlert = null;
        newEvents.push({
          id: `rec-${now}-${++this.eventCounter}`,
          timestamp: now,
          type: 'recovery',
          title: 'Posture & Stress Recovered',
          detail: 'Employee returned to neutral posture and relaxed baseline.',
          severity: 'info',
          stressScore,
        });
      }
    }

    return {
      assessment: {
        timestamp: now,
        stressScore,
        rawCompositeScore: clamp100(rawComposite),
        level,
        emotion: frame.emotion,
        subScores: {
          posture: postureScore,
          gesture: gestureScore,
          emotion: emotionScore,
          movement: movementScore,
        },
        signals: signalStates,
        activeConfirmedIds,
        coOccurringModalities,
        activeAlert: this.activeAlert,
      },
      newEvents,
    };
  }

  private buildRecommendation(activeIds: SignalId[]): string {
    const hasPosture = activeIds.some((id) =>
      ['DESK_SLUMP', 'FORWARD_HUNCH', 'SHOULDER_TENSION'].includes(id)
    );
    const hasForehead = activeIds.some((id) =>
      ['HAND_ON_FOREHEAD', 'HEAD_IN_HANDS'].includes(id)
    );
    const hasNeckRub = activeIds.includes('NECK_RUB');
    const hasEyeOrBrow = activeIds.some((id) =>
      ['EYE_FATIGUE', 'BROW_FURROW', 'TENSE_EXPRESSION'].includes(id)
    );

    if (hasPosture && hasForehead) {
      return 'Sustained desk slump and forehead/head-in-hands gestures detected — recommend a 3-minute stand-up stretch and hydration break.';
    }
    if (hasForehead) {
      return 'Repeated hand-on-forehead / cognitive strain gesture detected — consider stepping away from the screen for 2 minutes.';
    }
    if (hasNeckRub) {
      return 'Frequent neck rubbing or stiff-neck strain detected — pause for gentle neck rolls and shoulder relaxation.';
    }
    if (hasPosture) {
      return 'Prolonged slouching or shoulder tension detected — reset chair ergonomics and roll shoulders back.';
    }
    if (hasEyeOrBrow) {
      return 'Sustained facial tension / eye fatigue detected — follow the 20-20-20 rule (look 20 ft away for 20s).';
    }
    return 'Elevated strain sustained over the observation window — take a short breathing break.';
  }
}
