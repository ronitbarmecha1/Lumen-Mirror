import { useCallback, useEffect, useRef, useState } from 'react';
import { STUDIO_SAMPLES } from './data/studioSamples';
import type {
  DetectedFace,
  MirrorSettings,
  MirrorSource,
  PendingEnrollmentCapture,
  SidebarTab,
  SightingLogEntry,
  TeamMember,
} from './types/mirror';
import {
  analyzeFrame,
  buildSeededTeamMembers,
  cropFaceThumbnail,
  extractEnrollmentCaptureFromSource,
  initFaceModels,
  type ModelLoadProgress,
  type TrackMemory,
} from './lib/faceEngine';
import {
  exportCompositeSnapshot,
  renderMirrorOverlay,
} from './lib/overlayRenderer';
import {
  clearStoredRoster,
  DEFAULT_SETTINGS,
  loadStoredRoster,
  loadStoredSettings,
  loadStoredSightings,
  saveStoredRoster,
  saveStoredSettings,
  saveStoredSightings,
  triggerFileDownload,
} from './lib/storage';
import { speakArrival } from './lib/greetings';
import { TopHeader } from './components/TopHeader';
import { MirrorStage } from './components/MirrorStage';
import { InspectorPanel } from './components/InspectorPanel';
import { RosterPanel } from './components/RosterPanel';
import { ActivityLogPanel } from './components/ActivityLogPanel';
import { CalibrationPanel } from './components/CalibrationPanel';
import { EnrollModal } from './components/EnrollModal';

const SIGHTING_COOLDOWN_MS = 15_000;

