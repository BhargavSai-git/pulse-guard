import type { BlendshapeEntry, Point2D } from '../types/stress';
import type { RawLandmarkInput } from '../vision/signalExtractor';

export const DEMO_DURATION_MS = 60_000;

export interface DemoSceneState {
  phaseIndex: number;
  phaseLabel: string;
  cycleSec: number;
  progressRatio: number; // 0..1
  slumpAmount: number; // 0..1
  hunchAmount: number; // 0..1
  reclineAmount: number; // 0..1
  shoulderTension: number; // 0..1
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  leftHandRaise: number; // 0..1 (to forehead/temple)
  rightHandRaise: number; // 0..1 (to forehead/head-in-hands)
  neckRubAmount: number; // 0..1 (right hand massaging side/back of neck)
  templeRubAmount: number; // 0..1 (right hand slow circular temple rub)
  fingerDrumAmount: number; // 0..1 (wrists anchored on desk, sequential finger drum)
  browTension: number; // 0..1
  mouthTension: number; // 0..1
  eyeSquint: number; // 0..1
  yawnAmount: number; // 0..1
  eyeClosure: number; // 0..1
  input: RawLandmarkInput;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function pulseBlink(cycleSec: number, periodSec: number, widthSec = 0.24): number {
  const mod = cycleSec % periodSec;
  if (mod > widthSec) return 0;
  return Math.sin((mod / widthSec) * Math.PI);
}

function buildSyntheticHand(
  palmX: number,
  palmY: number,
  scale = 1.0,
  mirrorX = 1,
  curl = 0.15,
  drumCycleSec?: number
): Point2D[] {
  const c = 1 - curl * 0.35;
  const tapOsc = (fingerOffset: number) =>
    drumCycleSec !== undefined
      ? Math.max(0, Math.sin(drumCycleSec * 14 - fingerOffset * 1.15)) * 0.028
      : 0;
  const d1 = tapOsc(0);
  const d2 = tapOsc(1);
  const d3 = tapOsc(2);
  const d4 = tapOsc(3);
  const offsets: [number, number][] = [
    [0.008, 0.072],
    [-0.026, 0.044], [-0.04, 0.018], [-0.048, -0.008 * c], [-0.052, -0.03 * c],
    [-0.018, 0.01], [-0.021, -0.028 * c], [-0.022, -0.055 * c], [-0.02, -0.078 * c + d1],
    [0.0, 0.0], [0.0, -0.036 * c], [0.002, -0.066 * c], [0.003, -0.088 * c + d2],
    [0.018, 0.008], [0.02, -0.028 * c], [0.021, -0.054 * c], [0.022, -0.075 * c + d3],
    [0.034, 0.02], [0.038, -0.008 * c], [0.04, -0.032 * c], [0.041, -0.05 * c + d4],
  ];
  return offsets.map(([dx, dy]) => ({
    x: palmX + dx * scale * mirrorX,
    y: palmY + dy * scale,
  }));
}

/**
 * Generates a 60-second looping stress & posture demo featuring natural, grounded
 * IT-desk stress behaviors: anchored finger-drumming, neck rub, temple massage,
 * hunched shoulders, yawning/eye fatigue, head-in-hands desk slump, and recovery.
 */
export function generateDemoScene(elapsedMs: number, wallNowMs: number): DemoSceneState {
  const cycleSec = (elapsedMs % DEMO_DURATION_MS) / 1000;
  const progressRatio = cycleSec / 60;

  let phaseIndex = 1;
  let phaseLabel = '1/9 · Calm Focused Coding';
  let slumpAmount = 0;
  let hunchAmount = 0;
  let reclineAmount = 0;
  let shoulderTension = 0;
  let pitchDeg = 0;
  let rollDeg = 0;
  let yawDeg = Math.sin(cycleSec * 0.45) * 3;
  let leftHandRaise = 0;
  let rightHandRaise = 0;
  let neckRubAmount = 0;
  let templeRubAmount = 0;
  let fingerDrumAmount = 0;
  let browTension = 0.05;
  let mouthTension = 0.04;
  let eyeSquint = 0.05;
  let yawnAmount = 0;
  let eyeClosure = 0.06 + pulseBlink(cycleSec, 4.2, 0.24) * 0.82;

  if (cycleSec < 5) {
    phaseIndex = 1;
    phaseLabel = '1/9 · Calm Focused Coding';
  } else if (cycleSec < 9) {
    phaseIndex = 2;
    phaseLabel = '2/9 · Brief 0.9s Touch (False-Positive Filter)';
    if (cycleSec >= 5.3 && cycleSec <= 6.9) {
      const up = smoothstep(5.3, 5.65, cycleSec);
      const down = 1 - smoothstep(6.3, 6.8, cycleSec);
      rightHandRaise = Math.min(up, down);
    }
  } else if (cycleSec < 15) {
    phaseIndex = 3;
    phaseLabel = '3/9 · Forward Hunch & Raised Shoulders';
    const enter = smoothstep(9, 10.2, cycleSec);
    const soften = 1 - smoothstep(14.3, 15, cycleSec) * 0.35;
    hunchAmount = enter * soften;
    shoulderTension = enter * soften;
    pitchDeg = 10 * enter;
    browTension = lerp(0.08, 0.3, enter);
  } else if (cycleSec < 21) {
    phaseIndex = 4;
    phaseLabel = '4/9 · Anchored Desk Finger-Drumming & Brow Strain';
    const enter = smoothstep(15, 16.0, cycleSec);
    const exit = 1 - smoothstep(20.2, 21.0, cycleSec) * 0.3;
    fingerDrumAmount = enter * exit;
    reclineAmount = enter * 0.85;
    shoulderTension = 0.35 * enter;
    pitchDeg = -4 * enter;
    yawDeg = Math.sin(cycleSec * 0.8) * 5 * enter;
    browTension = lerp(0.3, 0.76, enter);
    mouthTension = lerp(0.15, 0.72, enter);
    eyeSquint = 0.25 * enter;
  } else if (cycleSec < 27) {
    phaseIndex = 5;
    phaseLabel = '5/9 · Neck Rub / Stiff-Neck Tension';
    const enter = smoothstep(21, 22.1, cycleSec);
    const exit = 1 - smoothstep(26.2, 27, cycleSec) * 0.25;
    neckRubAmount = enter * exit;
    shoulderTension = lerp(0.4, 0.78, enter);
    hunchAmount = 0.25 * enter;
    pitchDeg = 8 * enter;
    rollDeg = Math.sin((cycleSec - 21) * 1.1) * 8 * enter;
    yawDeg = -7 * enter;
    browTension = 0.62;
    mouthTension = 0.45;
  } else if (cycleSec < 33) {
    phaseIndex = 6;
    phaseLabel = '6/9 · Slow Temple Massage & Eye Squint';
    const enter = smoothstep(27, 28.0, cycleSec);
    const handDown = 1 - smoothstep(32.0, 33.0, cycleSec);
    templeRubAmount = enter * handDown;
    neckRubAmount = (1 - enter) * 0.4;
    hunchAmount = 0.35;
    shoulderTension = 0.45;
    pitchDeg = 12 * enter;
    yawDeg = -4 * enter;
    browTension = 0.7;
    mouthTension = 0.48;
    eyeSquint = 0.68 * enter;
  } else if (cycleSec < 41) {
    phaseIndex = 7;
    phaseLabel = '7/9 · Yawning & Eye Fatigue';
    const enter = smoothstep(33, 34.0, cycleSec);
    hunchAmount = 0.42;
    pitchDeg = 10;
    browTension = 0.36;
    eyeSquint = 0.35;
    if (cycleSec >= 33.4 && cycleSec <= 37.6) {
      yawnAmount = Math.min(smoothstep(33.4, 34.6, cycleSec), 1 - smoothstep(36.3, 37.6, cycleSec));
    }
    if (cycleSec >= 36.0 && cycleSec < 38.6) {
      eyeClosure = Math.max(0.25, pulseBlink(cycleSec, 0.85, 0.32) * 0.88);
    } else if (cycleSec >= 38.6) {
      eyeClosure = lerp(0.25, 0.88, smoothstep(38.6, 39.8, cycleSec));
    } else {
      eyeClosure = Math.max(eyeClosure, 0.28 * enter);
    }
  } else if (cycleSec < 50) {
    phaseIndex = 8;
    phaseLabel = '8/9 · Head-in-Hands & Desk Slump (High Stress)';
    const enter = smoothstep(41, 42.5, cycleSec);
    leftHandRaise = enter;
    rightHandRaise = enter;
    slumpAmount = enter;
    pitchDeg = lerp(12, 30, enter);
    rollDeg = lerp(0, 30, smoothstep(43.2, 45.2, cycleSec));
    browTension = 0.74;
    mouthTension = 0.56;
    eyeClosure = 0.85;
  } else {
    phaseIndex = 9;
    phaseLabel = '9/9 · Posture Reset & Recovery';
    const recover = smoothstep(50, 52.2, cycleSec);
    leftHandRaise = lerp(1, 0, recover);
    rightHandRaise = lerp(1, 0, recover);
    slumpAmount = lerp(1, 0, recover);
    pitchDeg = lerp(30, 0, recover);
    rollDeg = lerp(30, 0, recover);
    hunchAmount = lerp(0.3, 0, recover);
    shoulderTension = lerp(0.3, 0, recover);
    browTension = lerp(0.7, 0.05, recover);
    mouthTension = lerp(0.55, 0.04, recover);
    eyeClosure = lerp(0.85, 0.06, recover);
    eyeSquint = lerp(0.3, 0.05, recover);
  }

  // Pose landmarks (33 pts) calibrated to DEFAULT_BASELINE
  const shoulderW = 0.34 + hunchAmount * 0.075 - reclineAmount * 0.015;
  const lsX = 0.5 - shoulderW / 2;
  const rsX = 0.5 + shoulderW / 2;
  const shoulderY = 0.62 - shoulderTension * 0.075 + slumpAmount * 0.09 + reclineAmount * 0.01;

  const headCenterX = 0.5 + (rollDeg / 90) * 0.045;
  const headCenterY = 0.37 + hunchAmount * 0.05 + slumpAmount * 0.21 - reclineAmount * 0.015;
  const noseOffsetY = 0.04 + slumpAmount * 0.025;

  const pose: Point2D[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.9, visibility: 1 }));
  pose[0] = { x: headCenterX, y: headCenterY + noseOffsetY, visibility: 1 };
  pose[7] = { x: headCenterX - 0.068, y: headCenterY + 0.02, visibility: 1 };
  pose[8] = { x: headCenterX + 0.068, y: headCenterY + 0.02, visibility: 1 };
  pose[11] = { x: lsX, y: shoulderY, visibility: 1 };
  pose[12] = { x: rsX, y: shoulderY, visibility: 1 };
  pose[23] = { x: lsX + 0.04, y: 0.96, visibility: 1 };
  pose[24] = { x: rsX - 0.04, y: 0.96, visibility: 1 };

  const face: Point2D[] = Array.from({ length: 478 }, () => ({
    x: headCenterX,
    y: headCenterY,
  }));
  const rollRad = (rollDeg * Math.PI) / 180;
  const faceScale = 1 + hunchAmount * 0.16;
  const rot = (dx: number, dy: number): Point2D => ({
    x: headCenterX + (dx * Math.cos(rollRad) - dy * Math.sin(rollRad)) * faceScale,
    y: headCenterY + (dx * Math.sin(rollRad) + dy * Math.cos(rollRad)) * faceScale,
  });

  face[10] = rot(0, -0.115);
  face[151] = rot(0, -0.078);
  face[9] = rot(0, -0.045);
  face[54] = rot(-0.055, -0.065);
  face[284] = rot(0.055, -0.065);
  face[234] = rot(-0.08, 0.01);
  face[454] = rot(0.08, 0.01);
  face[33] = rot(-0.046, -0.016);
  face[263] = rot(0.046, -0.016);
  face[1] = rot(0, 0.028 + slumpAmount * 0.025);
  face[152] = rot(0, 0.115);

  // Desk resting wrists (anchored completely stationary on desk during calm & finger-drumming)
  const rightRestX = 0.37;
  const rightRestY = 0.85;
  const leftRestX = 0.63;
  const leftRestY = 0.85;

  const neckTarget = rot(-0.085, 0.12);
  const templeTarget = rot(-0.058, -0.055);
  const foreheadTarget = rot(-0.032, -0.045);
  const leftForeheadTarget = rot(0.036, -0.042);

  // Right hand blends cleanly across desk -> neck rub -> temple massage -> head-in-hands
  let rPalmX = rightRestX;
  let rPalmY = rightRestY;
  if (neckRubAmount > 0.01 || templeRubAmount > 0.01) {
    const rubX = neckTarget.x * neckRubAmount + templeTarget.x * templeRubAmount;
    const rubY = neckTarget.y * neckRubAmount + templeTarget.y * templeRubAmount;
    const rubW = Math.min(1, neckRubAmount + templeRubAmount);
    rPalmX = lerp(rightRestX, rubX / Math.max(0.001, rubW), rubW);
    rPalmY = lerp(rightRestY, rubY / Math.max(0.001, rubW), rubW);
  }
  rPalmX = lerp(rPalmX, foreheadTarget.x, rightHandRaise);
  rPalmY = lerp(rPalmY, foreheadTarget.y, rightHandRaise);

  const lPalmX = lerp(leftRestX, leftForeheadTarget.x, leftHandRaise);
  const lPalmY = lerp(leftRestY, leftForeheadTarget.y, leftHandRaise);

  const rightTotalLift = Math.min(1, rightHandRaise + neckRubAmount * 0.75 + templeRubAmount);
  pose[13] = {
    x: lerp(lsX - 0.04, lsX - 0.07, leftHandRaise),
    y: lerp(0.79, 0.66, leftHandRaise),
    visibility: 1,
  };
  pose[15] = { x: lPalmX - 0.008, y: lPalmY + 0.072, visibility: 1 };

  pose[14] = {
    x: lerp(rsX + 0.04, rsX + 0.07, rightTotalLift),
    y: lerp(0.79, 0.66, rightTotalLift),
    visibility: 1,
  };
  pose[16] = { x: rPalmX + 0.008, y: rPalmY + 0.072, visibility: 1 };

  const drumCycle = fingerDrumAmount > 0.25 ? cycleSec : undefined;
  const handLandmarks: Point2D[][] = [];
  if (rightTotalLift > 0.05 || fingerDrumAmount > 0.1) {
    handLandmarks.push(buildSyntheticHand(rPalmX, rPalmY, 0.95 * faceScale, 1, 0.2, drumCycle));
  }
  if (leftHandRaise > 0.05 || fingerDrumAmount > 0.1) {
    handLandmarks.push(buildSyntheticHand(lPalmX, lPalmY, 0.95 * faceScale, -1, 0.2, drumCycle));
  }

  const faceBlendshapes: BlendshapeEntry[] = [
    { categoryName: 'browDownLeft', score: browTension },
    { categoryName: 'browDownRight', score: browTension },
    { categoryName: 'browInnerUp', score: browTension * 0.45 },
    { categoryName: 'mouthFrownLeft', score: mouthTension },
    { categoryName: 'mouthFrownRight', score: mouthTension },
    { categoryName: 'mouthPressLeft', score: mouthTension * 0.8 },
    { categoryName: 'mouthPressRight', score: mouthTension * 0.8 },
    { categoryName: 'eyeBlinkLeft', score: eyeClosure },
    { categoryName: 'eyeBlinkRight', score: eyeClosure },
    { categoryName: 'eyeSquintLeft', score: Math.max(eyeClosure * 0.5, eyeSquint) },
    { categoryName: 'eyeSquintRight', score: Math.max(eyeClosure * 0.5, eyeSquint) },
    { categoryName: 'jawOpen', score: yawnAmount * 0.82 + (mouthTension > 0.4 ? 0.02 : 0.06) },
  ];

  return {
    phaseIndex,
    phaseLabel,
    cycleSec,
    progressRatio,
    slumpAmount,
    hunchAmount,
    reclineAmount,
    shoulderTension,
    pitchDeg,
    rollDeg,
    yawDeg,
    leftHandRaise,
    rightHandRaise,
    neckRubAmount,
    templeRubAmount,
    fingerDrumAmount,
    browTension,
    mouthTension,
    eyeSquint,
    yawnAmount,
    eyeClosure,
    input: {
      timestamp: wallNowMs,
      poseLandmarks: pose,
      faceLandmarks: face,
      faceBlendshapes,
      handLandmarks,
    },
  };
}

