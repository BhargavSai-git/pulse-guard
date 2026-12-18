import type {
  BlendshapeEntry,
  CalibrationBaseline,
  EmotionState,
  FrameSignals,
  Point2D,
  SensitivityConfig,
  SignalDefinition,
  SignalId,
} from '../types/stress';

export const SIGNAL_DEFINITIONS: Record<SignalId, SignalDefinition> = {
  DESK_SLUMP: {
    id: 'DESK_SLUMP',
    label: 'Desk Slump / Head Down',
    shortLabel: 'Desk Slump',
    category: 'posture',
    description: 'Head dropped toward desk/bench, slumped forward, or resting sideways.',
    weight: 0.95,
  },
  FORWARD_HUNCH: {
    id: 'FORWARD_HUNCH',
    label: 'Forward Hunch',
    shortLabel: 'Hunched',
    category: 'posture',
    description: 'Sustained forward leaning with compressed neck-to-shoulder posture.',
    weight: 0.65,
  },
  SHOULDER_TENSION: {
    id: 'SHOULDER_TENSION',
    label: 'Raised / Tense Shoulders',
    shortLabel: 'Shoulder Tension',
    category: 'posture',
    description: 'Shoulders elevated toward ears compared to calibrated neutral baseline.',
    weight: 0.55,
  },
  HAND_ON_FOREHEAD: {
    id: 'HAND_ON_FOREHEAD',
    label: 'Hand on Forehead / Temple',
    shortLabel: 'Hand on Forehead',
    category: 'gesture',
    description: 'Hand resting on forehead or rubbing temples (classic cognitive overload cue).',
    weight: 0.85,
  },
  HEAD_IN_HANDS: {
    id: 'HEAD_IN_HANDS',
    label: 'Head in Hands / Face-Palm',
    shortLabel: 'Head in Hands',
    category: 'gesture',
    description: 'Both hands cradling head/face or covering eyes while leaning down.',
    weight: 1.0,
  },
  NECK_RUB: {
    id: 'NECK_RUB',
    label: 'Neck Rub / Stiff-Neck Strain',
    shortLabel: 'Neck Rub',
    category: 'gesture',
    description: 'Hand rubbing the side or back of the neck (muscular tension relief cue).',
    weight: 0.78,
  },
  BROW_FURROW: {
    id: 'BROW_FURROW',
    label: 'Furrowed Brow',
    shortLabel: 'Brow Furrow',
    category: 'emotion',
    description: 'Sustained corrugator brow contraction linked to frustration or strain.',
    weight: 0.7,
  },
  TENSE_EXPRESSION: {
    id: 'TENSE_EXPRESSION',
    label: 'Mouth Frown / Jaw Tension',
    shortLabel: 'Facial Tension',
    category: 'emotion',
    description: 'Pressed lips or downward mouth corners indicating mental strain.',
    weight: 0.6,
  },
  EYE_FATIGUE: {
    id: 'EYE_FATIGUE',
    label: 'Eye Strain / Yawn Fatigue',
    shortLabel: 'Eye / Yawn Fatigue',
    category: 'emotion',
    description: 'Prolonged eye closure, elevated blink rate, or yawning associated with fatigue.',
    weight: 0.75,
  },
  HIGH_FIDGETING: {
    id: 'HIGH_FIDGETING',
    label: 'Restless Fidgeting',
    shortLabel: 'Restlessness',
    category: 'movement',
    description: 'High-frequency repetitive hand or head movement over recent frames.',
    weight: 0.6,
  },
};

export const DEFAULT_BASELINE: CalibrationBaseline = {
  neckRatio: 0.56,
  earToShoulderRatio: 0.44,
  shoulderWidth: 0.34,
  faceWidth: 0.16,
  browBaseline: 0.08,
  capturedAt: 0,
  isDefault: true,
};

