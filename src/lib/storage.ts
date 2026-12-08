import type {
  AttendanceRecord,
  ClassPeriod,
  MirrorSettings,
  StudentProfile,
  VisitorAlertEntry,
} from '../types/mirror';
import {
  EMOTION_META,
  formatTimeShort,
  makeAttendanceKey,
} from './greetings';

const STUDENTS_STORAGE_KEY = 'lumen_school_students_v2';
const SETTINGS_STORAGE_KEY = 'lumen_school_settings_v2';
const ATTENDANCE_STORAGE_KEY = 'lumen_school_attendance_v2';
const VISITORS_STORAGE_KEY = 'lumen_school_visitors_v2';

export const DEFAULT_SETTINGS: MirrorSettings = {
  matchThreshold: 0.52,
  inputSize: 416,
  scoreThreshold: 0.45,
  emotionSmoothing: 0.45,
  autoCheckInFrames: 2,
  attendanceMode: 'on-time',
  showFrame: true,
  showLandmarks: true,
  showEmotions: true,
  isMirrored: true,
  voiceAnnounce: false,
  announceCooldownSec: 20,
};

export function loadStoredStudents(): StudentProfile[] | null {
  try {
    const raw = localStorage.getItem(STUDENTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (item): item is StudentProfile =>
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

export function saveStoredStudents(students: StudentProfile[]): void {
  try {
    localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(students));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredStudents(): void {
  try {
    localStorage.removeItem(STUDENTS_STORAGE_KEY);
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

export function loadStoredAttendance(): Record<string, AttendanceRecord> {
  try {
    const raw = localStorage.getItem(ATTENDANCE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, AttendanceRecord>;
  } catch {
    return {};
  }
}

export function saveStoredAttendance(
  records: Record<string, AttendanceRecord>
): void {
  try {
    localStorage.setItem(ATTENDANCE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota errors
  }
}

export function loadStoredVisitors(): VisitorAlertEntry[] {
  try {
    const raw = localStorage.getItem(VISITORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    return [];
  }
}

export function saveStoredVisitors(entries: VisitorAlertEntry[]): void {
  try {
    localStorage.setItem(
      VISITORS_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 60))
    );
  } catch {
    // Ignore quota errors
  }
}

export function suggestNextRollNumber(students: StudentProfile[]): string {
  const maxNum = students.reduce((max, s) => {
    const match = s.rollNumber.match(/(\d+)$/);
    const n = match ? parseInt(match[1], 10) : 0;
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  return `10A-${String(maxNum + 1).padStart(2, '0')}`;
}

export function exportStudentDirectoryJson(students: StudentProfile[]): void {
  const payload = {
    app: 'Lumen Mirror School Attendance',
    exportedAt: new Date().toISOString(),
    students,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  triggerFileDownload(blob, `school-student-directory-${dateStamp()}.json`);
}

export function parseImportedStudentJson(text: string): StudentProfile[] {
  const parsed = JSON.parse(text);
  const list = Array.isArray(parsed)
    ? parsed
    : parsed?.students ?? parsed?.members;
  if (!Array.isArray(list)) {
    throw new Error('FILE DOES NOT CONTAIN A VALID STUDENT DIRECTORY ARRAY.');
  }
  const valid: StudentProfile[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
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
            : `student-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        rollNumber:
          typeof item.rollNumber === 'string' && item.rollNumber.trim()
            ? item.rollNumber.trim().toUpperCase()
            : `10A-${String(i + 1).padStart(2, '0')}`,
        name: item.name.trim(),
        gradeSection:
          typeof item.gradeSection === 'string' && item.gradeSection.trim()
            ? item.gradeSection.trim().toUpperCase()
            : typeof item.role === 'string' && item.role.trim()
              ? item.role.trim().toUpperCase()
              : 'GRADE 10 · SEC A',
        homeroomNote:
          typeof item.homeroomNote === 'string'
            ? item.homeroomNote.trim()
            : typeof item.greeting === 'string'
              ? item.greeting.trim()
              : '',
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
    throw new Error('NO VALID 128-D STUDENT FACE PROFILES FOUND IN JSON.');
  }
  return valid;
}

export function exportAttendanceCsv(
  students: StudentProfile[],
  records: Record<string, AttendanceRecord>,
  period: ClassPeriod,
  dateKey: string
): void {
  const header = [
    'DATE',
    'PERIOD',
    'SUBJECT',
    'ROOM',
    'ROLL NO',
    'STUDENT NAME',
    'GRADE / SECTION',
    'ATTENDANCE STATUS',
    'CHECK-IN TIME',
    'METHOD',
    'DETECTED MOOD',
    'MOOD CONFIDENCE (%)',
    'L2 MATCH DISTANCE',
  ];

  const sortedStudents = [...students].sort((a, b) =>
    a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
  );

  const rows = sortedStudents.map((student) => {
    const key = makeAttendanceKey(dateKey, period.id, student.id);
    const rec = records[key];
    const status = rec ? rec.status.toUpperCase() : 'ABSENT';
    const timeStr = rec?.checkedInAt ? formatTimeShort(rec.checkedInAt) : '';
    const method = rec
      ? rec.method === 'face'
        ? 'FACE SCAN'
        : 'MANUAL TEACHER'
      : '';
    const mood = rec?.dominantEmotion
      ? EMOTION_META[rec.dominantEmotion].label
      : '';
    const moodPct =
      rec?.emotionScore !== null && rec?.emotionScore !== undefined
        ? String(Math.round(rec.emotionScore * 100))
        : '';
    const dist =
      rec?.distance !== null && rec?.distance !== undefined
        ? rec.distance.toFixed(3)
        : '';

    return [
      dateKey,
      csvEscape(period.code),
      csvEscape(period.title),
      csvEscape(period.room),
      csvEscape(student.rollNumber),
      csvEscape(student.name.toUpperCase()),
      csvEscape(student.gradeSection),
      status,
      timeStr,
      method,
      mood,
      moodPct,
      dist,
    ];
  });

  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const slug = period.id.replace(/[^a-z0-9-]/gi, '');
  triggerFileDownload(blob, `attendance-${dateKey}-${slug}.csv`);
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
