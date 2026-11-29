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
      <div className="px-5 py-4 border-b border-slate-800/90 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Optical Calibration
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tune neural matching tolerance and smoothing
          </p>
        </div>

        <button
          type="button"
          onClick={onResetSettings}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {/* Match Distance Threshold */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="threshold-slider"
              className="text-xs font-medium text-slate-200"
            >
              Identity match threshold (L2)
            </label>
            <span className="text-xs font-mono tabular-nums text-cyan-300">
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
            className="w-full mirror-slider"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>0.38 Stricter</span>
            <span>Default {DEFAULT_SETTINGS.matchThreshold.toFixed(2)}</span>
            <span>0.65 Relaxed</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Faces whose 128-d embedding distance exceeds this value are labeled
            &ldquo;Unknown visitor.&rdquo;
          </p>
        </div>

        {/* Detector Input Resolution */}
        <div className="space-y-2 pt-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-200">
              Detector input size
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {settings.inputSize} × {settings.inputSize} px
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([320, 416, 512] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => onUpdateSettings({ inputSize: size })}
                className={`py-2 px-2 text-xs font-mono tabular-nums rounded-md border transition-colors ${
                  settings.inputSize === size
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                    : 'bg-[#0F141E] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {size}px
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-400">
            Higher sizes detect smaller or farther faces; 320px maximizes frame
            rate.
          </p>
        </div>

        {/* Detection Confidence Floor */}
        <div className="space-y-2 pt-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <label
              htmlFor="score-slider"
              className="text-xs font-medium text-slate-200"
            >
              Face detection score floor
            </label>
            <span className="text-xs font-mono tabular-nums text-cyan-300">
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
            className="w-full mirror-slider"
          />
        </div>

        {/* Emotion Temporal Smoothing */}
        <div className="space-y-2 pt-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between">
            <label
              htmlFor="smooth-slider"
              className="text-xs font-medium text-slate-200"
            >
              Emotion smoothing (EMA)
            </label>
            <span className="text-xs font-mono tabular-nums text-cyan-300">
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
              onUpdateSettings({ emotionSmoothing: parseFloat(e.target.value) })
            }
            className="w-full mirror-slider"
          />
          <p className="text-xs text-slate-400">
            Damps frame-to-frame expression flicker for calmer live emotion
            readouts.
          </p>
        </div>

        {/* Voice Announcer */}
        <div className="space-y-3 pt-4 border-t border-slate-800/80">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-200">
                Voice arrival greetings
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Speak team names when someone steps into frame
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
                settings.voiceAnnounce ? 'bg-cyan-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-slate-950 transition-transform ${
                  settings.voiceAnnounce ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {settings.voiceAnnounce && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="cooldown-slider"
                  className="text-slate-400"
                >
                  Repeat greeting cooldown
                </label>
                <span className="font-mono tabular-nums text-slate-200">
                  {settings.announceCooldownSec}s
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
                className="w-full mirror-slider"
              />
            </div>
          )}
        </div>

        {/* Real Runtime Specifications */}
        <div className="pt-4 border-t border-slate-800/80 space-y-2 text-xs">
          <p className="font-medium text-slate-300">Active Runtime</p>
          <div className="grid grid-cols-2 gap-y-1.5 font-mono tabular-nums text-slate-400">
            <span>Compute backend</span>
            <span className="text-right text-slate-200 uppercase">
              {backendName}
            </span>
            <span>Frame latency</span>
            <span className="text-right text-slate-200">
              {inferenceMs !== null ? `${inferenceMs} ms` : '—'}
            </span>
            <span>Descriptor space</span>
            <span className="text-right text-slate-200">128-d Euclidean</span>
          </div>
        </div>
      </div>
    </div>
  );
}
