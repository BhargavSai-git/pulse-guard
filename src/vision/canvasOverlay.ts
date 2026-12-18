import { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { ProjectedDemoLandmarks } from '../services/demo3DRenderer';
import {
  drawDemoProgressHud,
  drawDemoStageBackdrop,
  type DemoSceneState,
} from '../services/demoScenario';
import type { FrameSignals, Point2D, SignalId, TemporalAssessment } from '../types/stress';

interface Connection {
  start: number;
  end: number;
}

const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
];

const HAND_BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// Extra palm triangulation lines so hands match the 3D wireframe mesh aesthetic
const HAND_TRUSS: [number, number][] = [
  [0, 5], [0, 9], [0, 13],
  [1, 5], [2, 5], [2, 9],
  [5, 13], [9, 17], [1, 9],
];

const LEFT_EYE_RING = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
const RIGHT_EYE_RING = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];

export interface OverlayDrawOptions {
  video?: HTMLVideoElement | null;
  demoScene?: DemoSceneState | null;
  demo3DCanvas?: HTMLCanvasElement | null;
  demoProjected?: ProjectedDemoLandmarks | null;
  traceOnly?: boolean;
  mirror: boolean;
  showLandmarks: boolean;
  poseLandmarks?: Point2D[];
  faceLandmarks?: Point2D[];
  handLandmarks?: Point2D[][];
  assessment?: TemporalAssessment | null;
  frameSignals?: FrameSignals | null;
  fps?: number;
}

function drawConnectionSet(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  connections: Connection[],
  px: (pt: Point2D) => number,
  py: (pt: Point2D) => number
): void {
  ctx.beginPath();
  for (let i = 0; i < connections.length; i++) {
    const { start, end } = connections[i];
    const pa = points[start];
    const pb = points[end];
    if (!pa || !pb) continue;
    ctx.moveTo(px(pa), py(pa));
    ctx.lineTo(px(pb), py(pb));
  }
  ctx.stroke();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bracketLen: number,
  color: string,
  lineWidth = 2.5
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';
  ctx.beginPath();

  // Top-left
  ctx.moveTo(x1, y1 + bracketLen);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1 + bracketLen, y1);

  // Top-right
  ctx.moveTo(x2 - bracketLen, y1);
  ctx.lineTo(x2, y1);
  ctx.lineTo(x2, y1 + bracketLen);

  // Bottom-right
  ctx.moveTo(x2, y2 - bracketLen);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x2 - bracketLen, y2);

  // Bottom-left
  ctx.moveTo(x1 + bracketLen, y2);
  ctx.lineTo(x1, y2);
  ctx.lineTo(x1, y2 - bracketLen);

  ctx.stroke();
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bgColor: string,
  textColor: string,
  borderColor: string
): void {
  ctx.save();
  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const boxW = metrics.width + padX * 2;
  const boxH = 22;
  const rx = Math.max(8, Math.min(x - boxW / 2, ctx.canvas.width - boxW - 8));
  const ry = Math.max(8, Math.min(y - boxH / 2, ctx.canvas.height - boxH - 8));

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(rx, ry, boxW, boxH, 999);
  } else {
    ctx.rect(rx, ry, boxW, boxH);
  }
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + padX, ry + boxH / 2 + 0.5);
  ctx.restore();
}

function eyeCenter(
  face: Point2D[],
  ring: number[],
  irisIdx: number,
  px: (pt: Point2D) => number,
  py: (pt: Point2D) => number
): { x: number; y: number } | null {
  if (face.length > irisIdx && face[irisIdx]) {
    return { x: px(face[irisIdx]), y: py(face[irisIdx]) };
  }
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (const idx of ring) {
    const pt = face[idx];
    if (!pt) continue;
    sx += px(pt);
    sy += py(pt);
    count += 1;
  }
  return count > 0 ? { x: sx / count, y: sy / count } : null;
}

