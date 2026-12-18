import { describe, expect, it } from 'vitest';
import type { FrameSignals, SignalId } from '../../types/stress';
import { DEFAULT_SENSITIVITY } from '../../vision/signalExtractor';
import { TemporalStressEngine } from '../temporalStressEngine';

function makeFrame(
  timestamp: number,
  overrides: Partial<Record<SignalId, number>> = {}
): FrameSignals {
  return {
    timestamp,
    intensities: {
      DESK_SLUMP: 0,
      FORWARD_HUNCH: 0,
      SHOULDER_TENSION: 0,
      HAND_ON_FOREHEAD: 0,
      HEAD_IN_HANDS: 0,
      NECK_RUB: 0,
      BROW_FURROW: 0,
      TENSE_EXPRESSION: 0,
      EYE_FATIGUE: 0,
      HIGH_FIDGETING: 0,
      ...overrides,
    },
    emotion: overrides.DESK_SLUMP ? 'Fatigued / Overwhelmed' : 'Calm / Focused',
    diagnostics: {
      neckRatio: 0.56,
      earToShoulderRatio: 0.44,
      shoulderWidth: 0.34,
      headPitchDeg: 0,
      headRollDeg: 0,
      handForeheadMinDist: 0,
      handsNearFaceCount: 0,
      browFurrowScore: 0,
      mouthTensionScore: 0,
      eyeClosureScore: 0,
      yawnScore: 0,
      blinksPerMinute: 12,
      motionEnergy: 0,
      poseDetected: true,
      faceDetected: true,
      handsDetected: 0,
    },
  };
}

describe('TemporalStressEngine', () => {
  it('ignores brief momentary gestures shorter than the debounce threshold', () => {
    const engine = new TemporalStressEngine(15, {
      ...DEFAULT_SENSITIVITY,
      debounceMs: 1800,
    });

    // Touch forehead briefly for 1 second (1000ms < 1800ms)
    let assessment = engine.update(makeFrame(0)).assessment;
    for (let t = 200; t <= 1000; t += 200) {
      assessment = engine.update(makeFrame(t, { HAND_ON_FOREHEAD: 0.9 })).assessment;
    }
    expect(assessment.signals.HAND_ON_FOREHEAD.isConfirmed).toBe(false);

    // Drop hand and wait past dropout grace
    for (let t = 1200; t <= 2200; t += 200) {
      assessment = engine.update(makeFrame(t)).assessment;
    }
    expect(assessment.signals.HAND_ON_FOREHEAD.isConfirmed).toBe(false);
    expect(assessment.stressScore).toBeLessThan(35);
    expect(assessment.level).toBe('low');
  });

  it('escalates stress score and emits alert when slumped posture + forehead gesture persist', () => {
    const engine = new TemporalStressEngine(15, {
      ...DEFAULT_SENSITIVITY,
      debounceMs: 1600,
    });

    const collectedEvents = [];
    let latestAssessment = engine.update(makeFrame(0)).assessment;

    // Sustain DESK_SLUMP + HAND_ON_FOREHEAD + BROW_FURROW for 12 seconds
    for (let t = 200; t <= 12000; t += 200) {
      const { assessment, newEvents } = engine.update(
        makeFrame(t, {
          DESK_SLUMP: 0.85,
          HAND_ON_FOREHEAD: 0.9,
          BROW_FURROW: 0.75,
        })
      );
      latestAssessment = assessment;
      collectedEvents.push(...newEvents);
    }

    expect(latestAssessment.signals.DESK_SLUMP.isConfirmed).toBe(true);
    expect(latestAssessment.signals.HAND_ON_FOREHEAD.isConfirmed).toBe(true);
    expect(latestAssessment.coOccurringModalities).toBe(3);
    expect(latestAssessment.stressScore).toBeGreaterThanOrEqual(65);
    expect(latestAssessment.level).toBe('high');
    expect(latestAssessment.activeAlert).not.toBeNull();
    expect(collectedEvents.some((e) => e.type === 'high_stress_alert')).toBe(true);
  });

  it('smoothly recovers back to low stress when neutral posture is maintained', () => {
    const engine = new TemporalStressEngine(15, {
      ...DEFAULT_SENSITIVITY,
      debounceMs: 1000,
    });

    for (let t = 0; t <= 8000; t += 200) {
      engine.update(makeFrame(t, { DESK_SLUMP: 0.9, HEAD_IN_HANDS: 0.9 }));
    }

    // Resume upright calm posture for 16 seconds (flushing the 15s window)
    const recoveryEvents = [];
    let finalAssessment = engine.update(makeFrame(8200)).assessment;
    for (let t = 8400; t <= 25000; t += 200) {
      const { assessment, newEvents } = engine.update(makeFrame(t));
      finalAssessment = assessment;
      recoveryEvents.push(...newEvents);
    }

    expect(finalAssessment.stressScore).toBeLessThan(32);
    expect(finalAssessment.level).toBe('low');
    expect(finalAssessment.activeAlert).toBeNull();
    expect(recoveryEvents.some((e) => e.type === 'recovery')).toBe(true);
  });
});
