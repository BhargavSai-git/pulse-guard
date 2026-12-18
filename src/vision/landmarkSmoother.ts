import type { Point2D } from '../types/stress';

function lerpPoints(
  current: Point2D[] | undefined,
  target: Point2D[] | undefined,
  alpha: number
): Point2D[] | undefined {
  if (!target) return undefined;
  if (!current || current.length !== target.length) {
    return target.map((pt) => ({ ...pt }));
  }

  const out: Point2D[] = new Array(target.length);
  for (let i = 0; i < target.length; i++) {
    const c = current[i];
    const t = target[i];
    out[i] = {
      x: c.x + (t.x - c.x) * alpha,
      y: c.y + (t.y - c.y) * alpha,
      z: t.z !== undefined && c.z !== undefined ? c.z + (t.z - c.z) * alpha : t.z,
      visibility: t.visibility,
    };
  }
  return out;
}

/**
 * Smooths ~15 FPS MediaPipe landmarks to silky 60 FPS canvas motion.
 */
export class LandmarkSmoother {
  private targetPose?: Point2D[];
  private targetFace?: Point2D[];
  private targetHands: Point2D[][] = [];

  private currentPose?: Point2D[];
  private currentFace?: Point2D[];
  private currentHands: Point2D[][] = [];

  public setTargets(
    pose?: Point2D[],
    face?: Point2D[],
    hands: Point2D[][] = []
  ): void {
    this.targetPose = pose;
    this.targetFace = face;
    this.targetHands = hands;
  }

  public step(alpha = 0.36): {
    poseLandmarks?: Point2D[];
    faceLandmarks?: Point2D[];
    handLandmarks: Point2D[][];
  } {
    this.currentPose = lerpPoints(this.currentPose, this.targetPose, alpha);
    this.currentFace = lerpPoints(this.currentFace, this.targetFace, alpha);

    if (this.targetHands.length === 0) {
      this.currentHands = [];
    } else if (this.currentHands.length !== this.targetHands.length) {
      this.currentHands = this.targetHands.map((h) => h.map((p) => ({ ...p })));
    } else {
      this.currentHands = this.targetHands.map(
        (hand, idx) => lerpPoints(this.currentHands[idx], hand, alpha) ?? hand
      );
    }

    return {
      poseLandmarks: this.currentPose,
      faceLandmarks: this.currentFace,
      handLandmarks: this.currentHands,
    };
  }

  public reset(): void {
    this.targetPose = undefined;
    this.targetFace = undefined;
    this.targetHands = [];
    this.currentPose = undefined;
    this.currentFace = undefined;
    this.currentHands = [];
  }
}
