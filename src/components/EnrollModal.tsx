import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Trash2, Upload, X } from 'lucide-react';
import type { PendingEnrollmentCapture } from '../types/mirror';
import {
  extractEnrollmentCaptureFromSource,
  loadImageElement,
} from '../lib/faceEngine';
import { EMOTION_META } from '../lib/greetings';

interface EnrollModalProps {
  isOpen: boolean;
  suggestedRollNumber: string;
  initialCapture: PendingEnrollmentCapture | null;
  canCaptureFromMirror: boolean;
  onCaptureFromMirror: () => Promise<PendingEnrollmentCapture>;
  onSaveStudent: (payload: {
    name: string;
    rollNumber: string;
    gradeSection: string;
    homeroomNote: string;
    captures: PendingEnrollmentCapture[];
  }) => void;
  onClose: () => void;
}

export function EnrollModal({
  isOpen,
  suggestedRollNumber,
  initialCapture,
  canCaptureFromMirror,
  onCaptureFromMirror,
  onSaveStudent,
  onClose,
}: EnrollModalProps) {
  const [name, setName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [gradeSection, setGradeSection] = useState('GRADE 10 · SEC A');
  const [homeroomNote, setHomeroomNote] = useState('');
  const [captures, setCaptures] = useState<PendingEnrollmentCapture[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setRollNumber(suggestedRollNumber);
    setGradeSection('GRADE 10 · SEC A');
    setHomeroomNote('');
    setError(null);
    setCaptures(initialCapture ? [initialCapture] : []);
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialCapture, suggestedRollNumber]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleMirrorCapture = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const cap = await onCaptureFromMirror();
      setCaptures((prev) => [...prev.slice(-3), cap]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'COULD NOT DETECT A CLEAR FACE IN THE CAMERA.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsBusy(true);
    setError(null);
    const added: PendingEnrollmentCapture[] = [];
    const errors: string[] = [];

    for (const file of files.slice(0, 4)) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(objectUrl);
        const cap = await extractEnrollmentCaptureFromSource(img, false);
        added.push(cap);
      } catch (err) {
        errors.push(
          `${file.name.toUpperCase()}: ${
            err instanceof Error ? err.message : 'NO FACE FOUND'
          }`
        );
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    }

    if (added.length > 0) {
      setCaptures((prev) => [...prev, ...added].slice(0, 4));
    }
    if (errors.length > 0) {
      setError(errors[0]);
    }
    setIsBusy(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('ENTER THE STUDENT FULL NAME.');
      nameInputRef.current?.focus();
      return;
    }
    if (captures.length === 0) {
      setError('CAPTURE AT LEAST ONE FACE SAMPLE FROM THE CAMERA OR A PHOTO.');
      return;
    }
    onSaveStudent({
      name: trimmedName,
      rollNumber: rollNumber.trim().toUpperCase() || suggestedRollNumber,
      gradeSection: gradeSection.trim().toUpperCase() || 'GRADE 10 · SEC A',
      homeroomNote: homeroomNote.trim(),
      captures,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2140]/35 backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl glass-pane overflow-hidden">
        <div className="px-6 py-4 border-b border-white/80 flex items-center justify-between gap-4">
          <div>
            <h2
              id="enroll-modal-title"
              className="text-sm font-bold tracking-[0.12em] uppercase text-[#0F2140]"
            >
              ENROLL NEW STUDENT
            </h2>
            <p className="text-[11px] uppercase tracking-[0.05em] text-[#415A80] mt-0.5">
              ADD 1–3 FACE ANGLES FOR FAST CLASSROOM CHECK-IN
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close enrollment dialog"
            className="p-2 text-[#415A80] hover:text-[#0F2140] hover:bg-white/75 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Face Sample Capture Strip */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]">
                FACE SAMPLES ({captures.length}/4)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleMirrorCapture()}
                  disabled={!canCaptureFromMirror || isBusy || captures.length >= 4}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBusy ? 'CAPTURING…' : 'CAPTURE MIRROR'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isBusy || captures.length >= 4}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase text-[#1E3A63] glass-control hover:bg-white disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>UPLOAD PHOTO</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </div>
            </div>

            {captures.length === 0 ? (
              <div className="py-6 px-4 rounded-xl border border-dashed border-blue-900/20 bg-white/45 text-center">
                <p className="text-xs text-[#415A80]">
                  Have the student face the camera and click{' '}
                  <span className="text-[#0F2140] font-bold uppercase">
                    CAPTURE MIRROR
                  </span>
                  , or upload a school ID portrait.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2.5">
                {captures.map((cap, idx) => (
                  <div
                    key={idx}
                    className="relative group rounded-xl overflow-hidden border border-white/90 bg-white/70 aspect-square shadow-xs"
                  >
                    <img
                      src={cap.thumbnailDataUrl}
                      alt={`Student face sample ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCaptures((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove sample ${idx + 1}`}
                      className="absolute top-1 right-1 p-1 rounded-md bg-[#0F2140]/80 text-white hover:bg-rose-600 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-[#0F2140]/80 text-[10px] font-mono text-white truncate">
                      #{idx + 1} · {EMOTION_META[cap.detectedEmotion].shortLabel}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Student Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="enroll-name"
                className="block text-[11px] font-bold tracking-[0.08em] uppercase text-[#1E3A63]"
              >
                STUDENT FULL NAME
              </label>
              <input
                ref={nameInputRef}
                id="enroll-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="E.G. LIAM BROOKS"
                maxLength={48}
                className="w-full px-3 py-2 text-sm text-[#0F2140] placeholder:text-[#6B82A6] glass-control rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="enroll-roll"
                className="block text-[11px] font-bold tracking-[0.08em] uppercase text-[#1E3A63]"
              >
                ROLL NUMBER
              </label>
              <input
                id="enroll-roll"
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                placeholder="E.G. 10A-05"
                maxLength={20}
                className="w-full px-3 py-2 text-sm font-mono uppercase text-[#0F2140] placeholder:text-[#6B82A6] glass-control rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="enroll-section"
                className="block text-[11px] font-bold tracking-[0.08em] uppercase text-[#1E3A63]"
              >
                GRADE & SECTION
              </label>
              <input
                id="enroll-section"
                type="text"
                value={gradeSection}
                onChange={(e) => setGradeSection(e.target.value.toUpperCase())}
                placeholder="GRADE 10 · SEC A"
                maxLength={32}
                className="w-full px-3 py-2 text-sm uppercase text-[#0F2140] placeholder:text-[#6B82A6] glass-control rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="enroll-note"
                className="block text-[11px] font-bold tracking-[0.08em] uppercase text-[#1E3A63]"
              >
                HOMEROOM NOTICE (OPTIONAL)
              </label>
              <input
                id="enroll-note"
                type="text"
                value={homeroomNote}
                onChange={(e) => setHomeroomNote(e.target.value)}
                placeholder="E.G. DEBATE CLUB AT 3 PM"
                maxLength={80}
                className="w-full px-3 py-2 text-sm text-[#0F2140] placeholder:text-[#6B82A6] glass-control rounded-lg"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="px-3 py-2 text-xs font-semibold uppercase tracking-[0.04em] text-rose-900 bg-rose-100/85 border border-rose-300 rounded-lg"
            >
              {error}
            </p>
          )}

          <div className="pt-3 border-t border-white/80 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold tracking-[0.09em] uppercase text-[#365077] hover:text-[#0F2140] transition-colors"
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold tracking-[0.09em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 rounded-xl shadow-sm transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>SAVE TO STUDENT DIRECTORY</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
