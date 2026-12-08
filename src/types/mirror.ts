export type EmotionKey =
  | 'happy'
  | 'surprised'
  | 'neutral'
  | 'sad'
  | 'angry'
  | 'fearful'
  | 'disgusted';

export type EmotionScores = Record<EmotionKey, number>;

export type AttendanceStatus = 'present' | 'late' | 'absent';

export type AttendanceMode = 'on-time' | 'late';

export interface ClassPeriod {
  id: string;
  code: string;
  title: string;
  room: string;
  timeLabel: string;
}

export interface StudentProfile {
  id: string;
  rollNumber: string;
  name: string;
  gradeSection: string;
  homeroomNote: string;
  avatarDataUrl: string;
  descriptors: number[][];
  enrolledAt: number;
  isSeeded?: boolean;
}

export interface AttendanceRecord {
  key: string;
  dateKey: string;
  periodId: string;
  studentId: string;
  status: AttendanceStatus;
  checkedInAt: number | null;
  dominantEmotion: EmotionKey | null;
  emotionScore: number | null;
  distance: number | null;
  method: 'face' | 'manual';
  thumbnailDataUrl: string;
}

export interface VisitorAlertEntry {
  id: string;
  timestamp: number;
  dateKey: string;
  periodId: string;
  dominantEmotion: EmotionKey;
  emotionScore: number;
  distance: number | null;
  thumbnailDataUrl: string;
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
  studentId: string | null;
  rollNumber: string | null;
  label: string;
  gradeSection: string | null;
  homeroomNote: string | null;
  isKnown: boolean;
  distance: number | null;
  confidence: number;
  detectionScore: number;
  dominantEmotion: EmotionKey;
  dominantEmotionScore: number;
  emotions: EmotionScores;
}

export type MirrorSource = 'webcam' | 'samples' | 'upload';

export type SidebarTab = 'rollcall' | 'sheet' | 'students' | 'calibration';

export interface MirrorSettings {
  matchThreshold: number;
  inputSize: 320 | 416 | 512;
  scoreThreshold: number;
  emotionSmoothing: number;
  autoCheckInFrames: 1 | 2 | 3 | 4;
  attendanceMode: AttendanceMode;
  showFrame: boolean;
  showLandmarks: boolean;
  showEmotions: boolean;
  isMirrored: boolean;
  voiceAnnounce: boolean;
  announceCooldownSec: number;
}

export interface SchoolSample {
  id: string;
  rollNumber: string;
  name: string;
  gradeSection: string;
  expressionNote: string;
  imageUrl: string;
  isStudentSeed: boolean;
  defaultNote: string;
}

export interface PendingEnrollmentCapture {
  descriptor: number[];
  thumbnailDataUrl: string;
  detectedEmotion: EmotionKey;
}
