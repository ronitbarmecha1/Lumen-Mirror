import type { DetectedFace, EmotionKey } from '../types/mirror';

export interface EmotionMeta {
  key: EmotionKey;
  label: string;
  shortLabel: string;
  barClass: string;
  textClass: string;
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
    label: 'Happy',
    shortLabel: 'Happy',
    barClass: 'bg-cyan-400',
    textClass: 'text-cyan-300',
    canvasColor: '#22D3EE',
  },
  surprised: {
    key: 'surprised',
    label: 'Surprised',
    shortLabel: 'Surprised',
    barClass: 'bg-amber-400',
    textClass: 'text-amber-300',
    canvasColor: '#FBBF24',
  },
  neutral: {
    key: 'neutral',
    label: 'Neutral',
    shortLabel: 'Neutral',
    barClass: 'bg-slate-400',
    textClass: 'text-slate-300',
    canvasColor: '#94A3B8',
  },
  sad: {
    key: 'sad',
    label: 'Sad',
    shortLabel: 'Sad',
    barClass: 'bg-sky-400',
    textClass: 'text-sky-300',
    canvasColor: '#38BDF8',
  },
  angry: {
    key: 'angry',
    label: 'Angry',
    shortLabel: 'Angry',
    barClass: 'bg-rose-400',
    textClass: 'text-rose-300',
    canvasColor: '#FB7185',
  },
  fearful: {
    key: 'fearful',
    label: 'Fearful',
    shortLabel: 'Fearful',
    barClass: 'bg-indigo-400',
    textClass: 'text-indigo-300',
    canvasColor: '#818CF8',
  },
  disgusted: {
    key: 'disgusted',
    label: 'Disgusted',
    shortLabel: 'Disgusted',
    barClass: 'bg-teal-400',
    textClass: 'text-teal-300',
    canvasColor: '#2DD4BF',
  },
};

export function getMirrorGreeting(face: DetectedFace): {
  headline: string;
  subline: string;
} {
  const emotionLabel = EMOTION_META[face.dominantEmotion].label;
  const pct = Math.round(face.dominantEmotionScore * 100);

  if (!face.isKnown) {
    const moodNote =
      face.dominantEmotion === 'happy'
        ? 'Great smile — enroll to join the team roster.'
        : face.dominantEmotion === 'surprised'
          ? 'Looking surprised — step closer or enroll to be recognized.'
          : face.dominantEmotion === 'sad'
            ? 'Not on the team roster yet — enroll anytime.'
            : 'Face not matched to any enrolled team member.';
    return {
      headline: 'Unknown visitor',
      subline: `${emotionLabel} (${pct}%) · ${moodNote}`,
    };
  }

  if (face.greeting && face.greeting.trim().length > 0) {
    return {
      headline: `Welcome back, ${face.label}`,
      subline: `${emotionLabel} (${pct}%) · ${face.greeting.trim()}`,
    };
  }

  const reactionByEmotion: Record<EmotionKey, string> = {
    happy: 'Looking upbeat today.',
    surprised: 'Something catch your eye?',
    neutral: 'Steady and focused.',
    sad: 'Hope the day eases up for you.',
    angry: 'Take a breath — rough moment?',
    fearful: 'Everything is steady here.',
    disgusted: 'Not impressed so far.',
  };

  return {
    headline: `Welcome back, ${face.label}`,
    subline: `${emotionLabel} (${pct}%) · ${reactionByEmotion[face.dominantEmotion]}`,
  };
}

export function speakArrival(face: DetectedFace): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const text = face.isKnown
      ? `Welcome back, ${face.label}.`
      : 'Hello, unknown visitor.';
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;
    utterance.volume = 0.85;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors when audio autoplay is restricted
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
