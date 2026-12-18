import { describe, expect, it } from 'vitest';
import type { Point2D } from '../../types/stress';
import {
  DEFAULT_BASELINE,
  DEFAULT_SENSITIVITY,
  extractFrameSignals,
  type MotionHistorySample,
  type RawLandmarkInput,
} from '../signalExtractor';

function makeNeutralPose(): Point2D[] {
  const pts: Point2D[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.7, visibility: 1 }));
  // Nose at y=0.35, Ears at y=0.36, Shoulders at y=0.55 with width 0.34
  // neckRatio = (0.55 - 0.35) / 0.34 = 0.588 (matches DEFAULT_BASELINE ~0.56)
  pts[0] = { x: 0.5, y: 0.35, visibility: 1 };
  pts[7] = { x: 0.43, y: 0.36, visibility: 1 };
  pts[8] = { x: 0.57, y: 0.36, visibility: 1 };
  pts[11] = { x: 0.33, y: 0.55, visibility: 1 };
  pts[12] = { x: 0.67, y: 0.55, visibility: 1 };
  pts[15] = { x: 0.32, y: 0.85, visibility: 1 };
  pts[16] = { x: 0.68, y: 0.85, visibility: 1 };
  return pts;
}

function makeNeutralFace(): Point2D[] {
  const pts: Point2D[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.36 }));
  pts[10] = { x: 0.5, y: 0.25 }; // forehead top
  pts[151] = { x: 0.5, y: 0.28 }; // forehead mid
  pts[9] = { x: 0.5, y: 0.31 }; // glabella
  pts[54] = { x: 0.44, y: 0.29 }; // left temple
  pts[284] = { x: 0.56, y: 0.29 }; // right temple
  pts[234] = { x: 0.42, y: 0.36 }; // left cheek
  pts[454] = { x: 0.58, y: 0.36 }; // right cheek (faceWidth = 0.16)
  pts[33] = { x: 0.46, y: 0.32 }; // right eye outer
  pts[263] = { x: 0.54, y: 0.32 }; // left eye outer
  pts[1] = { x: 0.5, y: 0.37 }; // nose tip
  pts[152] = { x: 0.5, y: 0.45 }; // chin
  return pts;
}

function makeHandAt(center: Point2D): Point2D[] {
  return Array.from({ length: 21 }, (_, idx) => ({
    x: center.x + (idx % 3) * 0.005,
    y: center.y + Math.floor(idx / 5) * 0.005,
  }));
}

