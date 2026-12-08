import * as faceapi from '@vladmandic/face-api';
import { SCHOOL_SAMPLES } from '../data/studioSamples';
import type {
  BoundingBox,
  DetectedFace,
  EmotionKey,
  EmotionScores,
  MirrorSettings,
  PendingEnrollmentCapture,
  StudentProfile,
} from '../types/mirror';
import { EMOTION_ORDER } from './greetings';

const LOCAL_MODEL_URL = '/models';
const FALLBACK_CDN_MODEL_URL =
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';

let modelsLoaded = false;
let activeBackend = 'INITIALIZING';

export interface ModelLoadProgress {
  step: string;
  percent: number;
}

export interface FrameAnalysisResult {
  faces: DetectedFace[];
  inferenceMs: number;
}

export interface TrackMemory {
  trackId: string;
  cx: number;
  cy: number;
  emotions: EmotionScores;
}

export async function initFaceModels(
  onProgress?: (progress: ModelLoadProgress) => void
): Promise<string> {
  if (modelsLoaded) {
    onProgress?.({ step: 'ATTENDANCE VISION READY', percent: 100 });
    return activeBackend;
  }

  onProgress?.({ step: 'INITIALIZING NEURAL ENGINE', percent: 12 });

  interface TfBackendRuntime {
    setBackend?: (name: string) => Promise<boolean>;
    ready?: () => Promise<void>;
    getBackend?: () => string;
  }

  try {
    const tfRuntime = faceapi.tf as unknown as TfBackendRuntime | undefined;
    if (tfRuntime && typeof tfRuntime.setBackend === 'function') {
      try {
        await tfRuntime.setBackend('webgl');
      } catch {
        await tfRuntime.setBackend('cpu');
      }
      if (typeof tfRuntime.ready === 'function') {
        await tfRuntime.ready();
      }
      activeBackend =
        typeof tfRuntime.getBackend === 'function'
          ? (tfRuntime.getBackend() || 'webgl').toUpperCase()
          : 'WEBGL';
    } else {
      activeBackend = 'WEBGL';
    }
  } catch {
    activeBackend = 'CPU';
  }

  const loadFromUri = async (baseUrl: string) => {
    onProgress?.({ step: 'LOADING FACE DETECTOR', percent: 30 });
    await faceapi.nets.tinyFaceDetector.loadFromUri(baseUrl);

    onProgress?.({ step: 'LOADING 68-POINT LANDMARK MESH', percent: 54 });
    await faceapi.nets.faceLandmark68Net.loadFromUri(baseUrl);

    onProgress?.({ step: 'LOADING STUDENT MOOD CLASSIFIER', percent: 74 });
    await faceapi.nets.faceExpressionNet.loadFromUri(baseUrl);

    onProgress?.({ step: 'LOADING 128-D STUDENT ENCODER', percent: 92 });
    await faceapi.nets.faceRecognitionNet.loadFromUri(baseUrl);
  };

  try {
    await loadFromUri(LOCAL_MODEL_URL);
  } catch {
    await loadFromUri(FALLBACK_CDN_MODEL_URL);
  }

  modelsLoaded = true;
  onProgress?.({ step: 'ATTENDANCE VISION READY', percent: 100 });
  return activeBackend;
}

export function getActiveBackend(): string {
  return activeBackend;
}

