import { useRef, useState } from 'react';
import {
  Camera,
  Download,
  RotateCcw,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { TeamMember } from '../types/mirror';
import { AvatarImage } from './AvatarImage';
import { exportRosterJson, parseImportedRosterJson } from '../lib/storage';

interface RosterPanelProps {
  roster: TeamMember[];
  canCaptureLive: boolean;
  isSeeding: boolean;
  onOpenEnroll: () => void;
  onAddLiveSample: (memberId: string) => Promise<void>;
  onRemoveMember: (memberId: string) => void;
  onImportRoster: (members: TeamMember[]) => void;
  onResetDefaultTeam: () => Promise<void>;
}

export function RosterPanel({
  roster,
  canCaptureLive,
  isSeeding,
  onOpenEnroll,
  onAddLiveSample,
  onRemoveMember,
  onImportRoster,
  onResetDefaultTeam,
}: RosterPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    message: string;
  } | null>(null);

  const handleAddSample = async (member: TeamMember) => {
    setBusyMemberId(member.id);
    setFeedback(null);
    try {
      await onAddLiveSample(member.id);
      setFeedback({
        type: 'ok',
        message: `Added a new face angle sample for ${member.name}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message:
          err instanceof Error
            ? err.message
            : 'Could not capture a face from the mirror.',
      });
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);
    try {
      const text = await file.text();
      const imported = parseImportedRosterJson(text);
      onImportRoster(imported);
      setFeedback({
        type: 'ok',
        message: `Imported ${imported.length} team profile${
          imported.length === 1 ? '' : 's'
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message:
          err instanceof Error ? err.message : 'Failed to parse roster JSON.',
      });
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Team Roster</h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
            {roster.length} enrolled ·{' '}
            {roster.reduce((sum, m) => sum + m.descriptors.length, 0)} face
            vectors
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenEnroll}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Member</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`mx-5 mt-3 px-3 py-2 text-xs rounded-md border ${
            feedback.type === 'ok'
              ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200'
              : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
        {roster.length === 0 ? (
          <div className="py-10 px-4 border border-dashed border-slate-800 rounded-md text-center space-y-3">
            <p className="text-sm font-medium text-slate-200">
              No team members enrolled
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              Everyone who steps in front of the mirror will be labeled
              &ldquo;Unknown visitor&rdquo; until you enroll team profiles.
            </p>
            <button
              type="button"
              onClick={() => void onResetDefaultTeam()}
              disabled={isSeeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#141B29] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSeeding ? 'Indexing portraits…' : 'Load studio demo team'}</span>
            </button>
          </div>
        ) : (
          roster.map((member) => (
            <div
              key={member.id}
              className="p-3 rounded-md bg-[#0F141E] border border-slate-800 flex items-center gap-3"
            >
              <AvatarImage
                src={member.avatarDataUrl}
                name={member.name}
                sizeClass="w-11 h-11"
              />

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-100 truncate">
                  {member.name}
                </p>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {member.role || 'Team Member'}
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">
                    {member.descriptors.length}{' '}
                    {member.descriptors.length === 1 ? 'sample' : 'samples'}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleAddSample(member)}
                  disabled={!canCaptureLive || busyMemberId === member.id}
                  title="Capture an additional angle from the live mirror to improve accuracy"
                  className="p-2 text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveMember(member.id)}
                  title={`Remove ${member.name}`}
                  className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800/80 rounded-md transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Roster Import / Export / Reset Toolbar */}
      <div className="px-5 py-3.5 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportRosterJson(roster)}
            disabled={roster.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-100 bg-[#0F141E] hover:bg-slate-800 border border-slate-800 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-100 bg-[#0F141E] hover:bg-slate-800 border border-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import</span>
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
          onClick={() => void onResetDefaultTeam()}
          disabled={isSeeding}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap disabled:opacity-40"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isSeeding ? 'Indexing…' : 'Reset Demo'}</span>
        </button>
      </div>
    </div>
  );
}