describe('extractFrameSignals', () => {
  it('reports near-zero stress intensities for upright neutral posture and calm face', () => {
    const input: RawLandmarkInput = {
      timestamp: 1000,
      poseLandmarks: makeNeutralPose(),
      faceLandmarks: makeNeutralFace(),
      faceBlendshapes: [
        { categoryName: 'browDownLeft', score: 0.05 },
        { categoryName: 'browDownRight', score: 0.05 },
        { categoryName: 'mouthFrownLeft', score: 0.03 },
        { categoryName: 'mouthFrownRight', score: 0.03 },
        { categoryName: 'eyeBlinkLeft', score: 0.08 },
        { categoryName: 'eyeBlinkRight', score: 0.08 },
      ],
      handLandmarks: [],
    };

    const motionBuffer: MotionHistorySample[] = [];
    const signals = extractFrameSignals(input, DEFAULT_BASELINE, DEFAULT_SENSITIVITY, motionBuffer);

    expect(signals.intensities.DESK_SLUMP).toBe(0);
    expect(signals.intensities.HAND_ON_FOREHEAD).toBe(0);
    expect(signals.intensities.BROW_FURROW).toBe(0);
    expect(signals.emotion).toBe('Calm / Focused');
  });

  it('detects DESK_SLUMP when head drops sharply toward shoulder/desk line', () => {
    const slumpedPose = makeNeutralPose();
    // Nose drops down to shoulder line (y = 0.53)
    slumpedPose[0] = { x: 0.5, y: 0.53, visibility: 1 };

    const signals = extractFrameSignals(
      {
        timestamp: 2000,
        poseLandmarks: slumpedPose,
        faceLandmarks: makeNeutralFace(),
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );

    expect(signals.intensities.DESK_SLUMP).toBeGreaterThan(0.6);
  });

  it('detects HAND_ON_FOREHEAD and HEAD_IN_HANDS based on forehead proximity', () => {
    const face = makeNeutralFace();
    const oneHandOnForehead = [makeHandAt({ x: 0.5, y: 0.28 })];

    const singleHandSignals = extractFrameSignals(
      {
        timestamp: 3000,
        poseLandmarks: makeNeutralPose(),
        faceLandmarks: face,
        handLandmarks: oneHandOnForehead,
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );

    expect(singleHandSignals.intensities.HAND_ON_FOREHEAD).toBeGreaterThan(0.7);
    expect(singleHandSignals.intensities.HEAD_IN_HANDS).toBe(0);

    const bothHandsOnFace = [
      makeHandAt({ x: 0.44, y: 0.30 }),
      makeHandAt({ x: 0.56, y: 0.30 }),
    ];

    const twoHandsSignals = extractFrameSignals(
      {
        timestamp: 3200,
        poseLandmarks: makeNeutralPose(),
        faceLandmarks: face,
        handLandmarks: bothHandsOnFace,
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );

    expect(twoHandsSignals.intensities.HEAD_IN_HANDS).toBeGreaterThan(0.7);
  });

  it('detects BROW_FURROW and EYE_FATIGUE from MediaPipe facial blendshapes', () => {
    const signals = extractFrameSignals(
      {
        timestamp: 4000,
        poseLandmarks: makeNeutralPose(),
        faceLandmarks: makeNeutralFace(),
        faceBlendshapes: [
          { categoryName: 'browDownLeft', score: 0.65 },
          { categoryName: 'browDownRight', score: 0.62 },
          { categoryName: 'browInnerUp', score: 0.3 },
          { categoryName: 'eyeBlinkLeft', score: 0.88 },
          { categoryName: 'eyeBlinkRight', score: 0.86 },
        ],
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );

    expect(signals.intensities.BROW_FURROW).toBeGreaterThan(0.6);
    expect(signals.intensities.EYE_FATIGUE).toBeGreaterThan(0.6);
    expect(signals.emotion).toBe('Fatigued / Overwhelmed');
  });

  it('detects HIGH_FIDGETING when wrists and nose move rapidly across frames', () => {
    const motionBuffer: MotionHistorySample[] = [];
    let lastSignals = extractFrameSignals(
      { timestamp: 0, poseLandmarks: makeNeutralPose() },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      motionBuffer
    );

    for (let i = 1; i <= 8; i++) {
      const p = makeNeutralPose();
      const offset = i % 2 === 0 ? 0.12 : -0.12;
      p[15] = { x: 0.32 + offset, y: 0.72 + offset * 0.5, visibility: 1 };
      p[16] = { x: 0.68 - offset, y: 0.72 - offset * 0.5, visibility: 1 };
      lastSignals = extractFrameSignals(
        { timestamp: i * 250, poseLandmarks: p },
        DEFAULT_BASELINE,
        DEFAULT_SENSITIVITY,
        motionBuffer
      );
    }

    expect(lastSignals.intensities.HIGH_FIDGETING).toBeGreaterThan(0.5);
  });

  it('ignores casual chin-rest below nose line and detects sideways head-roll slump + yawns', () => {
    const face = makeNeutralFace();
    // Hand resting below nose/mouth under chin (y=0.45) should NOT trigger HAND_ON_FOREHEAD
    const chinHand = [makeHandAt({ x: 0.5, y: 0.45 })];
    const chinSignals = extractFrameSignals(
      {
        timestamp: 5000,
        poseLandmarks: makeNeutralPose(),
        faceLandmarks: face,
        handLandmarks: chinHand,
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );
    expect(chinSignals.intensities.HAND_ON_FOREHEAD).toBe(0);
    expect(chinSignals.intensities.NECK_RUB).toBe(0);

    // Sideways head-roll (laying head on desk/arm) + wide yawn triggers DESK_SLUMP + EYE_FATIGUE
    const tiltedFace = makeNeutralFace();
    tiltedFace[33] = { x: 0.46, y: 0.29 };
    tiltedFace[263] = { x: 0.54, y: 0.38 }; // ~48 deg roll
    const slumpSignals = extractFrameSignals(
      {
        timestamp: 5200,
        poseLandmarks: makeNeutralPose(),
        faceLandmarks: tiltedFace,
        faceBlendshapes: [{ categoryName: 'jawOpen', score: 0.72 }],
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );
    expect(slumpSignals.intensities.DESK_SLUMP).toBeGreaterThan(0.6);
    expect(slumpSignals.intensities.EYE_FATIGUE).toBeGreaterThan(0.7);
  });

  it('detects NECK_RUB along side/back of neck and fingertip-drumming HIGH_FIDGETING with anchored wrists', () => {
    const neckHand = [makeHandAt({ x: 0.415, y: 0.51 })];
    const neckSignals = extractFrameSignals(
      {
        timestamp: 6000,
        poseLandmarks: makeNeutralPose(),
        faceLandmarks: makeNeutralFace(),
        handLandmarks: neckHand,
      },
      DEFAULT_BASELINE,
      DEFAULT_SENSITIVITY,
      []
    );
    expect(neckSignals.intensities.NECK_RUB).toBeGreaterThan(0.65);

    // Anchored desk wrists + palm, rapid sequential fingertip oscillation across frames
    const motionBuffer: MotionHistorySample[] = [];
    const basePose = makeNeutralPose();
    let fingerSignal = neckSignals;
    for (let i = 0; i < 8; i++) {
      const hand = Array.from({ length: 21 }, (_, idx) => {
        if (idx === 0) return { x: 0.37, y: 0.85 };
        if (idx === 9) return { x: 0.37, y: 0.78 };
        const isTip = idx === 8 || idx === 12 || idx === 16 || idx === 20;
        const dy = isTip ? (i % 2 === 0 ? -0.045 : -0.015) : -0.03;
        return { x: 0.36 + (idx % 4) * 0.008, y: 0.78 + dy };
      });
      fingerSignal = extractFrameSignals(
        {
          timestamp: 7000 + i * 200,
          poseLandmarks: basePose,
          handLandmarks: [hand],
        },
        DEFAULT_BASELINE,
        DEFAULT_SENSITIVITY,
        motionBuffer
      );
    }
    expect(fingerSignal.intensities.HIGH_FIDGETING).toBeGreaterThan(0.45);
  });
});
