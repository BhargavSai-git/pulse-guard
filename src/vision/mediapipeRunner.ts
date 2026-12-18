import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from '@mediapipe/tasks-vision';
import type { BlendshapeEntry, Point2D } from '../types/stress';
import { getPublicAssetUrl } from '../utils/assetUrl';
import type { RawLandmarkInput } from './signalExtractor';

const LOCAL_WASM_PATH = getPublicAssetUrl('mediapipe/wasm');
const CDN_WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';

const MODEL_PATHS = {
  pose: {
    local: getPublicAssetUrl('mediapipe/models/pose_landmarker_lite.task'),
    cdn: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  },
  face: {
    local: getPublicAssetUrl('mediapipe/models/face_landmarker.task'),
    cdn: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
  },
  hand: {
    local: getPublicAssetUrl('mediapipe/models/hand_landmarker.task'),
    cdn: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
  },
};

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

async function resolveAssetUrl(localUrl: string, cdnUrl: string): Promise<string> {
  return (await assetExists(localUrl)) ? localUrl : cdnUrl;
}

export interface VisionDetectionResult {
  input: RawLandmarkInput;
  poseLandmarks: Point2D[] | undefined;
  faceLandmarks: Point2D[] | undefined;
  handLandmarks: Point2D[][];
}

export class MediaPipeRunner {
  private poseLandmarker: PoseLandmarker | null = null;
  private faceLandmarker: FaceLandmarker | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private monotonicTimestampMs = 0;

  public async init(onProgress?: (status: string) => void): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.doInit(onProgress).catch((err) => {
      this.initPromise = null;
      throw err;
    });

    return this.initPromise;
  }

  private async doInit(onProgress?: (status: string) => void): Promise<void> {
    onProgress?.('Loading MediaPipe WASM runtime...');
    const wasmExistsLocally = await assetExists(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`);
    const wasmRoot = wasmExistsLocally ? LOCAL_WASM_PATH : CDN_WASM_PATH;
    const vision = await FilesetResolver.forVisionTasks(wasmRoot);

    const [poseModel, faceModel, handModel] = await Promise.all([
      resolveAssetUrl(MODEL_PATHS.pose.local, MODEL_PATHS.pose.cdn),
      resolveAssetUrl(MODEL_PATHS.face.local, MODEL_PATHS.face.cdn),
      resolveAssetUrl(MODEL_PATHS.hand.local, MODEL_PATHS.hand.cdn),
    ]);

    onProgress?.('Initializing Pose Landmarker...');
    this.poseLandmarker = await this.createWithDelegateFallback((delegate) =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: poseModel, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      })
    );

    onProgress?.('Initializing Face & Blendshape Landmarker...');
    this.faceLandmarker = await this.createWithDelegateFallback((delegate) =>
      FaceLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: faceModel, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.4,
        minFacePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      })
    );

    onProgress?.('Initializing Hand Gesture Landmarker...');
    this.handLandmarker = await this.createWithDelegateFallback((delegate) =>
      HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: handModel, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.4,
        minHandPresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      })
    );

    this.initialized = true;
    onProgress?.('Vision models ready');
  }

  private async createWithDelegateFallback<T>(
    factory: (delegate: 'GPU' | 'CPU') => Promise<T>
  ): Promise<T> {
    try {
      return await factory('GPU');
    } catch {
      return await factory('CPU');
    }
  }

  public isReady(): boolean {
    return this.initialized;
  }

  public detectFrame(
    video: HTMLVideoElement,
    wallClockMs: number,
    perfNowMs: number
  ): VisionDetectionResult | null {
    if (!this.initialized) return null;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    // MediaPipe VIDEO mode expects strictly increasing performance.now() timestamps
    const nextTs = Math.max(this.monotonicTimestampMs + 1, Math.floor(perfNowMs));
    this.monotonicTimestampMs = nextTs;

    let poseLandmarks: Point2D[] | undefined;
    let faceLandmarks: Point2D[] | undefined;
    let faceBlendshapes: BlendshapeEntry[] | undefined;
    let faceMatrix: number[] | undefined;
    let handLandmarks: Point2D[][] = [];

    if (this.poseLandmarker) {
      try {
        const poseRes = this.poseLandmarker.detectForVideo(video, nextTs);
        poseLandmarks = poseRes.landmarks?.[0] as Point2D[] | undefined;
      } catch (err) {
        console.warn('PoseLandmarker frame error:', err);
      }
    }

    if (this.faceLandmarker) {
      try {
        const faceRes = this.faceLandmarker.detectForVideo(video, nextTs);
        faceLandmarks = faceRes.faceLandmarks?.[0] as Point2D[] | undefined;
        faceBlendshapes = faceRes.faceBlendshapes?.[0]?.categories as
          | BlendshapeEntry[]
          | undefined;
        faceMatrix = faceRes.facialTransformationMatrixes?.[0]?.data
          ? Array.from(faceRes.facialTransformationMatrixes[0].data)
          : undefined;
      } catch (err) {
        console.warn('FaceLandmarker frame error:', err);
      }
    }

    if (this.handLandmarker) {
      try {
        const handRes = this.handLandmarker.detectForVideo(video, nextTs);
        handLandmarks = (handRes.landmarks ?? []) as Point2D[][];
      } catch (err) {
        console.warn('HandLandmarker frame error:', err);
      }
    }

    return {
      input: {
        timestamp: wallClockMs,
        poseLandmarks,
        faceLandmarks,
        faceBlendshapes,
        faceMatrix,
        handLandmarks,
      },
      poseLandmarks,
      faceLandmarks,
      handLandmarks,
    };
  }

  public close(): void {
    this.poseLandmarker?.close();
    this.faceLandmarker?.close();
    this.handLandmarker?.close();
    this.poseLandmarker = null;
    this.faceLandmarker = null;
    this.handLandmarker = null;
    this.initialized = false;
    this.initPromise = null;
  }
}

let sharedRunner: MediaPipeRunner | null = null;

export function getSharedMediaPipeRunner(): MediaPipeRunner {
  if (!sharedRunner) {
    sharedRunner = new MediaPipeRunner();
  }
  return sharedRunner;
}
