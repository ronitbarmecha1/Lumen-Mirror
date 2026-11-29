import type {
  MirrorSettings,
  SightingLogEntry,
  TeamMember,
} from '../types/mirror';
import { EMOTION_META, formatTimeShort } from './greetings';

const ROSTER_STORAGE_KEY = 'lumen_mirror_roster_v1';
const SETTINGS_STORAGE_KEY = 'lumen_mirror_settings_v1';
const LOG_STORAGE_KEY = 'lumen_mirror_sightings_v1';

export const DEFAULT_SETTINGS: MirrorSettings = {
  matchThreshold: 0.52,
  inputSize: 416,
  scoreThreshold: 0.45,
  emotionSmoothing: 0.45,
  showFrame: true,
  showLandmarks: true,
  showEmotions: true,
  isMirrored: true,
  voiceAnnounce: false,
  announceCooldownSec: 18,
};

export function loadStoredRoster(): TeamMember[] | null {
  try {
    const raw = localStorage.getItem(ROSTER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (item): item is TeamMember =>
        typeof item === 'object' &&
        item !== null &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.descriptors) &&
        item.descriptors.length > 0
    );
  } catch {
    return null;
  }
}

export function saveStoredRoster(roster: TeamMember[]): void {
  try {
    localStorage.setItem(ROSTER_STORAGE_KEY, JSON.stringify(roster));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function clearStoredRoster(): void {
  try {
    localStorage.removeItem(ROSTER_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadStoredSettings(): MirrorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveStoredSettings(settings: MirrorSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function loadStoredSightings(): SightingLogEntry[] {
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    return [];
  }
}

export function saveStoredSightings(entries: SightingLogEntry[]): void {
  try {
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(entries.slice(0, 60)));
  } catch {
    // Ignore quota errors
  }
}

export function exportRosterJson(roster: TeamMember[]): void {
  const payload = {
    app: 'Lumen Mirror',
    exportedAt: new Date().toISOString(),
    members: roster,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  triggerFileDownload(blob, `lumen-mirror-roster-${dateStamp()}.json`);
}

export function parseImportedRosterJson(text: string): TeamMember[] {
  const parsed = JSON.parse(text);
  const list = Array.isArray(parsed) ? parsed : parsed?.members;
  if (!Array.isArray(list)) {
    throw new Error('File does not contain a valid team roster array.');
  }
  const valid: TeamMember[] = [];
  for (const item of list) {
    if (
      item &&
      typeof item.name === 'string' &&
      Array.isArray(item.descriptors) &&
      item.descriptors.length > 0 &&
      Array.isArray(item.descriptors[0]) &&
      item.descriptors[0].length === 128
    ) {
      valid.push({
        id:
          typeof item.id === 'string'
            ? item.id
            : `member-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: item.name.trim(),
        role: typeof item.role === 'string' ? item.role.trim() : 'Team Member',
        greeting: typeof item.greeting === 'string' ? item.greeting.trim() : '',
        avatarDataUrl:
          typeof item.avatarDataUrl === 'string' ? item.avatarDataUrl : '',
        descriptors: item.descriptors,
        enrolledAt:
          typeof item.enrolledAt === 'number' ? item.enrolledAt : Date.now(),
        isSeeded: Boolean(item.isSeeded),
      });
    }
  }
  if (valid.length === 0) {
    throw new Error('No valid 128-dimensional face profiles found in JSON.');
  }
  return valid;
}

export function exportSightingsCsv(entries: SightingLogEntry[]): void {
  const header = [
    'Timestamp',
    'Time',
    'Identity',
    'Category',
    'Role',
    'Dominant Emotion',
    'Emotion Confidence (%)',
    'L2 Match Distance',
  ];
  const rows = entries.map((e) => [
    new Date(e.timestamp).toISOString(),
    formatTimeShort(e.timestamp),
    csvEscape(e.label),
    e.isKnown ? 'Team Member' : 'Unknown Visitor',
    csvEscape(e.role ?? ''),
    EMOTION_META[e.dominantEmotion].label,
    String(Math.round(e.emotionScore * 100)),
    e.distance !== null ? e.distance.toFixed(3) : '',
  ]);
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `lumen-mirror-activity-${dateStamp()}.csv`);
}

function csvEscape(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function dateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
