import {
  CheckCircle2,
  Clock,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ClassPeriod,
  DetectedFace,
  EmotionKey,
  MirrorSettings,
} from '../types/mirror';
import {
  EMOTION_META,
  EMOTION_ORDER,
  formatAcademicDate,
  formatTimeShort,
} from '../lib/greetings';

interface InspectorPanelProps {
  faces: DetectedFace[];
  settings: MirrorSettings;
  activePeriod: ClassPeriod;
  dateKey: string;
  totalStudents: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  visitorCount: number;
  periodRecordsByStudent: Map<string, AttendanceRecord>;
  classMoodSummary: { dominant: EmotionKey; count: number } | null;
  inferenceMs: number | null;
  onUpdateSettings: (patch: Partial<MirrorSettings>) => void;
  onEnrollUnknownFace: (face: DetectedFace) => void;
  onOpenEnrollModal: () => void;
  onOpenSheet: () => void;
}

export function InspectorPanel({
  faces,
  settings,
  activePeriod,
  dateKey,
  totalStudents,
  presentCount,
  lateCount,
  absentCount,
  visitorCount,
  periodRecordsByStudent,
  classMoodSummary,
  inferenceMs,
  onUpdateSettings,
  onEnrollUnknownFace,
  onOpenEnrollModal,
  onOpenSheet,
}: InspectorPanelProps) {
  const checkedInCount = presentCount + lateCount;
  const attendancePct =
    totalStudents > 0 ? Math.round((checkedInCount / totalStudents) * 100) : 0;

  return (
    <div className="flex flex-col h-full">
      {/* Period Summary & KPI Grid */}
      <div className="px-5 py-4 border-b border-white/75 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#0F2140] truncate">
              {activePeriod.code} · {activePeriod.title}
            </h2>
            <p className="text-[11px] font-mono tabular-nums tracking-[0.06em] uppercase text-[#415A80] mt-0.5 truncate">
              {formatAcademicDate(dateKey)} · {activePeriod.room}
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ voiceAnnounce: !settings.voiceAnnounce })
            }
            aria-pressed={settings.voiceAnnounce}
            title={
              settings.voiceAnnounce
                ? 'Mute voice roll call'
                : 'Announce student names aloud'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
              settings.voiceAnnounce
                ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                : 'glass-control text-[#1E3A63] hover:bg-white/85'
            }`}
          >
            {settings.voiceAnnounce ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{settings.voiceAnnounce ? 'VOICE ON' : 'MUTED'}</span>
          </button>
        </div>

        {/* 4-Metric Frosted Attendance Summary */}
        <div className="grid grid-cols-4 gap-2">
          <div className="glass-card rounded-xl px-2.5 py-2.5 text-center">
            <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-emerald-800">
              PRESENT
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700">
              {presentCount}
            </p>
          </div>
          <div className="glass-card rounded-xl px-2.5 py-2.5 text-center">
            <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-amber-800">
              LATE
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-amber-700">
              {lateCount}
            </p>
          </div>
          <div className="glass-card rounded-xl px-2.5 py-2.5 text-center">
            <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-rose-800">
              ABSENT
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-rose-700">
              {absentCount}
            </p>
          </div>
          <div className="glass-card rounded-xl px-2.5 py-2.5 text-center">
            <p className="text-[10px] font-bold tracking-[0.08em] uppercase text-blue-900">
              RATE
            </p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-blue-800">
              {attendancePct}%
            </p>
          </div>
        </div>

        {/* Progress Bar & Mood Pulse */}
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-blue-950/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-blue-600 transition-all duration-200"
              style={{ width: `${attendancePct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.06em] text-[#415A80]">
            <span className="truncate">
              {classMoodSummary
                ? `CLASS MOOD: ${EMOTION_META[classMoodSummary.dominant].label}`
                : `${visitorCount} VISITOR ${visitorCount === 1 ? 'ALERT' : 'ALERTS'}`}
            </span>
            <button
              type="button"
              onClick={onOpenSheet}
              className="font-bold text-blue-700 hover:text-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              OPEN REGISTER →
            </button>
          </div>
        </div>
      </div>

      {/* Live Detected Faces Section */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#365077]">
            LIVE CAMERA SCANNER ({faces.length})
          </h3>
          <span className="text-[11px] font-mono tabular-nums uppercase text-[#4D678D]">
            {settings.attendanceMode === 'late' ? 'LATE BELL ACTIVE' : 'ON-TIME WINDOW'}
          </span>
        </div>

        {faces.length === 0 ? (
          <div className="glass-card rounded-xl py-9 px-5 text-center space-y-3">
            <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#0F2140]">
              READY FOR STUDENT CHECK-IN
            </p>
            <p className="text-xs text-[#415A80] leading-relaxed max-w-[30ch] mx-auto">
              Students step in front of the webcam to be marked present
              automatically, or test using Class Samples.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenEnrollModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-bold tracking-[0.09em] uppercase text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ENROLL NEW STUDENT</span>
              </button>
            </div>
          </div>
        ) : (
          faces.map((face, idx) => {
            const topEmotions = [...EMOTION_ORDER]
              .sort((a, b) => face.emotions[b] - face.emotions[a])
              .slice(0, 3);
            const distRatio =
              face.distance !== null
                ? Math.min(100, Math.round((face.distance / 1.0) * 100))
                : 0;
            const thresholdPct = Math.min(
              100,
              Math.round((settings.matchThreshold / 1.0) * 100)
            );
            const record =
              face.isKnown && face.studentId
                ? periodRecordsByStudent.get(face.studentId) ?? null
                : null;

            return (
              <div
                key={face.trackId}
                className="glass-card rounded-xl p-4 space-y-3.5"
              >
                {/* Identity & Check-in Stamp */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4
                      className={`text-sm font-bold tracking-[0.08em] uppercase truncate ${
                        face.isKnown ? 'text-[#0F2140]' : 'text-amber-800'
                      }`}
                    >
                      {face.label.toUpperCase()}
                    </h4>
                    <p className="text-[11px] tracking-[0.05em] uppercase text-[#415A80] mt-0.5 truncate">
                      {face.isKnown
                        ? `${face.rollNumber ? `ROLL #${face.rollNumber}` : 'STUDENT'} · ${
                            face.gradeSection || 'ENROLLED'
                          }`
                        : `UNREGISTERED SUBJECT #${idx + 1} · NOT IN DIRECTORY`}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    {face.isKnown ? (
                      record?.status === 'present' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.08em] uppercase text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>PRESENT</span>
                        </span>
                      ) : record?.status === 'late' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.08em] uppercase text-amber-700">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>LATE</span>
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-blue-700">
                          VERIFYING
                        </span>
                      )
                    ) : (
                      <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-amber-700">
                        VISITOR
                      </span>
                    )}
                    {record?.checkedInAt && (
                      <p className="text-[10px] font-mono tabular-nums text-[#4D678D] mt-0.5">
                        {formatTimeShort(record.checkedInAt)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Embedding Distance Gauge */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.05em]">
                    <span className="text-[#415A80]">FACE MATCH L2</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0F2140]">
                      {face.distance !== null
                        ? `${face.distance.toFixed(3)} / ${settings.matchThreshold.toFixed(2)}`
                        : 'NO ROSTER'}
                    </span>
                  </div>
                  <div className="relative h-1.5 bg-blue-950/12 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        face.isKnown ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                      style={{ width: `${distRatio}%` }}
                    />
                    <div
                      title={`Match threshold (${settings.matchThreshold.toFixed(2)})`}
                      className="absolute top-0 bottom-0 w-0.5 bg-[#0F2140]"
                      style={{ left: `${thresholdPct}%` }}
                    />
                  </div>
                </div>

                {/* Top 3 Student Emotions */}
                <div className="space-y-2 pt-2 border-t border-blue-950/10">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.05em]">
                    <span className="text-[#415A80]">STUDENT MOOD</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        EMOTION_META[face.dominantEmotion].textClass
                      }`}
                    >
                      {EMOTION_META[face.dominantEmotion].label}{' '}
                      {Math.round(face.dominantEmotionScore * 100)}%
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {topEmotions.map((key) => {
                      const pct = Math.round(face.emotions[key] * 100);
                      const meta = EMOTION_META[key];
                      return (
                        <div
                          key={key}
                          className="grid grid-cols-[78px_1fr_36px] items-center gap-2 text-[11px]"
                        >
                          <span className="font-semibold tracking-[0.04em] uppercase text-[#1E3A63] truncate">
                            {meta.label}
                          </span>
                          <div className="h-1.5 bg-blue-950/10 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-150 ${meta.barClass}`}
                              style={{ width: `${Math.max(3, pct)}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-right text-[#415A80]">
                            {pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Direct 1-click Enrollment for Unknown Visitors */}
                {!face.isKnown && (
                  <div className="pt-2 border-t border-blue-950/10">
                    <button
                      type="button"
                      onClick={() => onEnrollUnknownFace(face)}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-[11px] font-bold tracking-[0.09em] uppercase text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors min-h-[38px]"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>ENROLL AS STUDENT</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Quiet Inference Footer */}
      <div className="px-5 py-3 border-t border-white/75 flex items-center justify-between text-[11px] tracking-[0.06em] uppercase text-[#415A80] font-mono tabular-nums">
        <span>LOCAL ON-DEVICE SCAN</span>
        <span>{inferenceMs !== null ? `${inferenceMs} MS` : 'STANDBY'}</span>
      </div>
    </div>
  );
}