export const DEFAULT_SENSITIVITY: SensitivityConfig = {
  postureThresholdMultiplier: 1.0,
  gestureDistanceMultiplier: 1.0,
  emotionSensitivity: 1.0,
  fidgetSensitivity: 1.0,
  debounceMs: 1800,
};

const POSE = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
} as const;

const FACE = {
  FOREHEAD_TOP: 10,
  GLABELLA: 9,
  FOREHEAD_MID: 151,
  LEFT_TEMPLE: 54,
  RIGHT_TEMPLE: 284,
  LEFT_CHEEK: 234,
  RIGHT_CHEEK: 454,
  NOSE_TIP: 1,
  CHIN: 152,
  LEFT_EYE_OUTER: 263,
  RIGHT_EYE_OUTER: 33,
} as const;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function getBlendshapeMap(blendshapes?: BlendshapeEntry[]): Record<string, number> {
  const map: Record<string, number> = {};
  if (!blendshapes) return map;
  for (const item of blendshapes) {
    map[item.categoryName] = item.score;
  }
  return map;
}

/**
 * Estimates downward head pitch (positive degrees = looking/dropping down toward desk)
 * using both facial transformation matrix (when present) and 2D facial vertical geometry.
 */
export function extractHeadPitchDeg(
  matrixData?: number[],
  faceLandmarks?: Point2D[]
): number {
  let matrixPitch = 0;
  if (matrixData && matrixData.length >= 16) {
    // MediaPipe transformation matrix m[9]/m[10] or m[6]/m[10]; nose drop gives positive downward angle
    const pitchRad = Math.atan2(-matrixData[9], matrixData[10]);
    const deg = (pitchRad * 180) / Math.PI;
    if (Number.isFinite(deg)) {
      matrixPitch = Math.max(-60, Math.min(60, deg));
    }
  }

  let geoPitch = 0;
  if (faceLandmarks && faceLandmarks.length > FACE.LEFT_EYE_OUTER) {
    const eyeMid = midpoint(faceLandmarks[FACE.RIGHT_EYE_OUTER], faceLandmarks[FACE.LEFT_EYE_OUTER]);
    const forehead = faceLandmarks[FACE.FOREHEAD_TOP];
    const chin = faceLandmarks[FACE.CHIN];
    const nose = faceLandmarks[FACE.NOSE_TIP];
    const faceH = Math.max(0.05, chin.y - forehead.y);
    // Neutral nose-below-eyes ratio is ~0.26 of face height; looking down pushes nose closer to chin (~0.42+)
    const noseDropRatio = (nose.y - eyeMid.y) / faceH;
    geoPitch = Math.max(-45, Math.min(60, (noseDropRatio - 0.26) * 145));
  }

  return Math.max(matrixPitch, geoPitch);
}

/**
 * Estimates sideways head roll angle in degrees (resting head sideways on desk/arm).
 */
export function extractHeadRollDeg(faceLandmarks?: Point2D[], poseLandmarks?: Point2D[]): number {
  if (faceLandmarks && faceLandmarks.length > FACE.LEFT_EYE_OUTER) {
    const rightEye = faceLandmarks[FACE.RIGHT_EYE_OUTER];
    const leftEye = faceLandmarks[FACE.LEFT_EYE_OUTER];
    const dx = leftEye.x - rightEye.x;
    const dy = leftEye.y - rightEye.y;
    if (Math.abs(dx) > 0.01) {
      return Math.max(-90, Math.min(90, (Math.atan2(dy, dx) * 180) / Math.PI));
    }
  }
  if (poseLandmarks && poseLandmarks.length > POSE.RIGHT_EAR) {
    const re = poseLandmarks[POSE.RIGHT_EAR];
    const le = poseLandmarks[POSE.LEFT_EAR];
    const dx = le.x - re.x;
    const dy = le.y - re.y;
    if (Math.abs(dx) > 0.01) {
      return Math.max(-90, Math.min(90, (Math.atan2(dy, dx) * 180) / Math.PI));
    }
  }
  return 0;
}

