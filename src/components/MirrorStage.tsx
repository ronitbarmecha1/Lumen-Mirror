import { useRef } from 'react';
import {
  Camera,
  FlipHorizontal2,
  Frame,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  ScanFace,
  Smile,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  DetectedFace,
  MirrorSettings,
  MirrorSource,
  StudioSample,
} from '../types/mirror';
import type { ModelLoadProgress } from '../lib/faceEngine';
import { EMOTION_META, EMOTION_ORDER, getMirrorGreeting } from '../lib/greetings';

interface MirrorStageProps {
  source: MirrorSource;
  onChangeSource: (src: MirrorSource) => void;
  modelsReady: boolean;
  modelProgress: ModelLoadProgress;
  modelError: string | null;
  cameraStatus: 'idle' | 'requesting' | 'active' | 'error';
  cameraError: string | null;
  onStartCamera: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  stageContainerRef: React.RefObject<HTMLDivElement | null>;
  samples: StudioSample[];
  activeSampleId: string;
  onSelectSample: (sampleId: string) => void;
  uploadedImageUrl: string | null;
  onUploadTestPhoto: (file: File) => void;
  onImageLoaded: () => void;
  faces: DetectedFace[];
  settings: MirrorSettings;
  onUpdateSettings: (patch: Partial<MirrorSettings>) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onTakeSnapshot: () => void;
  onEnrollUnknownFace: (face: DetectedFace) => void;
  snapshotFeedback: string | null;
}

