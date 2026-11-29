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
  initialCapture: PendingEnrollmentCapture | null;
  canCaptureFromMirror: boolean;
  onCaptureFromMirror: () => Promise<PendingEnrollmentCapture>;
  onSaveMember: (payload: {
    name: string;
    role: string;
    greeting: string;
    captures: PendingEnrollmentCapture[];
  }) => void;
  onClose: () => void;
}

export function EnrollModal({
  isOpen,
  initialCapture,
  canCaptureFromMirror,
  onCaptureFromMirror,
  onSaveMember,
  onClose,
}: EnrollModalProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [greeting, setGreeting] = useState('');
  const [captures, setCaptures] = useState<PendingEnrollmentCapture[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setRole('');
    setGreeting('');
    setError(null);
    setCaptures(initialCapture ? [initialCapture] : []);
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, initialCapture]);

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
          : 'Could not detect a clear face in the mirror.'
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
          `${file.name}: ${
            err instanceof Error ? err.message : 'No face found'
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
      setError('Enter a name for this team member.');
      nameInputRef.current?.focus();
      return;
    }
    if (captures.length === 0) {
      setError('Capture at least one face sample from the mirror or a photo.');
      return;
    }
    onSaveMember({
      name: trimmedName,
      role: role.trim() || 'Team Member',
      greeting: greeting.trim(),
      captures,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04060A]/80 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-lg bg-[#0F141E] border border-slate-700/90 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="enroll-modal-title"
              className="text-base font-semibold text-slate-50"
            >
              Enroll Team Member
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Capture 1–3 angles from the mirror or upload portrait photos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close enrollment dialog"
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-md transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Face Sample Capture Strip */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-200">
                Face reference samples ({captures.length}/4)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleMirrorCapture()}
                  disabled={!canCaptureFromMirror || isBusy || captures.length >= 4}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBusy ? 'Capturing…' : 'Capture Mirror'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isBusy || captures.length >= 4}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#141B29] hover:bg-slate-800 border border-slate-700 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload Photo</span>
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
              <div className="py-6 px-4 rounded-md border border-dashed border-slate-700/80 bg-[#07090E]/60 text-center">
                <p className="text-xs text-slate-400">
                  Look directly into the mirror and click{' '}
                  <span className="text-slate-200 font-medium">
                    Capture Mirror
                  </span>
                  , or upload a clear front-facing portrait.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2.5">
                {captures.map((cap, idx) => (
                  <div
                    key={idx}
                    className="relative group rounded-md overflow-hidden border border-slate-700 bg-[#07090E] aspect-square"
                  >
                    <img
                      src={cap.thumbnailDataUrl}
                      alt={`Captured sample ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCaptures((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove sample ${idx + 1}`}
                      className="absolute top-1 right-1 p-1 rounded bg-[#07090E]/85 text-slate-300 hover:text-rose-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-[#07090E]/80 text-[10px] font-mono text-cyan-300 truncate">
                      #{idx + 1} · {EMOTION_META[cap.detectedEmotion].shortLabel}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Member Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="enroll-name"
                className="block text-xs font-medium text-slate-300"
              >
                Full name
              </label>
              <input
                ref={nameInputRef}
                id="enroll-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Jordan Patel"
                maxLength={48}
                className="w-full px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 bg-[#07090E] border border-slate-700 rounded-md focus:border-cyan-400"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="enroll-role"
                className="block text-xs font-medium text-slate-300"
              >
                Role or team
              </label>
              <input
                id="enroll-role"
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Robotics Engineer"
                maxLength={48}
                className="w-full px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 bg-[#07090E] border border-slate-700 rounded-md focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="enroll-greeting"
              className="block text-xs font-medium text-slate-300"
            >
              Custom mirror note (optional)
            </label>
            <input
              id="enroll-greeting"
              type="text"
              value={greeting}
              onChange={(e) => setGreeting(e.target.value)}
              placeholder="Shown on the mirror when recognized (e.g. Ready for demo day)"
              maxLength={96}
              className="w-full px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 bg-[#07090E] border border-slate-700 rounded-md focus:border-cyan-400"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="px-3 py-2 text-xs text-rose-200 bg-rose-950/50 border border-rose-500/40 rounded-md"
            >
              {error}
            </p>
          )}

          <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 rounded-md transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Save to Team Roster</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