export interface MotionHistorySample {
  timestamp: number;
  points: Point2D[];
  fingertips?: Point2D[];
}

export interface BlinkTrackerState {
  wasClosed: boolean;
  blinkTimestamps: number[];
}

export interface RawLandmarkInput {
  timestamp: number;
  poseLandmarks?: Point2D[];
  faceLandmarks?: Point2D[];
  faceBlendshapes?: BlendshapeEntry[];
  faceMatrix?: number[];
  handLandmarks?: Point2D[][];
}

export function computeCalibrationBaseline(samples: RawLandmarkInput[]): CalibrationBaseline | null {
  const validNeck: number[] = [];
  const validEarShoulder: number[] = [];
  const validShoulderW: number[] = [];
  const validFaceW: number[] = [];
  const validBrow: number[] = [];

  for (const sample of samples) {
    const pose = sample.poseLandmarks;
    if (pose && pose.length > POSE.RIGHT_SHOULDER) {
      const ls = pose[POSE.LEFT_SHOULDER];
      const rs = pose[POSE.RIGHT_SHOULDER];
      const nose = pose[POSE.NOSE];
      const le = pose[POSE.LEFT_EAR];
      const re = pose[POSE.RIGHT_EAR];
      const shoulderW = dist2D(ls, rs);
      if (shoulderW > 0.08) {
        const shoulderMid = midpoint(ls, rs);
        const earMid = midpoint(le, re);
        validShoulderW.push(shoulderW);
        validNeck.push((shoulderMid.y - nose.y) / shoulderW);
        validEarShoulder.push((shoulderMid.y - earMid.y) / shoulderW);
      }
    }

    const face = sample.faceLandmarks;
    if (face && face.length > FACE.RIGHT_CHEEK) {
      const fw = dist2D(face[FACE.LEFT_CHEEK], face[FACE.RIGHT_CHEEK]);
      if (fw > 0.04) validFaceW.push(fw);
    }

    if (sample.faceBlendshapes?.length) {
      const bs = getBlendshapeMap(sample.faceBlendshapes);
      const brow = ((bs.browDownLeft ?? 0) + (bs.browDownRight ?? 0)) / 2;
      validBrow.push(brow);
    }
  }

  if (validNeck.length === 0 && validFaceW.length === 0) {
    return null;
  }

  const avg = (arr: number[], fallback: number) =>
    arr.length ? arr.reduce((sum, v) => sum + v, 0) / arr.length : fallback;

  return {
    neckRatio: Math.max(0.28, avg(validNeck, DEFAULT_BASELINE.neckRatio)),
    earToShoulderRatio: Math.max(0.22, avg(validEarShoulder, DEFAULT_BASELINE.earToShoulderRatio)),
    shoulderWidth: Math.max(0.14, avg(validShoulderW, DEFAULT_BASELINE.shoulderWidth)),
    faceWidth: Math.max(0.08, avg(validFaceW, DEFAULT_BASELINE.faceWidth)),
    browBaseline: Math.min(0.25, avg(validBrow, DEFAULT_BASELINE.browBaseline)),
    capturedAt: Date.now(),
    isDefault: false,
  };
}

/**
 * Pure extractor: converts raw pose/face/hand landmarks into normalized 0..1 signal intensities.
 */
