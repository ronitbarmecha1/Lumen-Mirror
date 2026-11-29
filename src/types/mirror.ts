export type EmotionKey =
  | 'happy'
  | 'surprised'
  | 'neutral'
  | 'sad'
  | 'angry'
  | 'fearful'
  | 'disgusted';

export type EmotionScores = Record<EmotionKey, number>;

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  greeting: string;
  avatarDataUrl: string;
  descriptors: number[][];
  enrolledAt: number;
  isSeeded?: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFace {
  trackId: string;
  box: BoundingBox;
  landmarks: Point2D[];
  descriptor: Float32Array;
  memberId: string | null;
  label: string;
  role: string | null;
  greeting: string | null;
  isKnown: boolean;
  distance: number | null;
  confidence: number;
  detectionScore: number;
  dominantEmotion: EmotionKey;
  dominantEmotionScore: number;
  emotions: EmotionScores;
}

export interface SightingLogEntry {
  id: string;
  timestamp: number;
  label: string;
  role: string | null;
  isKnown: boolean;
  memberId: string | null;
  dominantEmotion: EmotionKey;
  emotionScore: number;
  distance: number | null;
  thumbnailDataUrl: string;
}

export type MirrorSource = 'webcam' | 'samples' | 'upload';

export type SidebarTab = 'inspector' | 'roster' | 'log' | 'calibration';

export interface MirrorSettings {
  matchThreshold: number;
  inputSize: 320 | 416 | 512;
  scoreThreshold: number;
  emotionSmoothing: number;
  showFrame: boolean;
  showLandmarks: boolean;
  showEmotions: boolean;
  isMirrored: boolean;
  voiceAnnounce: boolean;
  announceCooldownSec: number;
}

export interface StudioSample {
  id: string;
  name: string;
  role: string;
  expressionNote: string;
  imageUrl: string;
  isTeamSeed: boolean;
  defaultGreeting: string;
}

export interface PendingEnrollmentCapture {
  descriptor: number[];
  thumbnailDataUrl: string;
  detectedEmotion: EmotionKey;
}
