import { describe, expect, it } from 'vitest';
import { TemporalStressEngine } from '../../engine/temporalStressEngine';
import type { SignalId } from '../../types/stress';
import {
  DEFAULT_BASELINE,
  DEFAULT_SENSITIVITY,
  extractFrameSignals,
  type BlinkTrackerState,
  type MotionHistorySample,
} from '../../vision/signalExtractor';
import { generateDemoScene } from '../demoScenario';

describe('60-second Interactive Demo Scenario', () => {
  it('replaces mid-air fidgeting with anchored finger-drumming, neck rub, and temple massage across all 9 phases', () => {
    const engine = new TemporalStressEngine(15, DEFAULT_SENSITIVITY);
    const motionBuffer: MotionHistorySample[] = [];
    const blinkState: BlinkTrackerState = { wasClosed: false, blinkTimestamps: [] };

    const confirmedEver = new Set<SignalId>();
    let phase2MaxScore = 0;
    let phase4SawFingerDrum = false;
    let phase4StationaryWrists = true;
    let phase5SawNeckRub = false;
    let phase6SawTempleRub = false;
    let phase8PeakScore = 0;
    let phase8HasAlert = false;
    let endScore = 100;

    for (let ms = 0; ms <= 60_000; ms += 200) {
      const scene = generateDemoScene(ms, ms);
      const frame = extractFrameSignals(
        scene.input,
        DEFAULT_BASELINE,
        DEFAULT_SENSITIVITY,
        motionBuffer,
        blinkState
      );
      const { assessment } = engine.update(frame);

      for (const id of assessment.activeConfirmedIds) {
        confirmedEver.add(id);
      }

      if (ms <= 8_800) {
        phase2MaxScore = Math.max(phase2MaxScore, assessment.stressScore);
      }
      if (ms >= 16_000 && ms <= 20_000) {
        if (scene.fingerDrumAmount > 0.5) phase4SawFingerDrum = true;
        // Wrists stay anchored near desk during finger-drumming (no mid-air jumping)
        const lw = scene.input.poseLandmarks?.[15];
        const rw = scene.input.poseLandmarks?.[16];
        if (!lw || !rw || Math.abs(lw.y - 0.922) > 0.02 || Math.abs(rw.y - 0.922) > 0.02) {
          phase4StationaryWrists = false;
        }
      }
      if (ms >= 22_000 && ms <= 26_000 && scene.neckRubAmount > 0.5) {
        phase5SawNeckRub = true;
      }
      if (ms >= 28_000 && ms <= 32_000 && scene.templeRubAmount > 0.5) {
        phase6SawTempleRub = true;
      }
      if (ms >= 41_000 && ms <= 50_000) {
        phase8PeakScore = Math.max(phase8PeakScore, assessment.stressScore);
        if (assessment.activeAlert) phase8HasAlert = true;
      }
      if (ms >= 59_500) {
        endScore = assessment.stressScore;
      }
    }

    expect(phase2MaxScore).toBeLessThan(35);
    expect(phase4SawFingerDrum).toBe(true);
    expect(phase4StationaryWrists).toBe(true);
    expect(phase5SawNeckRub).toBe(true);
    expect(phase6SawTempleRub).toBe(true);

    expect(confirmedEver.has('FORWARD_HUNCH')).toBe(true);
    expect(confirmedEver.has('SHOULDER_TENSION')).toBe(true);
    expect(confirmedEver.has('HIGH_FIDGETING')).toBe(true);
    expect(confirmedEver.has('NECK_RUB')).toBe(true);
    expect(confirmedEver.has('BROW_FURROW')).toBe(true);
    expect(confirmedEver.has('TENSE_EXPRESSION')).toBe(true);
    expect(confirmedEver.has('HAND_ON_FOREHEAD')).toBe(true);
    expect(confirmedEver.has('EYE_FATIGUE')).toBe(true);
    expect(confirmedEver.has('HEAD_IN_HANDS')).toBe(true);
    expect(confirmedEver.has('DESK_SLUMP')).toBe(true);

    expect(phase8PeakScore).toBeGreaterThanOrEqual(65);
    expect(phase8HasAlert).toBe(true);
    expect(endScore).toBeLessThan(35);
  });
});
