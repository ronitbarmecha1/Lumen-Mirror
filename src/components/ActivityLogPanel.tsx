import { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import type { SightingLogEntry } from '../types/mirror';
import { EMOTION_META, formatTimeShort } from '../lib/greetings';
import { exportSightingsCsv } from '../lib/storage';
import { AvatarImage } from './AvatarImage';

interface ActivityLogPanelProps {
  entries: SightingLogEntry[];
  onClearLog: () => void;
}

type LogFilter = 'all' | 'team' | 'visitors';

export function ActivityLogPanel({
  entries,
  onClearLog,
}: ActivityLogPanelProps) {
  const [filter, setFilter] = useState<LogFilter>('all');

  const filtered = entries.filter((item) => {
    if (filter === 'team') return item.isKnown;
    if (filter === 'visitors') return !item.isKnown;
    return true;
  });

  const teamCount = entries.filter((e) => e.isKnown).length;
  const visitorCount = entries.length - teamCount;

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-slate-800/90 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Activity Log
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              {entries.length} sightings · {teamCount} team · {visitorCount}{' '}
              visitors
            </p>
          </div>
        </div>

        {/* Segmented Filter Control */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#0F141E] border border-slate-800 rounded-md">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'team', label: 'Team' },
              { id: 'visitors', label: 'Visitors' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-slate-800 text-slate-50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
        {filtered.length === 0 ? (
          <div className="py-10 px-4 border border-dashed border-slate-800 rounded-md text-center space-y-1.5">
            <p className="text-sm font-medium text-slate-200">
              No arrivals recorded
            </p>
            <p className="text-xs text-slate-400">
              Recognized team members and unknown visitors appear here with
              their timestamp and detected emotion.
            </p>
          </div>
        ) : (
          filtered.map((entry) => {
            const emotionMeta = EMOTION_META[entry.dominantEmotion];
            return (
              <div
                key={entry.id}
                className="p-3 rounded-md bg-[#0F141E] border border-slate-800 flex items-center gap-3"
              >
                <AvatarImage
                  src={entry.thumbnailDataUrl}
                  name={entry.label}
                  sizeClass="w-10 h-10"
                  isUnknown={!entry.isKnown}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-sm font-medium truncate ${
                        entry.isKnown ? 'text-slate-100' : 'text-amber-300'
                      }`}
                    >
                      {entry.label}
                    </p>
                    <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                      {formatTimeShort(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate font-mono tabular-nums">
                    <span className={emotionMeta.textClass}>
                      {emotionMeta.label} {Math.round(entry.emotionScore * 100)}%
                    </span>
                    {entry.distance !== null && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>d={entry.distance.toFixed(2)}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="px-5 py-3.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => exportSightingsCsv(entries)}
          disabled={entries.length === 0}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-100 bg-[#0F141E] hover:bg-slate-800 border border-slate-800 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export CSV</span>
        </button>

        <button
          type="button"
          onClick={onClearLog}
          disabled={entries.length === 0}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-rose-300 disabled:opacity-40 transition-colors whitespace-nowrap"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Clear Log</span>
        </button>
      </div>
    </div>
  );
}