export function drawVisionOverlay(
  canvas: HTMLCanvasElement,
  opts: OverlayDrawOptions
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Draw live video or interactive 3D demo scene directly onto canvas
  if (opts.demoScene) {
    if (opts.demo3DCanvas) {
      ctx.drawImage(opts.demo3DCanvas, 0, 0, w, h);
      if (opts.traceOnly) {
        ctx.save();
        ctx.fillStyle = 'rgba(7, 8, 11, 0.78)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      drawDemoProgressHud(ctx, w, h, opts.demoScene);
    } else {
      drawDemoStageBackdrop(ctx, w, h, opts.demoScene);
    }
  } else if (opts.video && opts.video.readyState >= 2 && opts.video.videoWidth > 0) {
    ctx.save();
    if (opts.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(opts.video, 0, 0, w, h);
    ctx.restore();

    if (opts.traceOnly) {
      ctx.save();
      ctx.fillStyle = 'rgba(7, 8, 11, 0.85)';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  if (!opts.showLandmarks) return;

  const px = (pt: Point2D) => (opts.mirror ? (1 - pt.x) * w : pt.x * w);
  const py = (pt: Point2D) => pt.y * h;

  const activeIds = new Set<SignalId>(opts.assessment?.activeConfirmedIds ?? []);
  const instant = opts.frameSignals?.intensities;
  const diag = opts.frameSignals?.diagnostics;
  const level = opts.assessment?.level ?? 'low';

  const isSlump = activeIds.has('DESK_SLUMP') || (instant?.DESK_SLUMP ?? 0) > 0.45;
  const isHunch =
    activeIds.has('FORWARD_HUNCH') ||
    activeIds.has('SHOULDER_TENSION') ||
    (instant?.FORWARD_HUNCH ?? 0) > 0.45;

  const postureColor = isSlump
    ? 'rgba(253, 164, 175, 0.88)'
    : isHunch
      ? 'rgba(252, 211, 77, 0.82)'
      : 'rgba(255, 255, 255, 0.36)';

  // 1. Clean Geometric Posture Alignment
  const pose = opts.poseLandmarks;
  if (pose && pose.length > 24) {
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = postureColor;
    for (const [a, b] of POSE_CONNECTIONS) {
      const pa = pose[a];
      const pb = pose[b];
      if (!pa || !pb) continue;
      if ((pa.visibility ?? 1) < 0.35 || (pb.visibility ?? 1) < 0.35) continue;
      ctx.beginPath();
      ctx.moveTo(px(pa), py(pa));
      ctx.lineTo(px(pb), py(pb));
      ctx.stroke();
    }

    const ls = pose[11];
    const rs = pose[12];
    const nose = pose[0];
    if (ls && rs && nose) {
      const midX = (px(ls) + px(rs)) / 2;
      const midY = (py(ls) + py(rs)) / 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.lineTo(px(nose), py(nose));
      ctx.stroke();
      ctx.setLineDash([]);

      for (const pt of [ls, rs]) {
        ctx.strokeStyle = postureColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px(pt), py(pt), 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. 3D Geodesic Biometric Face Tessellation + Corner Target Brackets
  const face = opts.faceLandmarks;
  let foreheadCenter: { x: number; y: number } | null = null;
  if (opts.demoScene && opts.demoProjected) {
    const { faceBox, foreheadAnchor } = opts.demoProjected;
    foreheadCenter = { x: foreheadAnchor.x * w, y: foreheadAnchor.y * h };

    const isForeheadContact =
      activeIds.has('HAND_ON_FOREHEAD') ||
      activeIds.has('HEAD_IN_HANDS') ||
      (instant?.HAND_ON_FOREHEAD ?? 0) > 0.35 ||
      (instant?.HEAD_IN_HANDS ?? 0) > 0.35;

    const x1 = faceBox.minX * w - 14;
    const y1 = faceBox.minY * h - 14;
    const x2 = faceBox.maxX * w + 14;
    const y2 = faceBox.maxY * h + 10;
    const bracketLen = Math.max(16, Math.min(32, (x2 - x1) * 0.22));
    const bracketColor =
      isForeheadContact || level === 'high'
        ? 'rgba(253, 164, 175, 0.92)'
        : level === 'moderate'
          ? 'rgba(252, 211, 77, 0.88)'
          : 'rgba(96, 165, 250, 0.88)';
    drawCornerBrackets(ctx, x1, y1, x2, y2, bracketLen, bracketColor, 2.4);
  } else if (face && face.length > 400 && opts.demoScene) {
    const glabella = face[9];
    foreheadCenter = { x: px(glabella), y: py(glabella) };
  } else if (face && face.length > 400) {
    ctx.save();
    const isForeheadContact =
      activeIds.has('HAND_ON_FOREHEAD') ||
      activeIds.has('HEAD_IN_HANDS') ||
      (instant?.HAND_ON_FOREHEAD ?? 0) > 0.35 ||
      (instant?.HEAD_IN_HANDS ?? 0) > 0.35;

    const isEyeFatigued =
      activeIds.has('EYE_FATIGUE') || (diag?.eyeClosureScore ?? 0) > 0.48;
    const isBrowFurrowed =
      activeIds.has('BROW_FURROW') || (diag?.browFurrowScore ?? 0) > 0.35;
    const isMouthTense =
      activeIds.has('TENSE_EXPRESSION') || (diag?.mouthTensionScore ?? 0) > 0.38;

    const glabella = face[9];
    foreheadCenter = { x: px(glabella), y: py(glabella) };

    // Compute dynamic face bounding box for sky-blue corner brackets
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < Math.min(468, face.length); i++) {
      const fx = px(face[i]);
      const fy = py(face[i]);
      if (fx < minX) minX = fx;
      if (fy < minY) minY = fy;
      if (fx > maxX) maxX = fx;
      if (fy > maxY) maxY = fy;
    }

    const faceW = maxX - minX;
    const faceH = maxY - minY;
    const boxLeft = minX - faceW * 0.22;
    const boxRight = maxX + faceW * 0.22;
    const boxTop = minY - faceH * 0.24;
    const boxBottom = maxY + faceH * 0.12;
    const bracketLen = Math.max(16, Math.min(36, faceW * 0.22));

    const bracketColor =
      isForeheadContact || level === 'high'
        ? 'rgba(253, 164, 175, 0.92)'
        : level === 'moderate'
          ? 'rgba(252, 211, 77, 0.88)'
          : 'rgba(96, 165, 250, 0.88)';
    drawCornerBrackets(ctx, boxLeft, boxTop, boxRight, boxBottom, bracketLen, bracketColor, 2.5);

    // 2A. Dense Geodesic Wireframe Mesh (batched in one draw call)
    ctx.strokeStyle = isForeheadContact
      ? 'rgba(253, 164, 175, 0.28)'
      : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.7;
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_TESSELATION, px, py);

    // 2B. Subtle luminous vertex nodes at mesh intersections
    ctx.fillStyle = isForeheadContact
      ? 'rgba(254, 205, 211, 0.55)'
      : 'rgba(255, 255, 255, 0.52)';
    for (let i = 0; i < Math.min(468, face.length); i++) {
      const vx = px(face[i]);
      const vy = py(face[i]);
      ctx.fillRect(vx - 0.8, vy - 0.8, 1.6, 1.6);
    }

    // 2C. High-contrast Lip & Eyebrow Contours
    ctx.strokeStyle = isMouthTense
      ? 'rgba(252, 211, 77, 0.82)'
      : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = isMouthTense ? 1.5 : 1.05;
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_LIPS, px, py);

    ctx.strokeStyle = isBrowFurrowed
      ? 'rgba(252, 211, 77, 0.88)'
      : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = isBrowFurrowed ? 1.7 : 1.15;
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW, px, py);
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW, px, py);

    // 2D. Crisp Eye & Iris Biometric Reticles
    const eyeStroke = isEyeFatigued
      ? 'rgba(253, 164, 175, 0.96)'
      : 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = eyeStroke;
    ctx.lineWidth = isEyeFatigued ? 1.9 : 1.35;
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, px, py);
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, px, py);

    ctx.strokeStyle = isEyeFatigued
      ? 'rgba(253, 164, 175, 0.9)'
      : 'rgba(147, 197, 253, 0.9)';
    ctx.lineWidth = 1.15;
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS, px, py);
    drawConnectionSet(ctx, face, FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS, px, py);

    const leftIris = eyeCenter(face, LEFT_EYE_RING, 473, px, py);
    const rightIris = eyeCenter(face, RIGHT_EYE_RING, 468, px, py);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (const iris of [leftIris, rightIris]) {
      if (!iris) continue;
      ctx.beginPath();
      ctx.arc(iris.x, iris.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isEyeFatigued && leftIris) {
      drawPill(
        ctx,
        leftIris.x,
        leftIris.y - 24,
        'Eyes Closing',
        'rgba(15, 17, 23, 0.72)',
        '#fecdd3',
        'rgba(253, 164, 175, 0.45)'
      );
    }

    ctx.restore();
  }

  // 3. Triangulated Wireframe Hand Mesh + Corner Ticks + Forehead Proximity Tether
  const hands = opts.handLandmarks ?? [];
  const handContactConfirmed =
    activeIds.has('HAND_ON_FOREHEAD') || activeIds.has('HEAD_IN_HANDS');
  const handInstantContact =
    (instant?.HAND_ON_FOREHEAD ?? 0) > 0.32 || (instant?.HEAD_IN_HANDS ?? 0) > 0.32;
  const neckRubActive =
    activeIds.has('NECK_RUB') || (instant?.NECK_RUB ?? 0) > 0.35;
  const handApproaching =
    (diag?.handForeheadMinDist ?? 9.99) > 0 && (diag?.handForeheadMinDist ?? 9.99) < 1.05;

  for (const hand of hands) {
    if (hand.length < 21) continue;
    ctx.save();
    const isContact = handContactConfirmed || handInstantContact;
    const isNeckContact = neckRubActive && !isContact;
    const handStroke = isContact
      ? 'rgba(253, 164, 175, 0.9)'
      : isNeckContact || handApproaching
        ? 'rgba(252, 211, 77, 0.88)'
        : 'rgba(255, 255, 255, 0.72)';

    // Palm triangulation truss
    ctx.strokeStyle = isContact
      ? 'rgba(253, 164, 175, 0.4)'
      : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (const [a, b] of HAND_TRUSS) {
      ctx.moveTo(px(hand[a]), py(hand[a]));
      ctx.lineTo(px(hand[b]), py(hand[b]));
    }
    ctx.stroke();

    // Finger & palm structural wireframe
    ctx.strokeStyle = handStroke;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    for (const [a, b] of HAND_BONES) {
      ctx.moveTo(px(hand[a]), py(hand[a]));
      ctx.lineTo(px(hand[b]), py(hand[b]));
    }
    ctx.stroke();

    // Joint vertex nodes & compute hand bbox for subtle corner ticks
    let hMinX = Infinity;
    let hMinY = Infinity;
    let hMaxX = -Infinity;
    let hMaxY = -Infinity;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    for (let i = 0; i < 21; i++) {
      const hx = px(hand[i]);
      const hy = py(hand[i]);
      if (hx < hMinX) hMinX = hx;
      if (hy < hMinY) hMinY = hy;
      if (hx > hMaxX) hMaxX = hx;
      if (hy > hMaxY) hMaxY = hy;
      const isKey = i === 0 || i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(hx, hy, isKey ? 2.6 : 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    const hw = Math.max(24, hMaxX - hMinX);
    drawCornerBrackets(
      ctx,
      hMinX - 10,
      hMinY - 10,
      hMaxX + 10,
      hMaxY + 10,
      Math.max(8, Math.min(16, hw * 0.2)),
      isContact
        ? 'rgba(253, 164, 175, 0.85)'
        : isNeckContact || handApproaching
          ? 'rgba(252, 211, 77, 0.82)'
          : 'rgba(96, 165, 250, 0.72)',
      1.6
    );

    const palm = hand[9];
    const palmX = px(palm);
    const palmY = py(palm);

    if (foreheadCenter && (isContact || handApproaching)) {
      ctx.strokeStyle = isContact
        ? 'rgba(253, 164, 175, 0.88)'
        : 'rgba(252, 211, 77, 0.78)';
      ctx.lineWidth = isContact ? 1.6 : 1.25;
      if (!isContact) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(palmX, palmY);
      ctx.lineTo(foreheadCenter.x, foreheadCenter.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const midX = (palmX + foreheadCenter.x) / 2;
      const midY = (palmY + foreheadCenter.y) / 2;
      drawPill(
        ctx,
        midX,
        midY - 14,
        isContact ? 'Forehead Contact' : 'Approaching Forehead',
        'rgba(15, 17, 23, 0.74)',
        isContact ? '#fecdd3' : '#fef08a',
        isContact ? 'rgba(253, 164, 175, 0.45)' : 'rgba(252, 211, 77, 0.4)'
      );
    } else if (isNeckContact) {
      drawPill(
        ctx,
        palmX,
        palmY - 22,
        'Neck Rub Detected',
        'rgba(15, 17, 23, 0.74)',
        '#fef08a',
        'rgba(252, 211, 77, 0.42)'
      );
    }

    ctx.restore();
  }

  // 4. Subtle Coral Frame Hairline on High Stress
  if (level === 'high') {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
    ctx.restore();
  }
}