export function MirrorStage({
  source,
  onChangeSource,
  modelsReady,
  modelProgress,
  modelError,
  cameraStatus,
  cameraError,
  onStartCamera,
  videoRef,
  imageRef,
  canvasRef,
  stageContainerRef,
  samples,
  activeSampleId,
  onSelectSample,
  uploadedImageUrl,
  onUploadTestPhoto,
  onImageLoaded,
  faces,
  settings,
  onUpdateSettings,
  isFullscreen,
  onToggleFullscreen,
  onTakeSnapshot,
  onEnrollUnknownFace,
  snapshotFeedback,
}: MirrorStageProps) {
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const activeSample =
    samples.find((s) => s.id === activeSampleId) ?? samples[0];
  const activeImageSrc =
    source === 'samples' ? activeSample?.imageUrl : uploadedImageUrl;

  // Primary face = largest bounding box in frame for greeting & emotion spectrum strip
  const primaryFace =
    faces.length > 0
      ? faces.reduce((best, curr) => {
          const bestArea = best.box.width * best.box.height;
          const currArea = curr.box.width * curr.box.height;
          return currArea > bestArea ? curr : best;
        })
      : null;

  const greeting = primaryFace ? getMirrorGreeting(primaryFace) : null;
  const canTakeSnapshot =
    (source === 'webcam' && cameraStatus === 'active') ||
    (source === 'samples' && Boolean(activeSample)) ||
    (source === 'upload' && Boolean(uploadedImageUrl));

  return (
    <section
      aria-label="Face recognition mirror viewport"
      className={`flex flex-col min-w-0 ${
        isFullscreen
          ? 'fixed inset-0 z-40 bg-[#04060A]'
          : 'flex-1 bg-[#07090E]'
      }`}
    >
      {/* Optical Stage Toolbar */}
      <div className="px-4 sm:px-5 py-2.5 border-b border-slate-800/90 bg-[#0A0E16] flex flex-wrap items-center justify-between gap-3">
        {/* Source Mode Switcher */}
        <div
          role="tablist"
          aria-label="Mirror input source"
          className="inline-flex items-center p-0.5 bg-[#07090E] border border-slate-800 rounded-md"
        >
          {(
            [
              { id: 'webcam', label: 'Webcam', icon: Camera },
              { id: 'samples', label: 'Studio Samples', icon: Users },
              { id: 'upload', label: 'Upload Photo', icon: Upload },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = source === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSource(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                  active
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Display Layer & Action Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <LayerToggleButton
            active={settings.showFrame}
            onClick={() => onUpdateSettings({ showFrame: !settings.showFrame })}
            label="Frame"
            icon={<Frame className="w-3.5 h-3.5" aria-hidden="true" />}
          />
          <LayerToggleButton
            active={settings.showLandmarks}
            onClick={() =>
              onUpdateSettings({ showLandmarks: !settings.showLandmarks })
            }
            label="Landmarks"
            icon={<ScanFace className="w-3.5 h-3.5" aria-hidden="true" />}
          />
          <LayerToggleButton
            active={settings.showEmotions}
            onClick={() =>
              onUpdateSettings({ showEmotions: !settings.showEmotions })
            }
            label="Emotions"
            icon={<Smile className="w-3.5 h-3.5" aria-hidden="true" />}
          />
          {source === 'webcam' && (
            <LayerToggleButton
              active={settings.isMirrored}
              onClick={() =>
                onUpdateSettings({ isMirrored: !settings.isMirrored })
              }
              label="Flip"
              icon={
                <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
              }
            />
          )}

          <span
            aria-hidden="true"
            className="w-px h-5 bg-slate-800 mx-1 shrink-0"
          />

          <button
            type="button"
            onClick={onTakeSnapshot}
            disabled={!canTakeSnapshot}
            title="Download mirror frame with HUD overlay"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-50 bg-[#0F141E] hover:bg-slate-800 border border-slate-800 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Snapshot</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen mirror' : 'Fullscreen mirror'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-50 bg-[#0F141E] hover:bg-slate-800 border border-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? 'Exit' : 'Kiosk'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Optical Mirror Viewport */}
      <div
        ref={stageContainerRef}
        className={`relative w-full overflow-hidden bg-[#04060A] select-none ${
          isFullscreen
            ? 'flex-1'
            : 'aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:flex-1 min-h-[340px] sm:min-h-[420px]'
        }`}
      >
        {/* Live Webcam Feed */}
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            source === 'webcam' && cameraStatus === 'active'
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none'
          } ${settings.isMirrored ? '-scale-x-100' : ''}`}
        />

        {/* Studio Sample or Uploaded Photo Feed */}
        {source !== 'webcam' && activeImageSrc && (
          <img
            ref={imageRef}
            src={activeImageSrc}
            alt={
              source === 'samples'
                ? activeSample?.name ?? 'Studio sample portrait'
                : 'Uploaded face test photo'
            }
            referrerPolicy="no-referrer"
            onLoad={onImageLoaded}
            className="absolute inset-0 w-full h-full object-contain"
          />
        )}

        {/* Precision HUD Overlay Canvas (always unflipped for readable typography) */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Model Loading Overlay */}
        {!modelsReady && !modelError && (
          <div className="absolute inset-0 z-20 bg-[#07090E]/92 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-full max-w-xs space-y-3">
              <p className="text-sm font-medium text-slate-100">
                {modelProgress.step}
              </p>
              <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-200"
                  style={{ width: `${modelProgress.percent}%` }}
                />
              </div>
              <p className="text-xs font-mono tabular-nums text-slate-400">
                {modelProgress.percent}% · Local neural weights
              </p>
            </div>
          </div>
        )}

        {/* Model Load Failure */}
        {modelError && (
          <div className="absolute inset-0 z-20 bg-[#07090E]/95 flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md space-y-2">
              <p className="text-base font-semibold text-rose-300">
                Vision models failed to load
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {modelError}
              </p>
            </div>
          </div>
        )}

        {/* Webcam Idle / Permission / Unavailable State */}
        {modelsReady &&
          source === 'webcam' &&
          cameraStatus !== 'active' && (
            <div className="absolute inset-0 z-10 bg-[#07090E]/92 flex flex-col items-center justify-center p-6 text-center">
              <div className="max-w-md space-y-4">
                <div className="w-12 h-12 mx-auto rounded-md bg-[#0F141E] border border-slate-800 flex items-center justify-center text-cyan-400">
                  <Camera className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold text-slate-50">
                    {cameraStatus === 'requesting'
                      ? 'Starting webcam mirror…'
                      : cameraStatus === 'error'
                        ? 'Camera access unavailable'
                        : 'Activate live webcam mirror'}
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {cameraError ||
                      'All face recognition and emotion detection runs locally in your browser. No video leaves your device.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onStartCamera}
                    disabled={cameraStatus === 'requesting'}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {cameraStatus === 'requesting'
                        ? 'Connecting…'
                        : cameraStatus === 'error'
                          ? 'Retry Camera'
                          : 'Enable Webcam'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeSource('samples')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-200 bg-[#0F141E] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Users className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                    <span>Try Studio Samples</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        {/* Upload Photo Empty State */}
        {modelsReady && source === 'upload' && !uploadedImageUrl && (
          <div className="absolute inset-0 z-10 bg-[#07090E]/92 flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-sm space-y-4">
              <div className="w-12 h-12 mx-auto rounded-md bg-[#0F141E] border border-slate-800 flex items-center justify-center text-cyan-400">
                <Upload className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-50">
                  Test recognition on any photo
                </h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Upload a solo or group photo to match faces against your team
                  roster and inspect live emotion scores.
                </p>
              </div>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-md transition-colors"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Choose Image</span>
              </button>
            </div>
          </div>
        )}

        {/* Measured Bottom Contrast Scrim with Mirror Greeting */}
        {modelsReady && greeting && primaryFace && (
          <div className="absolute inset-x-0 bottom-0 z-10 pointer-events-none bg-gradient-to-t from-[#07090E]/92 via-[#07090E]/55 to-transparent pt-14 pb-4 px-5 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 space-y-0.5">
              <p
                className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${
                  primaryFace.isKnown ? 'text-slate-50' : 'text-amber-300'
                }`}
              >
                {greeting.headline}
              </p>
              <p className="text-xs sm:text-sm text-slate-300 truncate max-w-2xl">
                {greeting.subline}
              </p>
            </div>

            {!primaryFace.isKnown && (
              <button
                type="button"
                onClick={() => onEnrollUnknownFace(primaryFace)}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enroll as team member</span>
              </button>
            )}
          </div>
        )}

        {/* Quiet Snapshot Saved Notice */}
        {snapshotFeedback && (
          <div
            role="status"
            className="absolute top-3 right-3 z-20 px-3 py-1.5 text-xs font-medium text-cyan-100 bg-[#07090E]/90 border border-cyan-500/50 rounded-md"
          >
            {snapshotFeedback}
          </div>
        )}
      </div>

      {/* Studio Samples Selector Strip (when Studio Samples mode is active) */}
      {source === 'samples' && (
        <div className="px-4 sm:px-5 py-3 border-t border-slate-800/90 bg-[#0A0E16] flex items-center gap-3 overflow-x-auto">
          <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
            Test portrait
          </span>
          <div className="flex items-center gap-2">
            {samples.map((sample) => {
              const selected = sample.id === activeSample?.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSelectSample(sample.id)}
                  className={`flex items-center gap-2.5 pr-3 pl-1.5 py-1.5 rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? sample.isTeamSeed
                        ? 'bg-cyan-500/12 border-cyan-500/60 text-slate-50'
                        : 'bg-amber-500/12 border-amber-500/60 text-amber-100'
                      : 'bg-[#0F141E] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  <img
                    src={sample.imageUrl}
                    alt={sample.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded object-cover"
                  />
                  <div className="text-left">
                    <p className="text-xs font-medium leading-tight">
                      {sample.name}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
                      {sample.isTeamSeed ? sample.role : 'Unenrolled visitor'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Upload Photo Action Strip (when Upload Photo mode is active) */}
      {source === 'upload' && (
        <div className="px-4 sm:px-5 py-2.5 border-t border-slate-800/90 bg-[#0A0E16] flex items-center justify-between gap-3">
          <p className="text-xs text-slate-400 truncate">
            {uploadedImageUrl
              ? 'Analyzing uploaded photo against your enrolled team roster.'
              : 'Select any portrait or group photo from your device.'}
          </p>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#0F141E] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uploadedImageUrl ? 'Replace Photo' : 'Choose Image'}</span>
          </button>
        </div>
      )}

      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onUploadTestPhoto(file);
        }}
        className="hidden"
      />

      {/* Live 7-Emotion Spectrum Strip */}
      <div className="px-4 sm:px-5 py-3 border-t border-slate-800/90 bg-[#07090E]">
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-3">
          {EMOTION_ORDER.map((key) => {
            const meta = EMOTION_META[key];
            const score = primaryFace ? primaryFace.emotions[key] : 0;
            const pct = Math.round(score * 100);
            const isDominant =
              primaryFace !== null && primaryFace.dominantEmotion === key;

            return (
              <div key={key} className="space-y-1.5 min-w-0">
                <div className="flex items-baseline justify-between gap-1 text-xs">
                  <span
                    className={`truncate ${
                      isDominant
                        ? 'font-semibold text-slate-50'
                        : 'text-slate-400'
                    }`}
                  >
                    {meta.shortLabel}
                  </span>
                  <span
                    className={`font-mono tabular-nums text-[11px] shrink-0 ${
                      isDominant ? meta.textClass : 'text-slate-500'
                    }`}
                  >
                    {primaryFace ? `${pct}%` : '—'}
                  </span>
                </div>
                <div className="h-1 bg-slate-800/90 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      isDominant ? meta.barClass : 'bg-slate-600'
                    }`}
                    style={{ width: primaryFace ? `${Math.max(2, pct)}%` : '0%' }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

interface LayerToggleButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}

function LayerToggleButton({
  active,
  onClick,
  label,
  icon,
}: LayerToggleButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
        active
          ? 'bg-cyan-500/12 border-cyan-500/50 text-cyan-200'
          : 'bg-[#0F141E] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
      }`}
    >
      {icon}
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}
