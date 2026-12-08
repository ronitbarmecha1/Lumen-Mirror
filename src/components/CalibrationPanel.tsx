import { RotateCcw } from 'lucide-react';
import type { MirrorSettings } from '../types/mirror';
import { DEFAULT_SETTINGS } from '../lib/storage';

interface CalibrationPanelProps {
  settings: MirrorSettings;
  backendName: string;
  inferenceMs: number | null;
  onUpdateSettings: (patch: Partial<MirrorSettings>) => void;
  onResetSettings: () => void;
}

export function CalibrationPanel({
  settings,
  backendName,
  inferenceMs,
  onUpdateSettings,
  onResetSettings,
}: CalibrationPanelProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-white/75 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold tracking-[0.12em] uppercase text-[#0F2140]">
            KIOSK CALIBRATION
          </h2>
          <p className="text-[11px] uppercase tracking-[0.05em] text-[#415A80] mt-0.5">
            ATTENDANCE MATCHING & OPTICAL TOLERANCE
          </p>
        </div>

        <button
          type="button"
          onClick={onResetSettings}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase text-[#365077] hover:text-[#0F2140] transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>RESET</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Match Distance Threshold */}
        <div className="glass-card rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="threshold-slider"
              className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]"
            >
              STUDENT MATCH THRESHOLD (L2)
            </label>
            <span className="text-xs font-mono font-bold tabular-nums text-blue-700">
              {settings.matchThreshold.toFixed(2)}
            </span>
          </div>
          <input
            id="threshold-slider"
            type="range"
            min={0.38}
            max={0.65}
            step={0.01}
            value={settings.matchThreshold}
            onChange={(e) =>
              onUpdateSettings({ matchThreshold: parseFloat(e.target.value) })
            }
            className="w-full school-slider"
          />
          <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.06em] uppercase text-[#4D678D]">
            <span>0.38 STRICT</span>
            <span>DEFAULT {DEFAULT_SETTINGS.matchThreshold.toFixed(2)}</span>
            <span>0.65 RELAXED</span>
          </div>
          <p className="text-xs text-[#415A80] leading-relaxed">
            Faces above this embedding distance are flagged as UNKNOWN VISITOR.
          </p>
        </div>

        {/* Auto Check-In Confirmation Frames */}
        <div className="glass-card rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]">
              AUTO ROLL-CALL LOCK FRAMES
            </span>
            <span className="text-xs font-mono font-bold tabular-nums text-blue-700">
              {settings.autoCheckInFrames}{' '}
              {settings.autoCheckInFrames === 1 ? 'FRAME' : 'FRAMES'}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {([1, 2, 3, 4] as const).map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => onUpdateSettings({ autoCheckInFrames: count })}
                className={`py-2 text-xs font-mono font-bold tabular-nums rounded-lg border transition-colors ${
                  settings.autoCheckInFrames === count
                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                    : 'glass-control text-[#365077] hover:bg-white'
                }`}
              >
                {count}×
              </button>
            ))}
          </div>
          <p className="text-xs text-[#415A80]">
            Consecutive matching webcam frames required before automatically
            marking a student present.
          </p>
        </div>

        {/* Detector Input Resolution */}
        <div className="glass-card rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]">
              DETECTOR INPUT SIZE
            </span>
            <span className="text-xs font-mono tabular-nums text-[#415A80]">
              {settings.inputSize} × {settings.inputSize} PX
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([320, 416, 512] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => onUpdateSettings({ inputSize: size })}
                className={`py-2 text-xs font-mono font-bold tabular-nums rounded-lg border transition-colors ${
                  settings.inputSize === size
                    ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                    : 'glass-control text-[#365077] hover:bg-white'
                }`}
              >
                {size}PX
              </button>
            ))}
          </div>
        </div>

        {/* Detection Confidence & Smoothing */}
        <div className="glass-card rounded-xl p-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="score-slider"
                className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]"
              >
                DETECTION SCORE FLOOR
              </label>
              <span className="text-xs font-mono font-bold tabular-nums text-blue-700">
                {Math.round(settings.scoreThreshold * 100)}%
              </span>
            </div>
            <input
              id="score-slider"
              type="range"
              min={0.3}
              max={0.75}
              step={0.05}
              value={settings.scoreThreshold}
              onChange={(e) =>
                onUpdateSettings({ scoreThreshold: parseFloat(e.target.value) })
              }
              className="w-full school-slider"
            />
          </div>

          <div className="space-y-2 pt-3 border-t border-blue-950/10">
            <div className="flex items-center justify-between">
              <label
                htmlFor="smooth-slider"
                className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]"
              >
                MOOD SMOOTHING (EMA)
              </label>
              <span className="text-xs font-mono font-bold tabular-nums text-blue-700">
                {Math.round(settings.emotionSmoothing * 100)}%
              </span>
            </div>
            <input
              id="smooth-slider"
              type="range"
              min={0}
              max={0.75}
              step={0.05}
              value={settings.emotionSmoothing}
              onChange={(e) =>
                onUpdateSettings({
                  emotionSmoothing: parseFloat(e.target.value),
                })
              }
              className="w-full school-slider"
            />
          </div>
        </div>

        {/* Voice Roll-Call Settings */}
        <div className="glass-card rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140]">
                VOICE ROLL-CALL GREETINGS
              </p>
              <p className="text-xs text-[#415A80] mt-0.5">
                Speaks confirmation aloud at the classroom door
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.voiceAnnounce}
              onClick={() =>
                onUpdateSettings({ voiceAnnounce: !settings.voiceAnnounce })
              }
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                settings.voiceAnnounce ? 'bg-[#1D4ED8]' : 'bg-blue-950/20'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.voiceAnnounce ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {settings.voiceAnnounce && (
            <div className="space-y-1.5 pt-2 border-t border-blue-950/10">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.05em]">
                <label htmlFor="cooldown-slider" className="text-[#415A80]">
                  GREETING COOLDOWN
                </label>
                <span className="font-mono font-bold tabular-nums text-[#0F2140]">
                  {settings.announceCooldownSec}S
                </span>
              </div>
              <input
                id="cooldown-slider"
                type="range"
                min={5}
                max={60}
                step={5}
                value={settings.announceCooldownSec}
                onChange={(e) =>
                  onUpdateSettings({
                    announceCooldownSec: parseInt(e.target.value, 10),
                  })
                }
                className="w-full school-slider"
              />
            </div>
          )}
        </div>

        {/* Runtime Specifications */}
        <div className="glass-card rounded-xl p-4 space-y-2 text-[11px] uppercase tracking-[0.06em]">
          <p className="font-bold text-[#0F2140]">ACTIVE ENGINE</p>
          <div className="grid grid-cols-2 gap-y-1.5 font-mono tabular-nums text-[#415A80]">
            <span>COMPUTE BACKEND</span>
            <span className="text-right font-semibold text-[#0F2140]">
              {backendName}
            </span>
            <span>FRAME LATENCY</span>
            <span className="text-right font-semibold text-[#0F2140]">
              {inferenceMs !== null ? `${inferenceMs} MS` : '—'}
            </span>
            <span>DESCRIPTOR SPACE</span>
            <span className="text-right font-semibold text-[#0F2140]">
              128-D EUCLIDEAN
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
