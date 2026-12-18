export type SignalId =
  | 'DESK_SLUMP'
  | 'FORWARD_HUNCH'
  | 'SHOULDER_TENSION'
  | 'HAND_ON_FOREHEAD'
  | 'HEAD_IN_HANDS'
  | 'NECK_RUB'
  | 'BROW_FURROW'
  | 'TENSE_EXPRESSION'
  | 'EYE_FATIGUE'
  | 'HIGH_FIDGETING';

export type SignalCategory = 'posture' | 'gesture' | 'emotion' | 'movement';

export type StressLevel = 'low' | 'moderate' | 'high';

export type EmotionState =
  | 'Calm / Focused'
  | 'Concentrating'
  | 'Strained / Tense'
  | 'Fatigued / Overwhelmed';

export type ObservationWindowSec = 15 | 30 | 60;

export interface Point2D {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface BlendshapeEntry {
  categoryName: string;
  score: number;
}

export interface CalibrationBaseline {
  neckRatio: number;
  earToShoulderRatio: number;
  shoulderWidth: number;
  faceWidth: number;
  browBaseline: number;
  capturedAt: number;
  isDefault?: boolean;
}

export interface SignalDefinition {
  id: SignalId;
  label: string;
  shortLabel: string;
  category: SignalCategory;
  description: string;
  weight: number;
}

export interface SensitivityConfig {
  postureThresholdMultiplier: number; // default 1.0 (higher = more sensitive)
  gestureDistanceMultiplier: number; // default 1.0
  emotionSensitivity: number; // default 1.0
  fidgetSensitivity: number; // default 1.0
  debounceMs: number; // e.g. 1800ms
}

export interface SignalDiagnostics {
  neckRatio: number;
  earToShoulderRatio: number;
  shoulderWidth: number;
  headPitchDeg: number;
  headRollDeg: number;
  handForeheadMinDist: number;
  handsNearFaceCount: number;
  browFurrowScore: number;
  mouthTensionScore: number;
  eyeClosureScore: number;
  yawnScore: number;
  blinksPerMinute: number;
  motionEnergy: number;
  poseDetected: boolean;
  faceDetected: boolean;
  handsDetected: number;
}

export interface FrameSignals {
  timestamp: number;
  intensities: Record<SignalId, number>; // 0..1 instantaneous intensity
  emotion: EmotionState;
  diagnostics: SignalDiagnostics;
}

export interface SignalTemporalState {
  id: SignalId;
  label: string;
  category: SignalCategory;
  instantIntensity: number; // 0..1
  isRawActive: boolean;
  isConfirmed: boolean; // passed debounce threshold
  currentBoutMs: number;
  persistenceRatio: number; // 0..1 fraction of window confirmed
  episodeCount: number; // distinct confirmed bouts in window
}

export interface TimelinePoint {
  timestamp: number;
  timeLabel: string;
  stressScore: number;
  postureScore: number;
  gestureScore: number;
  emotionScore: number;
  movementScore: number;
}

export interface StressEvent {
  id: string;
  timestamp: number;
  type: 'signal_confirmed' | 'high_stress_alert' | 'recovery';
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  signalId?: SignalId;
  stressScore: number;
}

export interface TemporalAssessment {
  timestamp: number;
  stressScore: number; // 0..100 smoothed
  rawCompositeScore: number; // 0..100 pre-EMA
  level: StressLevel;
  emotion: EmotionState;
  subScores: {
    posture: number;
    gesture: number;
    emotion: number;
    movement: number;
  };
  signals: Record<SignalId, SignalTemporalState>;
  activeConfirmedIds: SignalId[];
  coOccurringModalities: number;
  activeAlert: {
    title: string;
    recommendation: string;
    triggeredAt: number;
  } | null;
}

export interface SessionRecord {
  id: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  windowSeconds: ObservationWindowSec;
  avgStressScore: number;
  peakStressScore: number;
  highStressDurationSec: number;
  topTriggers: { id: SignalId; label: string; count: number }[];
  eventsCount: number;
  sourceType: 'webcam' | 'video' | 'demo';
  events?: StressEvent[];
  timeline?: { timeLabel: string; stressScore: number }[];
}

export interface TeamMemberStatus {
  id: string;
  name: string;
  role: string;
  isLive: boolean;
  stressScore: number;
  level: StressLevel;
  emotion: EmotionState;
  activeSignals: string[];
  history: number[];
  lastUpdated: number;
}
