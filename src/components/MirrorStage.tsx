import { useRef } from 'react';
import {
  Bell,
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
  AttendanceRecord,
  ClassPeriod,
  DetectedFace,
  MirrorSettings,
  MirrorSource,
  SchoolSample,
} from '../types/mirror';
import type { ModelLoadProgress } from '../lib/faceEngine';
import {
  EMOTION_META,
  EMOTION_ORDER,
  getSchoolMirrorGreeting,
} from '../lib/greetings';

interface MirrorStageProps {
  source: MirrorSource;
  onChangeSource: (src: MirrorSource) => void;
  periods: ClassPeriod[];
  activePeriodId: string;
  onChangePeriod: (periodId: string) => void;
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
  samples: SchoolSample[];
  activeSampleId: string;
  onSelectSample: (sampleId: string) => void;
  uploadedImageUrl: string | null;
  onUploadTestPhoto: (file: File) => void;
  onImageLoaded: () => void;
  faces: DetectedFace[];
  periodRecordsByStudent: Map<string, AttendanceRecord>;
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
  periods,
  activePeriodId,
  onChangePeriod,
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
  periodRecordsByStudent,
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

  const primaryFace =
    faces.length > 0
      ? faces.reduce((best, curr) => {
          const bestArea = best.box.width * best.box.height;
          const currArea = curr.box.width * curr.box.height;
          return currArea > bestArea ? curr : best;
        })
      : null;

  const primaryRecord =
    primaryFace && primaryFace.isKnown && primaryFace.studentId
      ? periodRecordsByStudent.get(primaryFace.studentId) ?? null
      : null;

  const greeting = primaryFace
    ? getSchoolMirrorGreeting(primaryFace, primaryRecord)
    : null;

  const canTakeSnapshot =
    (source === 'webcam' && cameraStatus === 'active') ||
    (source === 'samples' && Boolean(activeSample)) ||
    (source === 'upload' && Boolean(uploadedImageUrl));

  return (
    <section
      aria-label="School attendance camera viewport"
      className={`flex flex-col min-w-0 ${
        isFullscreen
          ? 'fixed inset-0 z-40 campus-backdrop p-3 sm:p-4'
          : 'flex-1'
      }`}
    >
      <div className="flex-1 flex flex-col glass-pane rounded-2xl overflow-hidden min-h-0">
        {/* School Session & Optical Control Bar */}
        <div className="px-4 py-2.5 border-b border-white/80 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Input Source + Class Period + Late Bell Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Attendance input source"
              className="inline-flex items-center p-0.5 glass-control rounded-xl"
            >
              {(
                [
                  { id: 'webcam', label: 'WEBCAM', icon: Camera },
                  { id: 'samples', label: 'CLASS SAMPLES', icon: Users },
                  { id: 'upload', label: 'UPLOAD PHOTO', icon: Upload },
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
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                      active
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'text-[#365077] hover:text-[#0F2140]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Period Selector */}
            <select
              aria-label="Select class period"
              value={activePeriodId}
              onChange={(e) => onChangePeriod(e.target.value)}
              className="h-[38px] px-3 text-[11px] font-bold tracking-[0.07em] uppercase text-[#0F2140] glass-control rounded-xl"
            >
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.title}
                </option>
              ))}
            </select>

