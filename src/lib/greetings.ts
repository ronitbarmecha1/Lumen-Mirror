import type {
  AttendanceRecord,
  AttendanceStatus,
  DetectedFace,
  EmotionKey,
} from '../types/mirror';

export interface EmotionMeta {
  key: EmotionKey;
  label: string;
  shortLabel: string;
  barClass: string;
  textClass: string;
  hudTextClass: string;
  canvasColor: string;
}

export const EMOTION_ORDER: EmotionKey[] = [
  'happy',
  'surprised',
  'neutral',
  'sad',
  'angry',
  'fearful',
  'disgusted',
];

export const EMOTION_META: Record<EmotionKey, EmotionMeta> = {
  happy: {
    key: 'happy',
    label: 'HAPPY',
    shortLabel: 'HAPPY',
    barClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    hudTextClass: 'text-emerald-300',
    canvasColor: '#10B981',
  },
  surprised: {
    key: 'surprised',
    label: 'SURPRISED',
    shortLabel: 'SURPRISED',
    barClass: 'bg-amber-500',
    textClass: 'text-amber-700',
    hudTextClass: 'text-amber-300',
    canvasColor: '#F59E0B',
  },
  neutral: {
    key: 'neutral',
    label: 'CALM',
    shortLabel: 'CALM',
    barClass: 'bg-blue-600',
    textClass: 'text-blue-800',
    hudTextClass: 'text-sky-300',
    canvasColor: '#3B82F6',
  },
  sad: {
    key: 'sad',
    label: 'SAD',
    shortLabel: 'SAD',
    barClass: 'bg-indigo-600',
    textClass: 'text-indigo-700',
    hudTextClass: 'text-indigo-300',
    canvasColor: '#6366F1',
  },
  angry: {
    key: 'angry',
    label: 'UPSET',
    shortLabel: 'UPSET',
    barClass: 'bg-rose-600',
    textClass: 'text-rose-700',
    hudTextClass: 'text-rose-300',
    canvasColor: '#E11D48',
  },
  fearful: {
    key: 'fearful',
    label: 'ANXIOUS',
    shortLabel: 'ANXIOUS',
    barClass: 'bg-violet-600',
    textClass: 'text-violet-700',
    hudTextClass: 'text-violet-300',
    canvasColor: '#7C3AED',
  },
  disgusted: {
    key: 'disgusted',
    label: 'UNIMPRESSED',
    shortLabel: 'UNEASY',
    barClass: 'bg-teal-600',
    textClass: 'text-teal-700',
    hudTextClass: 'text-teal-300',
    canvasColor: '#0D9488',
  },
};

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatAcademicDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date
    .toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();
}

export function makeAttendanceKey(
  dateKey: string,
  periodId: string,
  studentId: string
): string {
  return `${dateKey}::${periodId}::${studentId}`;
}

export function getSchoolMirrorGreeting(
  face: DetectedFace,
  record: AttendanceRecord | null
): {
  headline: string;
  subline: string;
  statusTag: string;
} {
  const emotionLabel = EMOTION_META[face.dominantEmotion].label;
  const pct = Math.round(face.dominantEmotionScore * 100);

  if (!face.isKnown) {
    return {
      headline: 'UNKNOWN VISITOR',
      subline: `NOT IN STUDENT DIRECTORY · MOOD: ${emotionLabel} (${pct}%) · CHECK IN AT MAIN OFFICE OR ENROLL`,
      statusTag: 'VISITOR ALERT',
    };
  }

  const rollChunk = face.rollNumber ? `ROLL #${face.rollNumber}` : 'ENROLLED STUDENT';
  const gradeChunk = face.gradeSection ? ` · ${face.gradeSection}` : '';
  const nameUpper = face.label.toUpperCase();

  if (record && (record.status === 'present' || record.status === 'late')) {
    const timeStr = record.checkedInAt
      ? formatTimeShort(record.checkedInAt)
      : 'RECORDED';
    const statusWord = record.status === 'late' ? 'MARKED LATE' : 'MARKED PRESENT';
    const noteSuffix = face.homeroomNote ? ` · ${face.homeroomNote.toUpperCase()}` : '';

    return {
      headline: `WELCOME, ${nameUpper}`,
      subline: `${rollChunk}${gradeChunk} · ${statusWord} AT ${timeStr} · ${emotionLabel} ${pct}%${noteSuffix}`,
      statusTag: record.status === 'late' ? 'LATE CHECK-IN' : 'PRESENT',
    };
  }

  return {
    headline: `VERIFYING ${nameUpper}`,
    subline: `${rollChunk}${gradeChunk} · HOLD STEADY FOR AUTOMATIC ROLL CALL · ${emotionLabel} ${pct}%`,
    statusTag: 'SCANNING',
  };
}

export function speakSchoolArrival(
  face: DetectedFace,
  status: AttendanceStatus | 'visitor'
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    let text = 'Attention, unknown visitor detected.';
    if (face.isKnown) {
      if (status === 'late') {
        text = `Welcome ${face.label}, marked late for class.`;
      } else {
        text = `Welcome ${face.label}, marked present.`;
      }
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.03;
    utterance.pitch = 1.0;
    utterance.volume = 0.88;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors when autoplay audio is restricted
  }
}

export function formatTimeShort(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