export default function App() {
  const [activeTab, setActiveTab] = useState<SidebarTab>('inspector');
  const [source, setSource] = useState<MirrorSource>('webcam');
  const [activeSampleId, setActiveSampleId] = useState<string>(
    STUDIO_SAMPLES[0].id
  );
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [imageVersion, setImageVersion] = useState(0);

  const [modelsReady, setModelsReady] = useState(false);
  const [modelProgress, setModelProgress] = useState<ModelLoadProgress>({
    step: 'Preparing neural vision models',
    percent: 5,
  });
  const [modelError, setModelError] = useState<string | null>(null);
  const [backendName, setBackendName] = useState('initializing');

  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'requesting' | 'active' | 'error'
  >('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [roster, setRoster] = useState<TeamMember[]>(
    () => loadStoredRoster() ?? []
  );
  const [isSeeding, setIsSeeding] = useState(false);
  const [settings, setSettings] = useState<MirrorSettings>(() =>
    loadStoredSettings()
  );
  const [sightings, setSightings] = useState<SightingLogEntry[]>(() =>
    loadStoredSightings()
  );

  const [faces, setFaces] = useState<DetectedFace[]>([]);
  const [inferenceMs, setInferenceMs] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [snapshotFeedback, setSnapshotFeedback] = useState<string | null>(null);

  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [initialEnrollCapture, setInitialEnrollCapture] =
    useState<PendingEnrollmentCapture | null>(null);

  // Refs for DOM elements & non-reactive real-time loop access
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const rosterRef = useRef(roster);
  const settingsRef = useRef(settings);
  const facesRef = useRef(faces);
  const trackMemoryRef = useRef<TrackMemory[]>([]);
  const lastSightingMapRef = useRef<Map<string, number>>(new Map());
  const lastAnnounceMapRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    rosterRef.current = roster;
    if (roster.length > 0) {
      saveStoredRoster(roster);
    }
  }, [roster]);

  useEffect(() => {
    settingsRef.current = settings;
    saveStoredSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveStoredSightings(sightings);
  }, [sightings]);

  useEffect(() => {
    facesRef.current = faces;
  }, [faces]);

  // 1. Load local @vladmandic/face-api models and seed default team roster if none stored
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const backend = await initFaceModels((progress) => {
          if (!cancelled) setModelProgress(progress);
        });
        if (cancelled) return;
        setBackendName(backend);
        setModelsReady(true);

        const existing = loadStoredRoster();
        if (!existing || existing.length === 0) {
          setIsSeeding(true);
          const seeded = await buildSeededTeamMembers();
          if (!cancelled && seeded.length > 0) {
            setRoster(seeded);
            saveStoredRoster(seeded);
          }
          if (!cancelled) setIsSeeding(false);
        }
      } catch (err) {
        if (!cancelled) {
          setModelError(
            err instanceof Error
              ? err.message
              : 'Could not initialize face recognition models.'
          );
        }
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  // Clean up object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (uploadedImageUrl) {
        URL.revokeObjectURL(uploadedImageUrl);
      }
    };
  }, [uploadedImageUrl]);

  // 2. Webcam stream lifecycle management
  const stopCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStatus('idle');
  }, []);

  const startCamera = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('error');
      setCameraError(
        'This browser does not expose camera access. Switch to Studio Samples or Upload Photo to test recognition.'
      );
      return;
    }

    stopCamera();
    setCameraStatus('requesting');
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      mediaStreamRef.current = stream;
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play();
      }
      setCameraStatus('active');
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow webcam access in your browser settings or use Studio Samples.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No webcam was detected on this device. Switch to Studio Samples or Upload Photo.'
            : 'Unable to start the webcam feed. Check that no other app is locking the camera.';
      setCameraStatus('error');
      setCameraError(message);
    }
  }, [stopCamera]);

  // Auto-request webcam once models are ready when in webcam mode; stop when leaving webcam mode
  useEffect(() => {
    if (!modelsReady) return;
    if (source === 'webcam') {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      if (source === 'webcam') {
        stopCamera();
      }
    };
  }, [modelsReady, source, startCamera, stopCamera]);

  // Record sightings + trigger optional voice greetings with per-identity cooldown
  const processArrivals = useCallback(
    (
      detected: DetectedFace[],
      mediaEl: HTMLVideoElement | HTMLImageElement,
      mirrorFlip: boolean
    ) => {
      if (detected.length === 0) return;
      const now = Date.now();
      const newEntries: SightingLogEntry[] = [];
      const curSettings = settingsRef.current;

      for (const face of detected) {
        const key = face.isKnown && face.memberId ? face.memberId : 'unknown';
        const lastSeen = lastSightingMapRef.current.get(key) ?? 0;

        if (now - lastSeen >= SIGHTING_COOLDOWN_MS) {
          lastSightingMapRef.current.set(key, now);
          const thumb = cropFaceThumbnail(mediaEl, face.box, mirrorFlip, 112);
          newEntries.push({
            id: `sight-${now}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: now,
            label: face.label,
            role: face.role,
            isKnown: face.isKnown,
            memberId: face.memberId,
            dominantEmotion: face.dominantEmotion,
            emotionScore: face.dominantEmotionScore,
            distance: face.distance,
            thumbnailDataUrl: thumb,
          });
        }

        if (curSettings.voiceAnnounce) {
          const lastSpoken = lastAnnounceMapRef.current.get(key) ?? 0;
          if (now - lastSpoken >= curSettings.announceCooldownSec * 1000) {
            lastAnnounceMapRef.current.set(key, now);
            speakArrival(face);
          }
        }
      }

      if (newEntries.length > 0) {
        setSightings((prev) => [...newEntries, ...prev].slice(0, 60));
      }
    },
    []
  );

  // Helper to redraw HUD canvas cleanly with current media dimensions
  const drawCurrentOverlay = useCallback(
    (detected: DetectedFace[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (source === 'webcam') {
        const video = videoRef.current;
        const w = video?.videoWidth ?? 0;
        const h = video?.videoHeight ?? 0;
        renderMirrorOverlay(
          canvas,
          detected,
          w,
          h,
          'cover',
          settingsRef.current,
          settingsRef.current.isMirrored
        );
      } else {
        const img = imageRef.current;
        const w = img?.naturalWidth ?? 0;
        const h = img?.naturalHeight ?? 0;
        renderMirrorOverlay(
          canvas,
          detected,
          w,
          h,
          'contain',
          settingsRef.current,
          false
        );
      }
    },
    [source]
  );

  // Re-draw overlay cleanly on viewport resize or display toggle changes
  useEffect(() => {
    drawCurrentOverlay(faces);
  }, [faces, settings, drawCurrentOverlay, isFullscreen]);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      drawCurrentOverlay(facesRef.current);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [drawCurrentOverlay]);

  // 3. Real-time Webcam Inference Loop (non-overlapping async loop)
  useEffect(() => {
    if (!modelsReady || source !== 'webcam' || cameraStatus !== 'active') {
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    trackMemoryRef.current = [];

    const runTick = async () => {
      if (cancelled) return;
      const video = videoRef.current;
      if (
        video &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        try {
          const { result, nextTracks } = await analyzeFrame(
            video,
            rosterRef.current,
            settingsRef.current,
            trackMemoryRef.current
          );
          if (cancelled) return;
          trackMemoryRef.current = nextTracks;
          setFaces(result.faces);
          setInferenceMs(result.inferenceMs);
          drawCurrentOverlay(result.faces);
          processArrivals(
            result.faces,
            video,
            settingsRef.current.isMirrored
          );
        } catch {
          // Skip transient frame decode errors
        }
      }

      if (!cancelled) {
        timerId = window.setTimeout(() => {
          void runTick();
        }, 45);
      }
    };

    void runTick();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    modelsReady,
    source,
    cameraStatus,
    drawCurrentOverlay,
    processArrivals,
  ]);

  // 4. Static Image (Studio Samples / Uploaded Photo) Inference Trigger
  useEffect(() => {
    if (!modelsReady || source === 'webcam') return;
    const img = imageRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) {
      setFaces([]);
      drawCurrentOverlay([]);
      return;
    }

    let cancelled = false;
    trackMemoryRef.current = [];

    const runOnce = async () => {
      try {
        const { result } = await analyzeFrame(
          img,
          roster,
          settings,
          []
        );
        if (cancelled) return;
        setFaces(result.faces);
        setInferenceMs(result.inferenceMs);
        drawCurrentOverlay(result.faces);
        processArrivals(result.faces, img, false);
      } catch {
        if (!cancelled) {
          setFaces([]);
          drawCurrentOverlay([]);
        }
      }
    };

    void runOnce();
    return () => {
      cancelled = true;
    };
  }, [
    modelsReady,
    source,
    activeSampleId,
    uploadedImageUrl,
    imageVersion,
    roster,
    settings,
    drawCurrentOverlay,
    processArrivals,
  ]);

  // Escape exits fullscreen kiosk mode
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Handlers
  const handleUpdateSettings = useCallback(
    (patch: Partial<MirrorSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleChangeSource = useCallback((nextSource: MirrorSource) => {
    setFaces([]);
    setInferenceMs(null);
    lastSightingMapRef.current.clear();
    setSource(nextSource);
  }, []);

  const handleUploadTestPhoto = useCallback((file: File) => {
    const nextUrl = URL.createObjectURL(file);
    setUploadedImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setSource('upload');
    setImageVersion((v) => v + 1);
  }, []);

  const getActiveMediaElement = useCallback((): {
    el: HTMLVideoElement | HTMLImageElement | null;
    mirror: boolean;
  } => {
    if (source === 'webcam') {
      const video = videoRef.current;
      if (video && cameraStatus === 'active' && video.videoWidth > 0) {
        return { el: video, mirror: settingsRef.current.isMirrored };
      }
      return { el: null, mirror: false };
    }
    const img = imageRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      return { el: img, mirror: false };
    }
    return { el: null, mirror: false };
  }, [source, cameraStatus]);

  const handleCaptureFromMirror = useCallback(async () => {
    const { el, mirror } = getActiveMediaElement();
    if (!el) {
      throw new Error(
        'No active mirror feed. Enable the webcam or select a photo first.'
      );
    }
    return extractEnrollmentCaptureFromSource(el, mirror);
  }, [getActiveMediaElement]);

  const handleEnrollUnknownFace = useCallback(
    (face: DetectedFace) => {
      const { el, mirror } = getActiveMediaElement();
      const thumb = el ? cropFaceThumbnail(el, face.box, mirror, 180) : '';
      setInitialEnrollCapture({
        descriptor: Array.from(face.descriptor),
        thumbnailDataUrl: thumb,
        detectedEmotion: face.dominantEmotion,
      });
      setEnrollModalOpen(true);
    },
    [getActiveMediaElement]
  );

  const handleOpenEnrollModal = useCallback(() => {
    setInitialEnrollCapture(null);
    setEnrollModalOpen(true);
  }, []);

  const handleSaveMember = useCallback(
    (payload: {
      name: string;
      role: string;
      greeting: string;
      captures: PendingEnrollmentCapture[];
    }) => {
      const newMember: TeamMember = {
        id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: payload.name,
        role: payload.role,
        greeting: payload.greeting,
        avatarDataUrl: payload.captures[0]?.thumbnailDataUrl ?? '',
        descriptors: payload.captures.map((c) => c.descriptor),
        enrolledAt: Date.now(),
      };
      setRoster((prev) => [newMember, ...prev]);
      lastSightingMapRef.current.delete('unknown');
    },
    []
  );

  const handleAddLiveSampleToMember = useCallback(
    async (memberId: string) => {
      const capture = await handleCaptureFromMirror();
      setRoster((prev) =>
        prev.map((m) =>
          m.id === memberId
            ? {
                ...m,
                descriptors: [...m.descriptors, capture.descriptor].slice(-8),
                avatarDataUrl: m.avatarDataUrl || capture.thumbnailDataUrl,
              }
            : m
        )
      );
    },
    [handleCaptureFromMirror]
  );

  const handleRemoveMember = useCallback((memberId: string) => {
    setRoster((prev) => {
      const next = prev.filter((m) => m.id !== memberId);
      if (next.length === 0) {
        clearStoredRoster();
      } else {
        saveStoredRoster(next);
      }
      return next;
    });
  }, []);

  const handleImportRoster = useCallback((imported: TeamMember[]) => {
    setRoster((prev) => {
      const existingByName = new Map(
        prev.map((m) => [m.name.toLowerCase(), m])
      );
      for (const item of imported) {
        existingByName.set(item.name.toLowerCase(), item);
      }
      const merged = Array.from(existingByName.values());
      saveStoredRoster(merged);
      return merged;
    });
  }, []);

  const handleResetDefaultTeam = useCallback(async () => {
    setIsSeeding(true);
    try {
      const seeded = await buildSeededTeamMembers();
      setRoster(seeded);
      saveStoredRoster(seeded);
    } finally {
      setIsSeeding(false);
    }
  }, []);

  const handleTakeSnapshot = useCallback(async () => {
    const { el, mirror } = getActiveMediaElement();
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    const fit = source === 'webcam' ? 'cover' : 'contain';
    const blob = await exportCompositeSnapshot(el, canvas, fit, mirror);
    if (!blob) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    triggerFileDownload(blob, `lumen-mirror-${stamp}.png`);
    setSnapshotFeedback('Snapshot saved');
    window.setTimeout(() => setSnapshotFeedback(null), 2200);
  }, [getActiveMediaElement, source]);

  const canCaptureLive =
    modelsReady &&
    ((source === 'webcam' && cameraStatus === 'active') ||
      (source === 'samples' && Boolean(activeSampleId)) ||
      (source === 'upload' && Boolean(uploadedImageUrl)));

  return (
    <div className="min-h-screen flex flex-col bg-[#07090E] text-slate-100">
      <TopHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenEnroll={handleOpenEnrollModal}
      />

      {/* Asymmetric Split Console: Dominant Mirror Stage + Right Inspection Column */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0 lg:h-[calc(100vh-3.5rem)]">
        <MirrorStage
          source={source}
          onChangeSource={handleChangeSource}
          modelsReady={modelsReady}
          modelProgress={modelProgress}
          modelError={modelError}
          cameraStatus={cameraStatus}
          cameraError={cameraError}
          onStartCamera={() => void startCamera()}
          videoRef={videoRef}
          imageRef={imageRef}
          canvasRef={canvasRef}
          stageContainerRef={stageContainerRef}
          samples={STUDIO_SAMPLES}
          activeSampleId={activeSampleId}
          onSelectSample={(id) => {
            setActiveSampleId(id);
            setImageVersion((v) => v + 1);
          }}
          uploadedImageUrl={uploadedImageUrl}
          onUploadTestPhoto={handleUploadTestPhoto}
          onImageLoaded={() => setImageVersion((v) => v + 1)}
          faces={faces}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((f) => !f)}
          onTakeSnapshot={() => void handleTakeSnapshot()}
          onEnrollUnknownFace={handleEnrollUnknownFace}
          snapshotFeedback={snapshotFeedback}
        />

        {/* Right Inspection & Management Column */}
        {!isFullscreen && (
          <aside className="w-full lg:w-[390px] xl:w-[420px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800/90 bg-[#0A0E16] flex flex-col min-h-[420px] lg:min-h-0">
            {/* Compact Mobile / Tablet Panel Tabs (hidden on desktop since TopHeader nav controls them) */}
            <div className="flex md:hidden border-b border-slate-800/90 px-3 py-2 gap-1 bg-[#07090E]">
              {(
                [
                  { id: 'inspector', label: 'Inspector' },
                  { id: 'roster', label: 'Roster' },
                  { id: 'log', label: 'Activity' },
                  { id: 'calibration', label: 'Calibrate' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-slate-800 text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              {activeTab === 'inspector' && (
                <InspectorPanel
                  faces={faces}
                  settings={settings}
                  rosterCount={roster.length}
                  inferenceMs={inferenceMs}
                  onUpdateSettings={handleUpdateSettings}
                  onEnrollUnknownFace={handleEnrollUnknownFace}
                  onOpenEnrollModal={handleOpenEnrollModal}
                />
              )}

              {activeTab === 'roster' && (
                <RosterPanel
                  roster={roster}
                  canCaptureLive={canCaptureLive}
                  isSeeding={isSeeding}
                  onOpenEnroll={handleOpenEnrollModal}
                  onAddLiveSample={handleAddLiveSampleToMember}
                  onRemoveMember={handleRemoveMember}
                  onImportRoster={handleImportRoster}
                  onResetDefaultTeam={handleResetDefaultTeam}
                />
              )}

              {activeTab === 'log' && (
                <ActivityLogPanel
                  entries={sightings}
                  onClearLog={() => setSightings([])}
                />
              )}

              {activeTab === 'calibration' && (
                <CalibrationPanel
                  settings={settings}
                  backendName={backendName}
                  inferenceMs={inferenceMs}
                  onUpdateSettings={handleUpdateSettings}
                  onResetSettings={() => setSettings(DEFAULT_SETTINGS)}
                />
              )}
            </div>
          </aside>
        )}
      </main>

      <EnrollModal
        isOpen={enrollModalOpen}
        initialCapture={initialEnrollCapture}
        canCaptureFromMirror={canCaptureLive}
        onCaptureFromMirror={handleCaptureFromMirror}
        onSaveMember={handleSaveMember}
        onClose={() => setEnrollModalOpen(false)}
      />
    </div>
  );
}
