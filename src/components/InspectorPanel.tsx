import { UserPlus, Volume2, VolumeX } from 'lucide-react';
import type { DetectedFace, MirrorSettings } from '../types/mirror';
import { EMOTION_META, EMOTION_ORDER } from '../lib/greetings';

interface InspectorPanelProps {
  faces: DetectedFace[];
  settings: MirrorSettings;
  rosterCount: number;
  inferenceMs: number | null;
  onUpdateSettings: (patch: Partial<MirrorSettings>) => void;
  onEnrollUnknownFace: (face: DetectedFace) => void;
  onOpenEnrollModal: () => void;
}

export function InspectorPanel({
  faces,
  settings,
  rosterCount,
  inferenceMs,
  onUpdateSettings,
  onEnrollUnknownFace,
  onOpenEnrollModal,
}: InspectorPanelProps) {
  const knownCount = faces.filter((f) => f.isKnown).length;
  const unknownCount = faces.length - knownCount;

  return (
    <div className="flex flex-col h-full">
      {/* Summary Header */}
      <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Live Face Inspector
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
            {faces.length === 0
              ? `No faces in frame · ${rosterCount} enrolled`
              : `${faces.length} detected · ${knownCount} team · ${unknownCount} visitor`}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings({ voiceAnnounce: !settings.voiceAnnounce })
          }
          title={
            settings.voiceAnnounce
              ? 'Mute voice greetings'
              : 'Speak greetings on arrival'
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
            settings.voiceAnnounce
              ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
              : 'bg-[#0F141E] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
          }`}
        >
          {settings.voiceAnnounce ? (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{settings.voiceAnnounce ? 'Voice On' : 'Voice Off'}</span>
        </button>
      </div>

      {/* Detected Faces List */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {faces.length === 0 ? (
          <div className="py-10 px-4 border border-dashed border-slate-800 rounded-md text-center space-y-3">
            <p className="text-sm font-medium text-slate-200">
              Waiting for a face in view
            </p>
            <p className="text-xs text-slate-400 leading-relaxed max-w-[28ch] mx-auto">
              Step in front of the webcam, pick a studio sample portrait, or
              upload a photo to run real-time recognition and emotion analysis.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenEnrollModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 bg-[#141B29] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>Enroll a team member</span>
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

            return (
              <div
                key={face.trackId}
                className="p-4 rounded-md bg-[#0F141E] border border-slate-800 space-y-3.5"
              >
                {/* Identity Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3
                        className={`text-base font-semibold truncate ${
                          face.isKnown ? 'text-slate-50' : 'text-amber-300'
                        }`}
                      >
                        {face.label}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {face.isKnown
                        ? `${face.role || 'Team Member'} · Match ${face.confidence}%`
                        : `Unrecognized face #${idx + 1} · Exceeds threshold`}
                    </p>
                  </div>

                  <span
                    className={`text-xs font-mono tabular-nums shrink-0 ${
                      face.isKnown ? 'text-cyan-300' : 'text-amber-300'
                    }`}
                  >
                    {face.isKnown ? 'Team' : 'Visitor'}
                  </span>
                </div>

                {/* Embedding Distance Gauge */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Embedding L2 distance</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {face.distance !== null
                        ? `${face.distance.toFixed(3)} / ${settings.matchThreshold.toFixed(2)}`
                        : 'No roster'}
                    </span>
                  </div>
                  <div className="relative h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        face.isKnown ? 'bg-cyan-400' : 'bg-amber-400'
                      }`}
                      style={{ width: `${distRatio}%` }}
                    />
                    <div
                      title={`Match threshold (${settings.matchThreshold.toFixed(2)})`}
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-200"
                      style={{ left: `${thresholdPct}%` }}
                    />
                  </div>
                </div>

                {/* Top 3 Emotions Breakdown */}
                <div className="space-y-2 pt-1 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Detected emotions</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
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
                          className="grid grid-cols-[72px_1fr_38px] items-center gap-2 text-xs"
                        >
                          <span className="text-slate-300 truncate">
                            {meta.label}
                          </span>
                          <div className="h-1.5 bg-slate-800/90 rounded-sm overflow-hidden">
                            <div
                              className={`h-full transition-all duration-150 ${meta.barClass}`}
                              style={{ width: `${Math.max(2, pct)}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-right text-slate-400">
                            {pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Direct 1-click Enrollment for Unknown Visitors */}
                {!face.isKnown && (
                  <div className="pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => onEnrollUnknownFace(face)}
                      className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors min-h-[38px]"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Enroll this visitor to team</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Quiet Runtime Footnote (real inference time only) */}
      <div className="px-5 py-3 border-t border-slate-800/90 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
        <span>On-device inference</span>
        <span>{inferenceMs !== null ? `${inferenceMs} ms / frame` : 'Standby'}</span>
      </div>
    </div>
  );
}
