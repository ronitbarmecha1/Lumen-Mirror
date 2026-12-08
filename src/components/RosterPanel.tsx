import { useRef, useState } from 'react';
import {
  Camera,
  Download,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { StudentProfile } from '../types/mirror';
import { AvatarImage } from './AvatarImage';
import {
  exportStudentDirectoryJson,
  parseImportedStudentJson,
} from '../lib/storage';

interface RosterPanelProps {
  students: StudentProfile[];
  canCaptureLive: boolean;
  isSeeding: boolean;
  onOpenEnroll: () => void;
  onAddLiveSample: (studentId: string) => Promise<void>;
  onRemoveStudent: (studentId: string) => void;
  onImportStudents: (students: StudentProfile[]) => void;
  onResetDemoClass: () => Promise<void>;
}

export function RosterPanel({
  students,
  canCaptureLive,
  isSeeding,
  onOpenEnroll,
  onAddLiveSample,
  onRemoveStudent,
  onImportStudents,
  onResetDemoClass,
}: RosterPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = [...students]
    .sort((a, b) =>
      a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
    )
    .filter((s) => {
      if (!normalizedQuery) return true;
      return (
        s.name.toLowerCase().includes(normalizedQuery) ||
        s.rollNumber.toLowerCase().includes(normalizedQuery) ||
        s.gradeSection.toLowerCase().includes(normalizedQuery)
      );
    });

  const handleAddSample = async (student: StudentProfile) => {
    setBusyStudentId(student.id);
    setFeedback(null);
    try {
      await onAddLiveSample(student.id);
      setFeedback({
        type: 'ok',
        message: `ADDED NEW FACE ANGLE FOR ${student.name.toUpperCase()}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message:
          err instanceof Error
            ? err.message
            : 'COULD NOT CAPTURE A CLEAR FACE FROM THE MIRROR.',
      });
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    try {
      const text = await file.text();
      const imported = parseImportedStudentJson(text);
      onImportStudents(imported);
      setFeedback({
        type: 'ok',
        message: `IMPORTED ${imported.length} STUDENT ${
          imported.length === 1 ? 'PROFILE' : 'PROFILES'
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message:
          err instanceof Error
            ? err.message
            : 'FAILED TO PARSE STUDENT DIRECTORY JSON.',
      });
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-white/75 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#0F2140]">
              STUDENT DIRECTORY
            </h2>
            <p className="text-[11px] font-mono tabular-nums uppercase text-[#415A80] mt-0.5">
              {students.length} ENROLLED ·{' '}
              {students.reduce((sum, s) => sum + s.descriptors.length, 0)} FACE
              VECTORS
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenEnroll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ADD STUDENT</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-[#4D678D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="SEARCH NAME, ROLL NO, OR SECTION…"
            aria-label="Search students"
            className="w-full pl-9 pr-3 py-2 text-xs tracking-[0.04em] text-[#0F2140] placeholder:text-[#5B7499] placeholder:uppercase glass-control rounded-lg"
          />
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`mx-5 mt-3 px-3 py-2 text-[11px] font-semibold tracking-[0.05em] uppercase rounded-lg border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50/85 border-emerald-400/60 text-emerald-900'
              : 'bg-rose-50/85 border-rose-400/60 text-rose-900'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
        {filtered.length === 0 ? (
          <div className="glass-card rounded-xl py-10 px-4 text-center space-y-3">
            <p className="text-xs font-bold tracking-[0.1em] uppercase text-[#0F2140]">
              {students.length === 0
                ? 'NO STUDENTS ENROLLED'
                : 'NO MATCHING STUDENTS'}
            </p>
            <p className="text-xs text-[#415A80] leading-relaxed">
              {students.length === 0
                ? 'Unenrolled faces are flagged as UNKNOWN VISITOR until students are enrolled.'
                : 'Try searching by a different name or roll number.'}
            </p>
            {students.length === 0 && (
              <button
                type="button"
                onClick={() => void onResetDemoClass()}
                disabled={isSeeding}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140] glass-control hover:bg-white rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isSeeding ? 'INDEXING CLASS…' : 'LOAD DEMO CLASS'}
                </span>
              </button>
            )}
          </div>
        ) : (
          filtered.map((student) => (
            <div
              key={student.id}
              className="glass-card rounded-xl p-3 flex items-center gap-3"
            >
              <AvatarImage
                src={student.avatarDataUrl}
                name={student.name}
                sizeClass="w-11 h-11"
              />

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-[0.07em] uppercase text-[#0F2140] truncate">
                  {student.name.toUpperCase()}
                </p>
                <p className="text-[11px] font-mono tabular-nums uppercase text-[#415A80] truncate mt-0.5">
                  {student.rollNumber}
                  <span aria-hidden="true"> · </span>
                  <span>{student.gradeSection}</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {student.descriptors.length}{' '}
                    {student.descriptors.length === 1 ? 'SCAN' : 'SCANS'}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleAddSample(student)}
                  disabled={!canCaptureLive || busyStudentId === student.id}
                  title="Capture an additional face angle from the mirror"
                  className="p-2 text-[#365077] hover:text-blue-700 hover:bg-white/80 disabled:opacity-35 disabled:cursor-not-allowed rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveStudent(student.id)}
                  title={`Remove ${student.name}`}
                  className="p-2 text-[#4D678D] hover:text-rose-700 hover:bg-white/80 rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Directory Import / Export / Reset Toolbar */}
      <div className="px-5 py-3.5 border-t border-white/75 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportStudentDirectoryJson(students)}
            disabled={students.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase text-[#1E3A63] glass-control hover:bg-white disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>EXPORT JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase text-[#1E3A63] glass-control hover:bg-white rounded-lg transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>IMPORT</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={() => void onResetDemoClass()}
          disabled={isSeeding}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase text-[#415A80] hover:text-[#0F2140] transition-colors whitespace-nowrap disabled:opacity-40"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isSeeding ? 'INDEXING…' : 'RESET CLASS'}</span>
        </button>
      </div>
    </div>
  );
}
