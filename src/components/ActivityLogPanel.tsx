import { useState } from 'react';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  ClassPeriod,
  StudentProfile,
  VisitorAlertEntry,
} from '../types/mirror';
import {
  EMOTION_META,
  formatAcademicDate,
  formatTimeShort,
  makeAttendanceKey,
} from '../lib/greetings';
import { exportAttendanceCsv } from '../lib/storage';
import { AvatarImage } from './AvatarImage';

interface ActivityLogPanelProps {
  students: StudentProfile[];
  attendanceRecords: Record<string, AttendanceRecord>;
  visitorAlerts: VisitorAlertEntry[];
  activePeriod: ClassPeriod;
  dateKey: string;
  onManualMark: (studentId: string, status: AttendanceStatus) => void;
  onResetPeriod: () => void;
  onClearVisitors: () => void;
}

type SheetFilter = 'all' | 'present' | 'late' | 'absent' | 'visitors';

export function ActivityLogPanel({
  students,
  attendanceRecords,
  visitorAlerts,
  activePeriod,
  dateKey,
  onManualMark,
  onResetPeriod,
  onClearVisitors,
}: ActivityLogPanelProps) {
  const [filter, setFilter] = useState<SheetFilter>('all');

  const sortedStudents = [...students].sort((a, b) =>
    a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
  );

  const periodVisitors = visitorAlerts.filter(
    (v) => v.dateKey === dateKey && v.periodId === activePeriod.id
  );

  const rows = sortedStudents.map((student) => {
    const key = makeAttendanceKey(dateKey, activePeriod.id, student.id);
    const rec = attendanceRecords[key] ?? null;
    const status: AttendanceStatus = rec ? rec.status : 'absent';
    return { student, rec, status };
  });

  const filteredRows = rows.filter((r) => {
    if (filter === 'present') return r.status === 'present';
    if (filter === 'late') return r.status === 'late';
    if (filter === 'absent') return r.status === 'absent';
    return true;
  });

  const presentCount = rows.filter((r) => r.status === 'present').length;
  const lateCount = rows.filter((r) => r.status === 'late').length;
  const absentCount = rows.filter((r) => r.status === 'absent').length;

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-white/75 space-y-3">
        <div>
          <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#0F2140]">
            DAILY ATTENDANCE REGISTER
          </h2>
          <p className="text-[11px] font-mono tabular-nums uppercase tracking-[0.05em] text-[#415A80] mt-0.5">
            {activePeriod.code} · {formatAcademicDate(dateKey)}
          </p>
        </div>

        {/* Segmented Filter Control */}
        <div className="grid grid-cols-5 gap-1 p-1 glass-control rounded-xl">
          {(
            [
              { id: 'all', label: `ALL ${rows.length}` },
              { id: 'present', label: `P ${presentCount}` },
              { id: 'late', label: `L ${lateCount}` },
              { id: 'absent', label: `A ${absentCount}` },
              { id: 'visitors', label: `VIS ${periodVisitors.length}` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`py-1.5 px-1 text-[10px] font-bold tracking-[0.06em] uppercase rounded-lg transition-colors whitespace-nowrap font-mono tabular-nums ${
                filter === tab.id
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-[#365077] hover:text-[#0F2140]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Register Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
        {filter === 'visitors' ? (
          periodVisitors.length === 0 ? (
            <div className="glass-card rounded-xl py-10 px-4 text-center space-y-1.5">
              <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#0F2140]">
                NO VISITOR ALERTS
              </p>
              <p className="text-xs text-[#415A80]">
                Unenrolled individuals detected by the camera during{' '}
                {activePeriod.code} are logged here.
              </p>
            </div>
          ) : (
            periodVisitors.map((entry) => {
              const emotionMeta = EMOTION_META[entry.dominantEmotion];
              return (
                <div
                  key={entry.id}
                  className="glass-card rounded-xl p-3 flex items-center gap-3"
                >
                  <AvatarImage
                    src={entry.thumbnailDataUrl}
                    name="Unknown visitor"
                    sizeClass="w-11 h-11"
                    isUnknown
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold tracking-[0.08em] uppercase text-amber-800 truncate">
                        UNKNOWN VISITOR
                      </p>
                      <span className="text-[11px] font-mono tabular-nums text-[#4D678D] shrink-0">
                        {formatTimeShort(entry.timestamp)}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums uppercase text-[#415A80] mt-0.5 truncate">
                      <span className={emotionMeta.textClass}>
                        {emotionMeta.label}{' '}
                        {Math.round(entry.emotionScore * 100)}%
                      </span>
                      {entry.distance !== null && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>D={entry.distance.toFixed(2)}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              );
            })
          )
        ) : filteredRows.length === 0 ? (
          <div className="glass-card rounded-xl py-10 px-4 text-center space-y-1.5">
            <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#0F2140]">
              NO STUDENTS IN THIS FILTER
            </p>
            <p className="text-xs text-[#415A80]">
              Switch tabs or scan students via the live webcam mirror.
            </p>
          </div>
        ) : (
          filteredRows.map(({ student, rec, status }) => {
            const statusColor =
              status === 'present'
                ? 'text-emerald-700'
                : status === 'late'
                  ? 'text-amber-700'
                  : 'text-rose-700';

            return (
              <div
                key={student.id}
                className="glass-card rounded-xl p-3 space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  <AvatarImage
                    src={student.avatarDataUrl}
                    name={student.name}
                    sizeClass="w-10 h-10"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold tracking-[0.07em] uppercase text-[#0F2140] truncate">
                        {student.name.toUpperCase()}
                      </p>
                      <span
                        className={`text-[11px] font-bold tracking-[0.08em] uppercase shrink-0 ${statusColor}`}
                      >
                        {status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono tabular-nums uppercase text-[#415A80] mt-0.5 truncate">
                      {student.rollNumber}
                      {rec?.checkedInAt ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{formatTimeShort(rec.checkedInAt)}</span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>NOT SCANNED</span>
                        </>
                      )}
                      {rec?.dominantEmotion && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className={EMOTION_META[rec.dominantEmotion].textClass}>
                            {EMOTION_META[rec.dominantEmotion].shortLabel}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Teacher Manual Override Controls (P / L / A) */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-blue-950/8">
                  <span className="text-[10px] font-semibold tracking-[0.08em] uppercase text-[#4D678D]">
                    {rec
                      ? rec.method === 'face'
                        ? 'VERIFIED BY FACE SCAN'
                        : 'TEACHER OVERRIDE'
                      : 'MANUAL OVERRIDE'}
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        {
                          value: 'present',
                          short: 'P',
                          title: 'Mark Present',
                          activeClass: 'bg-emerald-600 text-white border-emerald-600',
                        },
                        {
                          value: 'late',
                          short: 'L',
                          title: 'Mark Late',
                          activeClass: 'bg-amber-500 text-white border-amber-500',
                        },
                        {
                          value: 'absent',
                          short: 'A',
                          title: 'Mark Absent',
                          activeClass: 'bg-rose-600 text-white border-rose-600',
                        },
                      ] as const
                    ).map((btn) => {
                      const isSelected = status === btn.value;
                      return (
                        <button
                          key={btn.value}
                          type="button"
                          title={btn.title}
                          onClick={() => onManualMark(student.id, btn.value)}
                          className={`w-7 h-7 text-[11px] font-bold font-mono rounded-md border transition-colors ${
                            isSelected
                              ? btn.activeClass
                              : 'bg-white/65 border-blue-950/15 text-[#365077] hover:bg-white'
                          }`}
                        >
                          {btn.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="px-5 py-3.5 border-t border-white/75 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            exportAttendanceCsv(students, attendanceRecords, activePeriod, dateKey)
          }
          disabled={students.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold tracking-[0.08em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>EXPORT CSV REGISTER</span>
        </button>

        {filter === 'visitors' ? (
          <button
            type="button"
            onClick={onClearVisitors}
            disabled={periodVisitors.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-bold tracking-[0.08em] uppercase text-[#415A80] hover:text-rose-700 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CLEAR ALERTS</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onResetPeriod}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-[11px] font-bold tracking-[0.08em] uppercase text-[#415A80] hover:text-rose-700 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>RESET PERIOD</span>
          </button>
        )}
      </div>
    </div>
  );
}