/**
 * Lightweight 2D fallback backdrop used only if WebGL is unavailable in the browser.
 */
export function drawDemoStageBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: DemoSceneState
): void {
  ctx.save();
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 30, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, 'rgba(38, 48, 66, 0.42)');
  bg.addColorStop(1, 'rgba(7, 8, 11, 0.98)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  drawDemoProgressHud(ctx, w, h, scene);
}

/**
 * Draws the clean Apple Liquid Glass 60-second demo progress bar and phase narrative pill.
 */
export function drawDemoProgressHud(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: DemoSceneState
): void {
  ctx.save();
  const pad = 16;
  const barW = w - pad * 2;
  const barY = h - 18;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(pad, barY, barW, 4, 99);
  } else {
    ctx.rect(pad, barY, barW, 4);
  }
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(pad, barY, Math.max(8, barW * scene.progressRatio), 4, 99);
  } else {
    ctx.rect(pad, barY, Math.max(8, barW * scene.progressRatio), 4);
  }
  ctx.fill();

  const secStr = `${String(Math.floor(scene.cycleSec)).padStart(2, '0')}s / 60s`;
  const pillText = `${scene.phaseLabel}  ·  ${secStr}`;
  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const textW = ctx.measureText(pillText).width;
  ctx.fillStyle = 'rgba(12, 14, 20, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(pad, barY - 30, textW + 18, 24, 999);
  } else {
    ctx.rect(pad, barY - 30, textW + 18, 24);
  }
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(244, 244, 245, 0.94)';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, pad + 9, barY - 18);
  ctx.restore();
}