function normalizeEmotions(raw: faceapi.FaceExpressions): EmotionScores {
  return {
    happy: clamp01(raw.happy ?? 0),
    surprised: clamp01(raw.surprised ?? 0),
    neutral: clamp01(raw.neutral ?? 0),
    sad: clamp01(raw.sad ?? 0),
    angry: clamp01(raw.angry ?? 0),
    fearful: clamp01(raw.fearful ?? 0),
    disgusted: clamp01(raw.disgusted ?? 0),
  };
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function findDominantEmotion(scores: EmotionScores): {
  key: EmotionKey;
  score: number;
} {
  let bestKey: EmotionKey = 'neutral';
  let bestVal = -1;
  for (const key of EMOTION_ORDER) {
    if (scores[key] > bestVal) {
      bestVal = scores[key];
      bestKey = key;
    }
  }
  return { key: bestKey, score: Math.max(0, bestVal) };
}

function matchDescriptorToStudents(
  descriptor: Float32Array,
  students: StudentProfile[],
  threshold: number
): {
  student: StudentProfile | null;
  bestDistance: number | null;
} {
  if (students.length === 0) {
    return { student: null, bestDistance: null };
  }

  let bestStudent: StudentProfile | null = null;
  let minDistance = Number.POSITIVE_INFINITY;

  for (const student of students) {
    for (const refDescriptor of student.descriptors) {
      if (refDescriptor.length !== descriptor.length) continue;
      const dist = faceapi.euclideanDistance(descriptor, refDescriptor);
      if (dist < minDistance) {
        minDistance = dist;
        bestStudent = student;
      }
    }
  }

  if (!Number.isFinite(minDistance)) {
    return { student: null, bestDistance: null };
  }

  if (bestStudent && minDistance <= threshold) {
    return { student: bestStudent, bestDistance: minDistance };
  }

  return { student: null, bestDistance: minDistance };
}

export async function analyzeFrame(
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  students: StudentProfile[],
  settings: MirrorSettings,
  prevTracks: TrackMemory[]
): Promise<{ result: FrameAnalysisResult; nextTracks: TrackMemory[] }> {
  const start = performance.now();

  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: settings.inputSize,
    scoreThreshold: settings.scoreThreshold,
  });

  const detections = await faceapi
    .detectAllFaces(input, options)
    .withFaceLandmarks()
    .withFaceExpressions()
    .withFaceDescriptors();

  const inferenceMs = Math.max(1, Math.round(performance.now() - start));

  const sorted = [...detections].sort(
    (a, b) => a.detection.box.x - b.detection.box.x
  );

  const usedTrackIds = new Set<string>();
  const nextTracks: TrackMemory[] = [];
  const faces: DetectedFace[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const det = sorted[i];
    const box: BoundingBox = {
      x: det.detection.box.x,
      y: det.detection.box.y,
      width: det.detection.box.width,
      height: det.detection.box.height,
    };
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    let matchedPrev: TrackMemory | null = null;
    let bestTrackDist = Math.max(box.width, box.height) * 0.85;
    for (const prev of prevTracks) {
      if (usedTrackIds.has(prev.trackId)) continue;
      const d = Math.hypot(prev.cx - cx, prev.cy - cy);
      if (d < bestTrackDist) {
        bestTrackDist = d;
        matchedPrev = prev;
      }
    }

    const trackId = matchedPrev
      ? matchedPrev.trackId
      : `face-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
    usedTrackIds.add(trackId);

    const rawEmotions = normalizeEmotions(det.expressions);
    const alpha = clamp01(settings.emotionSmoothing);
    const smoothedEmotions: EmotionScores = matchedPrev
      ? {
          happy:
            alpha * matchedPrev.emotions.happy + (1 - alpha) * rawEmotions.happy,
          surprised:
            alpha * matchedPrev.emotions.surprised +
            (1 - alpha) * rawEmotions.surprised,
          neutral:
            alpha * matchedPrev.emotions.neutral +
            (1 - alpha) * rawEmotions.neutral,
          sad: alpha * matchedPrev.emotions.sad + (1 - alpha) * rawEmotions.sad,
          angry:
            alpha * matchedPrev.emotions.angry + (1 - alpha) * rawEmotions.angry,
          fearful:
            alpha * matchedPrev.emotions.fearful +
            (1 - alpha) * rawEmotions.fearful,
          disgusted:
            alpha * matchedPrev.emotions.disgusted +
            (1 - alpha) * rawEmotions.disgusted,
        }
      : rawEmotions;

    nextTracks.push({
      trackId,
      cx,
      cy,
      emotions: smoothedEmotions,
    });

    const { key: dominantEmotion, score: dominantEmotionScore } =
      findDominantEmotion(smoothedEmotions);

    const { student, bestDistance } = matchDescriptorToStudents(
      det.descriptor,
      students,
      settings.matchThreshold
    );

    const isKnown = student !== null;
    const confidence =
      bestDistance !== null
        ? Math.max(0, Math.min(99, Math.round((1 - bestDistance / 1.15) * 100)))
        : 0;

    const landmarks = det.landmarks.positions.map((pt) => ({
      x: pt.x,
      y: pt.y,
    }));

    faces.push({
      trackId,
      box,
      landmarks,
      descriptor: det.descriptor,
      studentId: student?.id ?? null,
      rollNumber: student?.rollNumber ?? null,
      label: student ? student.name : 'Unknown visitor',
      gradeSection: student ? student.gradeSection : null,
      homeroomNote: student ? student.homeroomNote : null,
      isKnown,
      distance: bestDistance,
      confidence,
      detectionScore: det.detection.score,
      dominantEmotion,
      dominantEmotionScore,
      emotions: smoothedEmotions,
    });
  }

  return {
    result: { faces, inferenceMs },
    nextTracks,
  };
}

export function cropFaceThumbnail(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  box: BoundingBox,
  mirrorFlip = false,
  outputSize = 180
): string {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  if (!srcW || !srcH) return '';

  const side = Math.max(box.width, box.height) * 1.55;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.46;

  const sx = Math.max(0, Math.min(srcW - 1, cx - side / 2));
  const sy = Math.max(0, Math.min(srcH - 1, cy - side / 2));
  const sw = Math.min(side, srcW - sx);
  const sh = Math.min(side, srcH - sy);

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#E8F1FC';
  ctx.fillRect(0, 0, outputSize, outputSize);

  ctx.save();
  if (mirrorFlip) {
    ctx.translate(outputSize, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outputSize, outputSize);
  ctx.restore();

  try {
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch {
    return '';
  }
}

export async function extractEnrollmentCaptureFromSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  mirrorFlip = false
): Promise<PendingEnrollmentCapture> {
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 512,
    scoreThreshold: 0.35,
  });

  const detections = await faceapi
    .detectAllFaces(source, options)
    .withFaceLandmarks()
    .withFaceExpressions()
    .withFaceDescriptors();

  if (detections.length === 0) {
    throw new Error(
      'NO FACE DETECTED. ENSURE THE STUDENT IS WELL-LIT AND FACING THE CAMERA.'
    );
  }

  const primary = detections.reduce((best, curr) => {
    const bestArea = best.detection.box.width * best.detection.box.height;
    const currArea = curr.detection.box.width * curr.detection.box.height;
    return currArea > bestArea ? curr : best;
  });

  const rawEmotions = normalizeEmotions(primary.expressions);
  const { key: detectedEmotion } = findDominantEmotion(rawEmotions);
  const thumbnailDataUrl = cropFaceThumbnail(
    source,
    {
      x: primary.detection.box.x,
      y: primary.detection.box.y,
      width: primary.detection.box.width,
      height: primary.detection.box.height,
    },
    mirrorFlip
  );

  return {
    descriptor: Array.from(primary.descriptor),
    thumbnailDataUrl,
    detectedEmotion,
  };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to load portrait: ${src}`));
    img.src = src;
  });
}

export async function buildSeededStudents(): Promise<StudentProfile[]> {
  const seedSamples = SCHOOL_SAMPLES.filter((s) => s.isStudentSeed);
  const students: StudentProfile[] = [];

  for (const sample of seedSamples) {
    try {
      const img = await loadImageElement(sample.imageUrl);
      const capture = await extractEnrollmentCaptureFromSource(img, false);
      students.push({
        id: sample.id,
        rollNumber: sample.rollNumber,
        name: sample.name,
        gradeSection: sample.gradeSection,
        homeroomNote: sample.defaultNote,
        avatarDataUrl: capture.thumbnailDataUrl || sample.imageUrl,
        descriptors: [capture.descriptor],
        enrolledAt: Date.now(),
        isSeeded: true,
      });
    } catch {
      // Skip if any single portrait fails to load
    }
  }

  return students;
}