            {/* On-Time / Late Bell Window Toggle */}
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  attendanceMode:
                    settings.attendanceMode === 'on-time' ? 'late' : 'on-time',
                })
              }
              title="Toggle whether newly scanned students are marked Present or Late"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase rounded-xl border transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                settings.attendanceMode === 'late'
                  ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                  : 'glass-control text-emerald-800 hover:bg-white/85'
              }`}
            >
              <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {settings.attendanceMode === 'late' ? 'LATE BELL' : 'ON TIME'}
              </span>
            </button>
          </div>

          {/* Right: Display Layers & Kiosk Actions */}
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <LayerToggleButton
              active={settings.showFrame}
              onClick={() => onUpdateSettings({ showFrame: !settings.showFrame })}
              label="FRAME"
              icon={<Frame className="w-3.5 h-3.5" aria-hidden="true" />}
            />
            <LayerToggleButton
              active={settings.showLandmarks}
              onClick={() =>
                onUpdateSettings({ showLandmarks: !settings.showLandmarks })
              }
              label="MESH"
              icon={<ScanFace className="w-3.5 h-3.5" aria-hidden="true" />}
            />
            <LayerToggleButton
              active={settings.showEmotions}
              onClick={() =>
                onUpdateSettings({ showEmotions: !settings.showEmotions })
              }
              label="MOOD"
              icon={<Smile className="w-3.5 h-3.5" aria-hidden="true" />}
            />
            {source === 'webcam' && (
              <LayerToggleButton
                active={settings.isMirrored}
                onClick={() =>
                  onUpdateSettings({ isMirrored: !settings.isMirrored })
                }
                label="FLIP"
                icon={
                  <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                }
              />
            )}

            <span
              aria-hidden="true"
              className="w-px h-5 bg-blue-950/15 mx-0.5 shrink-0"
            />

            <button
              type="button"
              onClick={onTakeSnapshot}
              disabled={!canTakeSnapshot}
              title="Download attendance mirror snapshot"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase text-[#1E3A63] glass-control hover:bg-white disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
            >
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">SNAP</span>
            </button>

            <button
              type="button"
              onClick={onToggleFullscreen}
              title={
                isFullscreen
                  ? 'Exit classroom kiosk mode'
                  : 'Open fullscreen classroom door kiosk'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase text-[#1E3A63] glass-control hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className="hidden xl:inline">
                {isFullscreen ? 'EXIT' : 'KIOSK'}
              </span>
            </button>
          </div>
        </div>

        {/* Main Optical Mirror Viewport */}
        <div
          ref={stageContainerRef}
          className={`relative w-full overflow-hidden bg-[#0D1B35] select-none ${
            isFullscreen
              ? 'flex-1'
              : 'aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:flex-1 min-h-[340px] sm:min-h-[410px]'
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

          {/* Class Sample or Uploaded Photo Feed */}
          {source !== 'webcam' && activeImageSrc && (
            <img
              ref={imageRef}
              src={activeImageSrc}
              alt={
                source === 'samples'
                  ? activeSample?.name ?? 'School student portrait'
                  : 'Uploaded attendance test photo'
              }
              referrerPolicy="no-referrer"
              onLoad={onImageLoaded}
              className="absolute inset-0 w-full h-full object-contain"
            />
          )}

          {/* Precision HUD Overlay Canvas */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Model Loading Glass Overlay */}
          {!modelsReady && !modelError && (
            <div className="absolute inset-0 z-20 bg-[#E8F1FC]/85 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
              <div className="w-full max-w-xs glass-pane rounded-2xl p-6 space-y-3">
                <p className="text-xs font-bold tracking-[0.12em] uppercase text-[#0F2140]">
                  {modelProgress.step}
                </p>
                <div className="h-2 w-full bg-blue-950/12 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] transition-all duration-200"
                    style={{ width: `${modelProgress.percent}%` }}
                  />
                </div>
                <p className="text-[11px] font-mono font-semibold tabular-nums uppercase text-[#415A80]">
                  {modelProgress.percent}% · LOADING LOCAL NEURAL WEIGHTS
                </p>
              </div>
            </div>
          )}

          {/* Model Load Failure */}
          {modelError && (
            <div className="absolute inset-0 z-20 bg-[#E8F1FC]/92 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
              <div className="max-w-md glass-pane rounded-2xl p-6 space-y-2">
                <p className="text-sm font-bold tracking-[0.1em] uppercase text-rose-700">
                  ATTENDANCE MODELS FAILED TO LOAD
                </p>
                <p className="text-xs text-[#415A80] leading-relaxed">
                  {modelError}
                </p>
              </div>
            </div>
          )}

          {/* Webcam Idle / Permission / Unavailable Glass Card */}
          {modelsReady &&
            source === 'webcam' &&
            cameraStatus !== 'active' && (
              <div className="absolute inset-0 z-10 bg-gradient-to-br from-[#0F2140]/80 via-[#16305C]/75 to-[#0F2140]/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
                <div className="max-w-md glass-pane rounded-2xl p-6 sm:p-7 space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-xl bg-blue-700/10 border border-blue-700/20 flex items-center justify-center text-blue-700">
                    <Camera className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-bold tracking-[0.12em] uppercase text-[#0F2140]">
                      {cameraStatus === 'requesting'
                        ? 'STARTING CLASSROOM CAMERA…'
                        : cameraStatus === 'error'
                          ? 'CAMERA ACCESS UNAVAILABLE'
                          : 'START LIVE ATTENDANCE CAMERA'}
                    </h2>
                    <p className="text-xs text-[#415A80] leading-relaxed">
                      {cameraError ||
                        'Face recognition and student mood analysis run 100% locally in your browser. No student video leaves this classroom device.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onStartCamera}
                      disabled={cameraStatus === 'requesting'}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold tracking-[0.09em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {cameraStatus === 'requesting'
                          ? 'CONNECTING…'
                          : cameraStatus === 'error'
                            ? 'RETRY CAMERA'
                            : 'ENABLE WEBCAM'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onChangeSource('samples')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold tracking-[0.09em] uppercase text-[#0F2140] glass-control hover:bg-white rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Users className="w-4 h-4 text-blue-700" aria-hidden="true" />
                      <span>TEST CLASS SAMPLES</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

          {/* Upload Photo Empty State */}
          {modelsReady && source === 'upload' && !uploadedImageUrl && (
            <div className="absolute inset-0 z-10 bg-gradient-to-br from-[#0F2140]/80 to-[#183362]/80 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
              <div className="max-w-sm glass-pane rounded-2xl p-6 space-y-4">
                <div className="w-12 h-12 mx-auto rounded-xl bg-blue-700/10 border border-blue-700/20 flex items-center justify-center text-blue-700">
                  <Upload className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-bold tracking-[0.12em] uppercase text-[#0F2140]">
                    SCAN CLASSROOM PHOTO
                  </h2>
                  <p className="text-xs text-[#415A80] leading-relaxed">
                    Upload a solo student portrait or group classroom photo to
                    mark attendance automatically and inspect student emotions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold tracking-[0.09em] uppercase text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>CHOOSE IMAGE</span>
                </button>
              </div>
            </div>
          )}

          {/* Frosted Dark-Glass Attendance Confirmation Bar over Video */}
          {modelsReady && greeting && primaryFace && (
            <div className="absolute inset-x-3 sm:inset-x-4 bottom-3 sm:bottom-4 z-10 pointer-events-none">
              <div className="glass-video-hud rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p
                    className={`font-display text-base sm:text-lg font-bold tracking-[0.1em] uppercase truncate ${
                      primaryFace.isKnown ? 'text-white' : 'text-amber-300'
                    }`}
                  >
                    {greeting.headline}
                  </p>
                  <p className="text-[11px] font-mono tracking-[0.05em] uppercase text-slate-200 truncate max-w-2xl">
                    {greeting.subline}
                  </p>
                </div>

                {!primaryFace.isKnown && (
                  <button
                    type="button"
                    onClick={() => onEnrollUnknownFace(primaryFace)}
                    className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] font-bold tracking-[0.09em] uppercase text-white bg-amber-600 hover:bg-amber-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>ENROLL STUDENT</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Snapshot Saved Toast */}
          {snapshotFeedback && (
            <div
              role="status"
              className="absolute top-3 right-3 z-20 glass-video-hud px-3.5 py-1.5 text-[11px] font-bold tracking-[0.09em] uppercase text-emerald-300 rounded-lg"
            >
              {snapshotFeedback}
            </div>
          )}
        </div>

        {/* Class Samples Selector Strip */}
        {source === 'samples' && (
          <div className="px-4 py-2.5 border-t border-white/80 flex items-center gap-3 overflow-x-auto">
            <span className="text-[11px] font-bold tracking-[0.1em] uppercase text-[#365077] whitespace-nowrap shrink-0">
              DEMO CLASS
            </span>
            <div className="flex items-center gap-2">
              {samples.map((sample) => {
                const selected = sample.id === activeSample?.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => onSelectSample(sample.id)}
                    className={`flex items-center gap-2.5 pr-3 pl-1.5 py-1.5 rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? sample.isStudentSeed
                          ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-xs'
                          : 'bg-amber-600 border-amber-600 text-white shadow-xs'
                        : 'glass-card text-[#0F2140] hover:bg-white/85'
                    }`}
                  >
                    <img
                      src={sample.imageUrl}
                      alt={sample.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-lg object-cover border border-white/60"
                    />
                    <div className="text-left">
                      <p className="text-[11px] font-bold tracking-[0.06em] uppercase leading-tight">
                        {sample.name.toUpperCase()}
                      </p>
                      <p
                        className={`text-[10px] font-mono uppercase leading-tight mt-0.5 ${
                          selected ? 'text-white/85' : 'text-[#4D678D]'
                        }`}
                      >
                        {sample.isStudentSeed
                          ? sample.rollNumber
                          : 'UNKNOWN VISITOR'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Upload Photo Bar */}
        {source === 'upload' && (
          <div className="px-4 py-2.5 border-t border-white/80 flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#415A80] truncate">
              {uploadedImageUrl
                ? 'SCANNING UPLOADED CLASSROOM PHOTO AGAINST STUDENT DIRECTORY.'
                : 'CHOOSE A SOLO OR GROUP STUDENT PHOTO FROM THIS DEVICE.'}
            </p>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] uppercase text-[#0F2140] glass-control hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{uploadedImageUrl ? 'REPLACE PHOTO' : 'CHOOSE IMAGE'}</span>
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

        {/* Live 7-Emotion Classroom Mood Strip */}
        <div className="px-4 py-3 border-t border-white/80 bg-white/35">
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
            {EMOTION_ORDER.map((key) => {
              const meta = EMOTION_META[key];
              const score = primaryFace ? primaryFace.emotions[key] : 0;
              const pct = Math.round(score * 100);
              const isDominant =
                primaryFace !== null && primaryFace.dominantEmotion === key;

              return (
                <div key={key} className="space-y-1.5 min-w-0">
                  <div className="flex items-baseline justify-between gap-1 text-[10px]">
                    <span
                      className={`truncate tracking-[0.07em] uppercase ${
                        isDominant
                          ? 'font-bold text-[#0F2140]'
                          : 'font-semibold text-[#4D678D]'
                      }`}
                    >
                      {meta.shortLabel}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        isDominant ? meta.textClass : 'text-[#5C7499]'
                      }`}
                    >
                      {primaryFace ? `${pct}%` : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 bg-blue-950/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        isDominant ? meta.barClass : 'bg-blue-900/25'
                      }`}
                      style={{
                        width: primaryFace ? `${Math.max(3, pct)}%` : '0%',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
        active
          ? 'bg-blue-700/12 border-blue-700/40 text-blue-900'
          : 'glass-control text-[#4D678D] hover:text-[#0F2140] hover:bg-white'
      }`}
    >
      {icon}
      <span className="hidden 2xl:inline">{label}</span>
    </button>
  );
}