export function extractFrameSignals(
  input: RawLandmarkInput,
  baseline: CalibrationBaseline,
  sensitivity: SensitivityConfig,
  motionBuffer: MotionHistorySample[],
  blinkState?: BlinkTrackerState
): FrameSignals {
  const intensities: Record<SignalId, number> = {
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
  };

  const pose = input.poseLandmarks;
  const face = input.faceLandmarks;
  const hands = input.handLandmarks ?? [];

  let neckRatio = baseline.neckRatio;
  let earToShoulderRatio = baseline.earToShoulderRatio;
  let shoulderWidth = baseline.shoulderWidth;

  const poseDetected = Boolean(pose && pose.length > POSE.RIGHT_SHOULDER);
  const faceDetected = Boolean(face && face.length > FACE.RIGHT_CHEEK);

  const headPitchDeg = extractHeadPitchDeg(input.faceMatrix, face);
  const headRollDeg = extractHeadRollDeg(face, pose);
  const absRoll = Math.abs(headRollDeg);

  // --- 1. Posture Signals (including downward slump & sideways head-on-desk roll) ---
  const pSens = sensitivity.postureThresholdMultiplier;
  const slumpByRoll = absRoll > 28 / pSens ? clamp01((absRoll - 28 / pSens) / 28) : 0;

  if (poseDetected && pose) {
    const ls = pose[POSE.LEFT_SHOULDER];
    const rs = pose[POSE.RIGHT_SHOULDER];
    const nose = pose[POSE.NOSE];
    const le = pose[POSE.LEFT_EAR];
    const re = pose[POSE.RIGHT_EAR];

    const measuredShoulderW = dist2D(ls, rs);
    if (measuredShoulderW > 0.06) {
      shoulderWidth = measuredShoulderW;
      const shoulderMid = midpoint(ls, rs);
      const earMid = midpoint(le, re);

      neckRatio = (shoulderMid.y - nose.y) / shoulderWidth;
      earToShoulderRatio = (shoulderMid.y - earMid.y) / shoulderWidth;

      const relativeNeck = neckRatio / Math.max(0.2, baseline.neckRatio);
      const relativeEarShoulder = earToShoulderRatio / Math.max(0.18, baseline.earToShoulderRatio);

      const slumpByNeck = clamp01((0.68 * pSens - relativeNeck) / 0.38);
      const slumpByPitch = headPitchDeg > 20 / pSens ? clamp01((headPitchDeg - 20 / pSens) / 22) : 0;
      intensities.DESK_SLUMP = clamp01(Math.max(slumpByNeck, slumpByPitch * 0.9, slumpByRoll * 0.92));

      const hunchByNeck = clamp01((0.84 * pSens - relativeNeck) / 0.25);
      const zoomGrowth = shoulderWidth / Math.max(0.12, baseline.shoulderWidth);
      const hunchByLean = zoomGrowth > 1.12 ? clamp01((zoomGrowth - 1.12) / 0.25) : 0;
      intensities.FORWARD_HUNCH =
        intensities.DESK_SLUMP > 0.55
          ? clamp01(Math.max(hunchByNeck, hunchByLean) * 0.5)
          : clamp01(hunchByNeck * 0.75 + hunchByLean * 0.35);

      intensities.SHOULDER_TENSION = clamp01((0.82 * pSens - relativeEarShoulder) / 0.26);
    }
  } else if (faceDetected && (headPitchDeg > 22 || absRoll > 28)) {
    const pitchSlump = headPitchDeg > 22 ? clamp01((headPitchDeg - 22) / 20) : 0;
    intensities.DESK_SLUMP = clamp01(Math.max(pitchSlump, slumpByRoll * 0.92));
  }

  // --- 2. Hand-to-Head & Forehead Gesture Signals (excluding casual chin-rests) ---
  let handForeheadMinDist = 9.99;
  let handsNearFaceCount = 0;

  let foreheadAnchors: Point2D[] = [];
  let lowerFaceCenter: Point2D | null = null;
  let noseLineY = 1;
  let faceScale = baseline.faceWidth;

  if (faceDetected && face) {
    foreheadAnchors = [
      face[FACE.FOREHEAD_TOP],
      face[FACE.FOREHEAD_MID],
      face[FACE.GLABELLA],
      face[FACE.LEFT_TEMPLE],
      face[FACE.RIGHT_TEMPLE],
    ];
    lowerFaceCenter = midpoint(face[FACE.NOSE_TIP], face[FACE.CHIN]);
    noseLineY = face[FACE.NOSE_TIP].y;
    faceScale = Math.max(0.06, dist2D(face[FACE.LEFT_CHEEK], face[FACE.RIGHT_CHEEK]));
  } else if (poseDetected && pose) {
    const nose = pose[POSE.NOSE];
    const le = pose[POSE.LEFT_EAR];
    const re = pose[POSE.RIGHT_EAR];
    const faceW = Math.max(0.08, dist2D(le, re));
    faceScale = faceW;
    noseLineY = nose.y;
    foreheadAnchors = [
      { x: nose.x, y: nose.y - faceW * 0.45 },
      { x: nose.x - faceW * 0.32, y: nose.y - faceW * 0.32 },
      { x: nose.x + faceW * 0.32, y: nose.y - faceW * 0.32 },
    ];
    lowerFaceCenter = { x: nose.x, y: nose.y + faceW * 0.25 };
  }

  const gSens = sensitivity.gestureDistanceMultiplier;
  // Upper/mid hand landmarks checked for forehead/temple contact
  const HAND_CHECK_INDICES = [5, 8, 9, 12, 16];

  if (foreheadAnchors.length > 0 && hands.length > 0) {
    let handsTouchingUpperHead = 0;

    for (const hand of hands) {
      if (hand.length < 17) continue;
      let minDistForHand = 9.99;

      // Filter out casual chin-rests: if the hand palm center is well below the nose line
      // and no checked fingertip reaches above the nose line, treat as chin-rest (not forehead).
      const palm = hand[9];
      const wrist = hand[0];
      const isChinRest =
        palm.y > noseLineY + faceScale * 0.12 && wrist.y > noseLineY + faceScale * 0.25;

      if (!isChinRest) {
        for (const idx of HAND_CHECK_INDICES) {
          const pt = hand[idx];
          if (pt.y > noseLineY + faceScale * 0.08) continue;
          for (const anchor of foreheadAnchors) {
            const d = dist2D(pt, anchor) / faceScale;
            if (d < minDistForHand) minDistForHand = d;
          }
        }
      }

      if (minDistForHand < handForeheadMinDist) {
        handForeheadMinDist = minDistForHand;
      }

      const distToLower = lowerFaceCenter ? dist2D(palm, lowerFaceCenter) / faceScale : 9.99;
      if (minDistForHand < 0.72 * gSens || (distToLower < 0.52 * gSens && palm.y <= noseLineY + faceScale * 0.25)) {
        handsNearFaceCount += 1;
      }
      if (minDistForHand < 0.56 * gSens) {
        handsTouchingUpperHead += 1;
      }
    }

    const foreheadThresh = 0.58 * gSens;
    if (handForeheadMinDist < foreheadThresh) {
      intensities.HAND_ON_FOREHEAD = clamp01((foreheadThresh - handForeheadMinDist) / (0.36 * gSens));
    }

    if (handsNearFaceCount >= 2) {
      intensities.HEAD_IN_HANDS = clamp01(0.75 + Math.min(0.25, (2 - handForeheadMinDist) * 0.25));
    } else if (handsTouchingUpperHead >= 1 && headPitchDeg > 14) {
      intensities.HEAD_IN_HANDS = clamp01(intensities.HAND_ON_FOREHEAD * 0.85);
    }
  } else if (foreheadAnchors.length > 0 && poseDetected && pose) {
    const wrists = [pose[POSE.LEFT_WRIST], pose[POSE.RIGHT_WRIST]].filter(
      (w) => (w.visibility ?? 1) > 0.35 && w.y <= noseLineY + faceScale * 0.2
    );
    for (const wrist of wrists) {
      for (const anchor of foreheadAnchors) {
        const d = dist2D(wrist, anchor) / faceScale;
        if (d < handForeheadMinDist) handForeheadMinDist = d;
      }
      if (handForeheadMinDist < 0.85 * gSens) {
        handsNearFaceCount += 1;
      }
    }
    if (handForeheadMinDist < 0.72 * gSens) {
      intensities.HAND_ON_FOREHEAD = clamp01((0.72 * gSens - handForeheadMinDist) / (0.4 * gSens));
    }
    if (handsNearFaceCount >= 2) {
      intensities.HEAD_IN_HANDS = 0.72;
    }
  }

  // --- 2B. Neck Rub Detection (hand along side/back of neck, excluding central chin-rest) ---
  if (
    intensities.HAND_ON_FOREHEAD < 0.35 &&
    intensities.HEAD_IN_HANDS < 0.35 &&
    (faceDetected || poseDetected)
  ) {
    const chinPt =
      faceDetected && face
        ? face[FACE.CHIN]
        : pose
          ? { x: pose[POSE.NOSE].x, y: pose[POSE.NOSE].y + faceScale * 0.65 }
          : null;
    const neckCenterX = chinPt ? chinPt.x : 0.5;
    const shoulderMidY =
      poseDetected && pose
        ? midpoint(pose[POSE.LEFT_SHOULDER], pose[POSE.RIGHT_SHOULDER]).y
        : (chinPt?.y ?? noseLineY + faceScale * 0.6) + faceScale * 0.85;
    const neckMidY = chinPt
      ? chinPt.y * 0.45 + shoulderMidY * 0.55
      : noseLineY + faceScale * 0.82;

    const neckAnchors: Point2D[] = [
      { x: neckCenterX - faceScale * 0.54, y: neckMidY },
      { x: neckCenterX + faceScale * 0.54, y: neckMidY },
      { x: neckCenterX, y: neckMidY + faceScale * 0.16 },
    ];

    let minNeckDist = 9.99;
    if (hands.length > 0) {
      for (const hand of hands) {
        if (hand.length < 17) continue;
        const palm = hand[9];
        // Skip hands above the nose/upper-cheek line or resting centered right under the chin
        if (palm.y < noseLineY + faceScale * 0.15) continue;
        const isCentralChinRest =
          chinPt &&
          Math.abs(palm.x - chinPt.x) < faceScale * 0.28 &&
          palm.y <= chinPt.y + faceScale * 0.08;
        if (isCentralChinRest) continue;

        for (const idx of HAND_CHECK_INDICES) {
          const pt = hand[idx];
          if (pt.y < noseLineY + faceScale * 0.1) continue;
          for (const anchor of neckAnchors) {
            const d = dist2D(pt, anchor) / faceScale;
            if (d < minNeckDist) minNeckDist = d;
          }
        }
      }
    } else if (poseDetected && pose) {
      const neckWrists = [pose[POSE.LEFT_WRIST], pose[POSE.RIGHT_WRIST]].filter(
        (w) =>
          (w.visibility ?? 1) > 0.35 &&
          w.y >= noseLineY + faceScale * 0.32 &&
          w.y <= shoulderMidY + faceScale * 0.26
      );
      for (const wrist of neckWrists) {
        for (const anchor of neckAnchors) {
          const d = dist2D(wrist, anchor) / faceScale;
          if (d < minNeckDist) minNeckDist = d;
        }
      }
    }

    const neckThresh = 0.72 * gSens;
    if (minNeckDist < neckThresh) {
      intensities.NECK_RUB = clamp01((neckThresh - minNeckDist) / (0.42 * gSens));
    }
  }

  // --- 3. Facial Blendshapes, Yawn & Blink-Rate Fatigue ---
  const bs = getBlendshapeMap(input.faceBlendshapes);
  const eSens = sensitivity.emotionSensitivity;

  let browFurrowScore = 0;
  let mouthTensionScore = 0;
  let eyeClosureScore = 0;
  let yawnScore = 0;
  let blinksPerMinute = 0;

  if (input.faceBlendshapes?.length) {
    const browDown = ((bs.browDownLeft ?? 0) + (bs.browDownRight ?? 0)) / 2;
    const browInnerUp = bs.browInnerUp ?? 0;
    const rawBrow = Math.max(0, browDown * 0.78 + browInnerUp * 0.22 - baseline.browBaseline * 0.6);
    browFurrowScore = clamp01(rawBrow * 2.1 * eSens);
    intensities.BROW_FURROW = browFurrowScore > 0.22 ? clamp01((browFurrowScore - 0.18) / 0.65) : 0;

    const mouthFrown = ((bs.mouthFrownLeft ?? 0) + (bs.mouthFrownRight ?? 0)) / 2;
    const mouthPress = ((bs.mouthPressLeft ?? 0) + (bs.mouthPressRight ?? 0)) / 2;
    const jawOpen = bs.jawOpen ?? 0;
    const jawClench = bs.jawOpen !== undefined ? Math.max(0, 0.08 - jawOpen) : 0;
    mouthTensionScore = clamp01((mouthFrown * 0.6 + mouthPress * 0.4 + jawClench * 0.3) * 2.2 * eSens);
    intensities.TENSE_EXPRESSION =
      mouthTensionScore > 0.24 ? clamp01((mouthTensionScore - 0.2) / 0.65) : 0;

    const eyeBlink = ((bs.eyeBlinkLeft ?? 0) + (bs.eyeBlinkRight ?? 0)) / 2;
    const eyeSquint = ((bs.eyeSquintLeft ?? 0) + (bs.eyeSquintRight ?? 0)) / 2;
    eyeClosureScore = clamp01(Math.max(eyeBlink, eyeBlink * 0.75 + eyeSquint * 0.45) * eSens);

    // Yawn score: sustained wide jaw opening without speaking mouth press
    yawnScore = jawOpen > 0.42 ? clamp01((jawOpen - 0.38) / 0.42) : 0;

    // Blink-rate tracking over rolling 30s window
    if (blinkState) {
      const isClosed = eyeBlink > 0.55;
      if (isClosed && !blinkState.wasClosed) {
        blinkState.blinkTimestamps.push(input.timestamp);
      }
      blinkState.wasClosed = isClosed;
      const blinkCutoff = input.timestamp - 30_000;
      while (blinkState.blinkTimestamps.length > 0 && blinkState.blinkTimestamps[0] < blinkCutoff) {
        blinkState.blinkTimestamps.shift();
      }
      blinksPerMinute = blinkState.blinkTimestamps.length * 2;
    }

    const eyeClosureIntensity = eyeClosureScore > 0.45 ? clamp01((eyeClosureScore - 0.42) / 0.48) : 0;
    const highBlinkIntensity = blinksPerMinute > 26 ? clamp01((blinksPerMinute - 26) / 18) : 0;
    intensities.EYE_FATIGUE = clamp01(Math.max(eyeClosureIntensity, yawnScore * 0.9, highBlinkIntensity * 0.75));
  }

  // --- 4. Restless Movement / Fidgeting (gross hand/head motion + anchored desk finger-drumming) ---
  const trackedPoints: Point2D[] = [];
  if (poseDetected && pose) {
    trackedPoints.push(pose[POSE.NOSE], pose[POSE.LEFT_WRIST], pose[POSE.RIGHT_WRIST]);
  }
  const fingerRelPoints: Point2D[] = [];
  const FINGER_TIPS = [8, 12, 16, 20];
  for (const h of hands) {
    if (h[9]) trackedPoints.push(h[9]);
    if (h.length >= 21) {
      const wrist = h[0];
      const handSpan = Math.max(0.045, dist2D(wrist, h[9]));
      for (const tipIdx of FINGER_TIPS) {
        fingerRelPoints.push({
          x: (h[tipIdx].x - wrist.x) / handSpan,
          y: (h[tipIdx].y - wrist.y) / handSpan,
        });
      }
    }
  }

  let motionEnergy = 0;
  if (trackedPoints.length > 0 || fingerRelPoints.length > 0) {
    motionBuffer.push({
      timestamp: input.timestamp,
      points: trackedPoints,
      fingertips: fingerRelPoints,
    });
    const cutoff = input.timestamp - 4000;
    while (motionBuffer.length > 0 && motionBuffer[0].timestamp < cutoff) {
      motionBuffer.shift();
    }

    if (motionBuffer.length >= 4) {
      let totalDisp = 0;
      let comparisons = 0;
      let totalFingerDisp = 0;
      let fingerComparisons = 0;
      for (let i = 1; i < motionBuffer.length; i++) {
        const prev = motionBuffer[i - 1];
        const curr = motionBuffer[i];
        const dt = Math.max(0.03, (curr.timestamp - prev.timestamp) / 1000);
        const count = Math.min(prev.points.length, curr.points.length);
        if (count > 0) {
          let frameDisp = 0;
          for (let p = 0; p < count; p++) {
            frameDisp += dist2D(prev.points[p], curr.points[p]) / Math.max(0.15, shoulderWidth);
          }
          totalDisp += frameDisp / count / dt;
          comparisons += 1;
        }
        if (prev.fingertips && curr.fingertips) {
          const fCount = Math.min(prev.fingertips.length, curr.fingertips.length);
          if (fCount > 0) {
            let fDisp = 0;
            for (let f = 0; f < fCount; f++) {
              const stepDisp = dist2D(prev.fingertips[f], curr.fingertips[f]);
              fDisp += Math.max(0, stepDisp - 0.03);
            }
            totalFingerDisp += fDisp / fCount / dt;
            fingerComparisons += 1;
          }
        }
      }
      const grossMotion = comparisons > 0 ? totalDisp / comparisons : 0;
      const fingerMotion = fingerComparisons > 0 ? (totalFingerDisp / fingerComparisons) * 1.15 : 0;
      motionEnergy = Math.max(grossMotion, fingerMotion);
    }

    const fSens = sensitivity.fidgetSensitivity;
    if (motionEnergy > 0.38 / fSens) {
      intensities.HIGH_FIDGETING = clamp01((motionEnergy - 0.38 / fSens) / (0.75 / fSens));
    }
  }

  // --- 5. Emotion Classification ---
  let emotion: EmotionState = 'Calm / Focused';
  if (
    intensities.EYE_FATIGUE > 0.55 ||
    intensities.DESK_SLUMP > 0.55 ||
    intensities.HEAD_IN_HANDS > 0.55 ||
    yawnScore > 0.55
  ) {
    emotion = 'Fatigued / Overwhelmed';
  } else if (
    intensities.BROW_FURROW > 0.45 ||
    intensities.TENSE_EXPRESSION > 0.45 ||
    intensities.HAND_ON_FOREHEAD > 0.5 ||
    intensities.NECK_RUB > 0.55
  ) {
    emotion = 'Strained / Tense';
  } else if (intensities.BROW_FURROW > 0.2 || intensities.FORWARD_HUNCH > 0.35) {
    emotion = 'Concentrating';
  }

  return {
    timestamp: input.timestamp,
    intensities,
    emotion,
    diagnostics: {
      neckRatio,
      earToShoulderRatio,
      shoulderWidth,
      headPitchDeg,
      headRollDeg,
      handForeheadMinDist: handForeheadMinDist > 9 ? 0 : handForeheadMinDist,
      handsNearFaceCount,
      browFurrowScore,
      mouthTensionScore,
      eyeClosureScore,
      yawnScore,
      blinksPerMinute,
      motionEnergy,
      poseDetected,
      faceDetected,
      handsDetected: hands.length,
    },
  };
}
