import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CLASS_PERIODS, SCHOOL_SAMPLES } from './data/studioSamples';
import type {
  AttendanceRecord,
  AttendanceStatus,
  DetectedFace,
  EmotionKey,
  MirrorSettings,
  MirrorSource,
  PendingEnrollmentCapture,
  SidebarTab,
  StudentProfile,
  VisitorAlertEntry,
} from './types/mirror';
import {
  analyzeFrame,
  buildSeededStudents,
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
  clearStoredStudents,
  DEFAULT_SETTINGS,
  loadStoredAttendance,
  loadStoredSettings,
  loadStoredStudents,
  loadStoredVisitors,
  saveStoredAttendance,
  saveStoredSettings,
  saveStoredStudents,
  saveStoredVisitors,
  suggestNextRollNumber,
  triggerFileDownload,
} from './lib/storage';
import {
  getTodayDateKey,
  makeAttendanceKey,
  speakSchoolArrival,
} from './lib/greetings';
import { TopHeader } from './components/TopHeader';
import { MirrorStage } from './components/MirrorStage';
import { InspectorPanel } from './components/InspectorPanel';
import { RosterPanel } from './components/RosterPanel';
import { ActivityLogPanel } from './components/ActivityLogPanel';
import { CalibrationPanel } from './components/CalibrationPanel';
import { EnrollModal } from './components/EnrollModal';

const VISITOR_ALERT_COOLDOWN_MS = 18_000;

export default function App() {
  const [activeTab, setActiveTab] = useState<SidebarTab>('rollcall');
  const [source, setSource] = useState<MirrorSource>('webcam');
  const [activePeriodId, setActivePeriodId] = useState<string>(
    CLASS_PERIODS[0].id
  );
  const [dateKey] = useState<string>(() => getTodayDateKey());
  const [activeSampleId, setActiveSampleId] = useState<string>(
    SCHOOL_SAMPLES[0].id
  );
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [imageVersion, setImageVersion] = useState(0);

  const [modelsReady, setModelsReady] = useState(false);
  const [modelProgress, setModelProgress] = useState<ModelLoadProgress>({
    step: 'PREPARING ATTENDANCE VISION',
    percent: 5,
  });
  const [modelError, setModelError] = useState<string | null>(null);
  const [backendName, setBackendName] = useState('INITIALIZING');

  const [cameraStatus, setCameraStatus] = useState<
    'idle' | 'requesting' | 'active' | 'error'
  >('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [students, setStudents] = useState<StudentProfile[]>(
    () => loadStoredStudents() ?? []
  );
  const [isSeeding, setIsSeeding] = useState(false);
  const [settings, setSettings] = useState<MirrorSettings>(() =>
    loadStoredSettings()
  );
  const [attendanceRecords, setAttendanceRecords] = useState<
    Record<string, AttendanceRecord>
  >(() => loadStoredAttendance());
  const [visitorAlerts, setVisitorAlerts] = useState<VisitorAlertEntry[]>(() =>
    loadStoredVisitors()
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

  const studentsRef = useRef(students);
  const settingsRef = useRef(settings);
  const facesRef = useRef(faces);
  const attendanceRef = useRef(attendanceRecords);
  const activePeriodIdRef = useRef(activePeriodId);
  const trackMemoryRef = useRef<TrackMemory[]>([]);
  const confirmStreakRef = useRef<Map<string, number>>(new Map());
  const lastVisitorAlertRef = useRef<number>(0);
  const lastAnnounceMapRef = useRef<Map<string, number>>(new Map());

  const activePeriod = useMemo(
    () =>
      CLASS_PERIODS.find((p) => p.id === activePeriodId) ?? CLASS_PERIODS[0],
    [activePeriodId]
  );

  const periodRecordsByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const student of students) {
      const key = makeAttendanceKey(dateKey, activePeriodId, student.id);
      const rec = attendanceRecords[key];
      if (rec) map.set(student.id, rec);
    }
    return map;
  }, [students, attendanceRecords, dateKey, activePeriodId]);

  const attendanceStatusMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    for (const [sid, rec] of periodRecordsByStudent.entries()) {
      map.set(sid, rec.status);
    }
    return map;
  }, [periodRecordsByStudent]);

  const { presentCount, lateCount, absentCount, classMoodSummary } =
    useMemo(() => {
      let present = 0;
      let late = 0;
      const moodCounts = new Map<EmotionKey, number>();

      for (const student of students) {
        const rec = periodRecordsByStudent.get(student.id);
        if (rec?.status === 'present') present++;
        else if (rec?.status === 'late') late++;

        if (rec && (rec.status === 'present' || rec.status === 'late') && rec.dominantEmotion) {
          moodCounts.set(
            rec.dominantEmotion,
            (moodCounts.get(rec.dominantEmotion) ?? 0) + 1
          );
        }
      }

      const absent = Math.max(0, students.length - present - late);
      let topMood: { dominant: EmotionKey; count: number } | null = null;
      for (const [emo, count] of moodCounts.entries()) {
        if (!topMood || count > topMood.count) {
          topMood = { dominant: emo, count };
        }
      }

      return {
        presentCount: present,
        lateCount: late,
        absentCount: absent,
        classMoodSummary: topMood,
      };
    }, [students, periodRecordsByStudent]);

  const periodVisitorCount = useMemo(
    () =>
      visitorAlerts.filter(
        (v) => v.dateKey === dateKey && v.periodId === activePeriodId
      ).length,
    [visitorAlerts, dateKey, activePeriodId]
  );

  useEffect(() => {
    studentsRef.current = students;
    if (students.length > 0) {
      saveStoredStudents(students);
    }
  }, [students]);

  useEffect(() => {
    settingsRef.current = settings;
    saveStoredSettings(settings);
  }, [settings]);

  useEffect(() => {
    attendanceRef.current = attendanceRecords;
    saveStoredAttendance(attendanceRecords);
  }, [attendanceRecords]);

  useEffect(() => {
    saveStoredVisitors(visitorAlerts);
  }, [visitorAlerts]);

  useEffect(() => {
    facesRef.current = faces;
  }, [faces]);

  useEffect(() => {
    activePeriodIdRef.current = activePeriodId;
    confirmStreakRef.current.clear();
  }, [activePeriodId]);

  // 1. Load local @vladmandic/face-api weights and seed default demo class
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

        const existing = loadStoredStudents();
        if (!existing || existing.length === 0) {
          setIsSeeding(true);
          const seeded = await buildSeededStudents();
          if (!cancelled && seeded.length > 0) {
            setStudents(seeded);
            saveStoredStudents(seeded);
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

  useEffect(() => {
    return () => {
      if (uploadedImageUrl) {
        URL.revokeObjectURL(uploadedImageUrl);
      }
    };
  }, [uploadedImageUrl]);

  // 2. Webcam lifecycle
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
        'This browser does not expose camera access. Switch to Class Samples or Upload Photo to test roll call.'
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
          ? 'Camera permission was denied. Allow webcam access in browser settings or switch to Class Samples.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No webcam detected on this device. Switch to Class Samples or Upload Photo.'
            : 'Unable to start the classroom webcam feed. Ensure no other app is locking the camera.';
      setCameraStatus('error');
      setCameraError(message);
    }
  }, [stopCamera]);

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

  // Automatic Attendance Marking & Visitor Alert Processing
  const processAttendanceDetections = useCallback(
    (
      detected: DetectedFace[],
      mediaEl: HTMLVideoElement | HTMLImageElement,
      mirrorFlip: boolean,
      isStaticImage: boolean
    ) => {
      const curSettings = settingsRef.current;
      const curPeriodId = activePeriodIdRef.current;
      const requiredFrames = isStaticImage ? 1 : curSettings.autoCheckInFrames;
      const now = Date.now();

      const seenStudentIds = new Set<string>();
      const updates: Record<string, AttendanceRecord> = {};
      let hasNewVisitor = false;
      let visitorEntry: VisitorAlertEntry | null = null;

      for (const face of detected) {
        if (face.isKnown && face.studentId) {
          seenStudentIds.add(face.studentId);
          const streak = (confirmStreakRef.current.get(face.studentId) ?? 0) + 1;
          confirmStreakRef.current.set(face.studentId, streak);

          const key = makeAttendanceKey(dateKey, curPeriodId, face.studentId);
          const existing = attendanceRef.current[key];
          const alreadyCheckedIn =
            existing &&
            (existing.status === 'present' || existing.status === 'late');

          if (!alreadyCheckedIn && streak >= requiredFrames) {
            const nextStatus: AttendanceStatus =
              curSettings.attendanceMode === 'late' ? 'late' : 'present';
            const thumb = cropFaceThumbnail(mediaEl, face.box, mirrorFlip, 112);

            updates[key] = {
              key,
              dateKey,
              periodId: curPeriodId,
              studentId: face.studentId,
              status: nextStatus,
              checkedInAt: now,
              dominantEmotion: face.dominantEmotion,
              emotionScore: face.dominantEmotionScore,
              distance: face.distance,
              method: 'face',
              thumbnailDataUrl: thumb,
            };

            if (curSettings.voiceAnnounce) {
              const lastSpoken =
                lastAnnounceMapRef.current.get(face.studentId) ?? 0;
              if (now - lastSpoken >= curSettings.announceCooldownSec * 1000) {
                lastAnnounceMapRef.current.set(face.studentId, now);
                speakSchoolArrival(face, nextStatus);
              }
            }
          }
        } else {
          // Unregistered visitor alert with cooldown
          if (
            isStaticImage ||
            now - lastVisitorAlertRef.current >= VISITOR_ALERT_COOLDOWN_MS
          ) {
            lastVisitorAlertRef.current = now;
            hasNewVisitor = true;
            visitorEntry = {
              id: `visitor-${now}-${Math.random().toString(36).slice(2, 6)}`,
              timestamp: now,
              dateKey,
              periodId: curPeriodId,
              dominantEmotion: face.dominantEmotion,
              emotionScore: face.dominantEmotionScore,
              distance: face.distance,
              thumbnailDataUrl: cropFaceThumbnail(
                mediaEl,
                face.box,
                mirrorFlip,
                112
              ),
            };

            if (curSettings.voiceAnnounce) {
              const lastSpoken = lastAnnounceMapRef.current.get('visitor') ?? 0;
              if (now - lastSpoken >= curSettings.announceCooldownSec * 1000) {
                lastAnnounceMapRef.current.set('visitor', now);
                speakSchoolArrival(face, 'visitor');
              }
            }
          }
        }
      }

      // Reset frame streaks for students no longer visible
      for (const sid of Array.from(confirmStreakRef.current.keys())) {
        if (!seenStudentIds.has(sid)) {
          confirmStreakRef.current.delete(sid);
        }
      }

      if (Object.keys(updates).length > 0) {
        setAttendanceRecords((prev) => ({ ...prev, ...updates }));
      }
      if (hasNewVisitor && visitorEntry) {
        const created = visitorEntry;
        setVisitorAlerts((prev) => [created, ...prev].slice(0, 60));
      }
    },
    [dateKey]
  );

  // Redraw HUD overlay with current media geometry + attendance statuses
  const drawCurrentOverlay = useCallback(
    (detected: DetectedFace[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (source === 'webcam') {
        const video = videoRef.current;
        renderMirrorOverlay(
          canvas,
          detected,
          video?.videoWidth ?? 0,
          video?.videoHeight ?? 0,
          'cover',
          settingsRef.current,
          settingsRef.current.isMirrored,
          attendanceStatusMap
        );
      } else {
        const img = imageRef.current;
        renderMirrorOverlay(
          canvas,
          detected,
          img?.naturalWidth ?? 0,
          img?.naturalHeight ?? 0,
          'contain',
          settingsRef.current,
          false,
          attendanceStatusMap
        );
      }
    },
    [source, attendanceStatusMap]
  );

  useEffect(() => {
    drawCurrentOverlay(faces);
  }, [faces, settings, drawCurrentOverlay, isFullscreen, attendanceStatusMap]);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      drawCurrentOverlay(facesRef.current);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [drawCurrentOverlay]);

  // 3. Live Webcam Inference Loop
  useEffect(() => {
    if (!modelsReady || source !== 'webcam' || cameraStatus !== 'active') {
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    trackMemoryRef.current = [];
    confirmStreakRef.current.clear();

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
            studentsRef.current,
            settingsRef.current,
            trackMemoryRef.current
          );
          if (cancelled) return;
          trackMemoryRef.current = nextTracks;
          setFaces(result.faces);
          setInferenceMs(result.inferenceMs);
          processAttendanceDetections(
            result.faces,
            video,
            settingsRef.current.isMirrored,
            false
          );
        } catch {
          // Skip transient decode errors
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
  }, [modelsReady, source, cameraStatus, processAttendanceDetections]);

  // 4. Static Image (Class Samples / Uploaded Photo) Inference Trigger
  useEffect(() => {
    if (!modelsReady || source === 'webcam') return;
    const img = imageRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) {
      setFaces([]);
      return;
    }

    let cancelled = false;
    trackMemoryRef.current = [];

    const runOnce = async () => {
      try {
        const { result } = await analyzeFrame(img, students, settings, []);
        if (cancelled) return;
        setFaces(result.faces);
        setInferenceMs(result.inferenceMs);
        processAttendanceDetections(result.faces, img, false, true);
      } catch {
        if (!cancelled) {
          setFaces([]);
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
    students,
    settings,
    activePeriodId,
    processAttendanceDetections,
  ]);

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
    confirmStreakRef.current.clear();
    lastVisitorAlertRef.current = 0;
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
        'NO ACTIVE CAMERA OR PHOTO FEED. ENABLE WEBCAM OR PICK A CLASS SAMPLE FIRST.'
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

  const handleSaveStudent = useCallback(
    (payload: {
      name: string;
      rollNumber: string;
      gradeSection: string;
      homeroomNote: string;
      captures: PendingEnrollmentCapture[];
    }) => {
      const newStudent: StudentProfile = {
        id: `student-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        rollNumber: payload.rollNumber,
        name: payload.name,
        gradeSection: payload.gradeSection,
        homeroomNote: payload.homeroomNote,
        avatarDataUrl: payload.captures[0]?.thumbnailDataUrl ?? '',
        descriptors: payload.captures.map((c) => c.descriptor),
        enrolledAt: Date.now(),
      };
      setStudents((prev) => [...prev, newStudent]);
      lastVisitorAlertRef.current = 0;
    },
    []
  );

  const handleAddLiveSampleToStudent = useCallback(
    async (studentId: string) => {
      const capture = await handleCaptureFromMirror();
      setStudents((prev) =>
        prev.map((s) =>
          s.id === studentId
            ? {
                ...s,
                descriptors: [...s.descriptors, capture.descriptor].slice(-8),
                avatarDataUrl: s.avatarDataUrl || capture.thumbnailDataUrl,
              }
            : s
        )
      );
    },
    [handleCaptureFromMirror]
  );

  const handleRemoveStudent = useCallback((studentId: string) => {
    setStudents((prev) => {
      const next = prev.filter((s) => s.id !== studentId);
      if (next.length === 0) {
        clearStoredStudents();
      } else {
        saveStoredStudents(next);
      }
      return next;
    });
  }, []);

  const handleImportStudents = useCallback((imported: StudentProfile[]) => {
    setStudents((prev) => {
      const map = new Map(prev.map((s) => [s.rollNumber.toLowerCase(), s]));
      for (const item of imported) {
        map.set(item.rollNumber.toLowerCase(), item);
      }
      const merged = Array.from(map.values());
      saveStoredStudents(merged);
      return merged;
    });
  }, []);

  const handleResetDemoClass = useCallback(async () => {
    setIsSeeding(true);
    try {
      const seeded = await buildSeededStudents();
      setStudents(seeded);
      saveStoredStudents(seeded);
    } finally {
      setIsSeeding(false);
    }
  }, []);

  const handleManualMark = useCallback(
    (studentId: string, status: AttendanceStatus) => {
      const key = makeAttendanceKey(dateKey, activePeriodId, studentId);
      setAttendanceRecords((prev) => {
        if (status === 'absent') {
          const next = { ...prev };
          delete next[key];
          return next;
        }
        const existing = prev[key];
        return {
          ...prev,
          [key]: {
            key,
            dateKey,
            periodId: activePeriodId,
            studentId,
            status,
            checkedInAt: existing?.checkedInAt ?? Date.now(),
            dominantEmotion: existing?.dominantEmotion ?? null,
            emotionScore: existing?.emotionScore ?? null,
            distance: existing?.distance ?? null,
            method: 'manual',
            thumbnailDataUrl: existing?.thumbnailDataUrl ?? '',
          },
        };
      });
    },
    [dateKey, activePeriodId]
  );

  const handleResetPeriod = useCallback(() => {
    const prefix = `${dateKey}::${activePeriodId}::`;
    confirmStreakRef.current.clear();
    setAttendanceRecords((prev) => {
      const next: Record<string, AttendanceRecord> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
  }, [dateKey, activePeriodId]);

  const handleClearVisitors = useCallback(() => {
    setVisitorAlerts((prev) =>
      prev.filter(
        (v) => !(v.dateKey === dateKey && v.periodId === activePeriodId)
      )
    );
  }, [dateKey, activePeriodId]);

  const handleTakeSnapshot = useCallback(async () => {
    const { el, mirror } = getActiveMediaElement();
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    const fit = source === 'webcam' ? 'cover' : 'contain';
    const blob = await exportCompositeSnapshot(el, canvas, fit, mirror);
    if (!blob) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    triggerFileDownload(blob, `school-attendance-${stamp}.png`);
    setSnapshotFeedback('SNAPSHOT SAVED');
    window.setTimeout(() => setSnapshotFeedback(null), 2200);
  }, [getActiveMediaElement, source]);

  const canCaptureLive =
    modelsReady &&
    ((source === 'webcam' && cameraStatus === 'active') ||
      (source === 'samples' && Boolean(activeSampleId)) ||
      (source === 'upload' && Boolean(uploadedImageUrl)));

  const suggestedRoll = useMemo(
    () => suggestNextRollNumber(students),
    [students]
  );

  return (
    <div className="min-h-screen flex flex-col campus-backdrop text-[#0F2140] relative">
      {/* Subtle architectural collegiate notebook grid behind frosted glass */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 campus-grid-overlay z-0"
      />

      <div className="relative z-10 flex flex-col min-h-screen">
        <TopHeader
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenEnroll={handleOpenEnrollModal}
        />

        {/* Asymmetric Frosted-Glass Split Console */}
        <main className="flex-1 flex flex-col lg:flex-row gap-4 p-4 lg:p-5 min-h-0 lg:h-[calc(100vh-4rem)]">
          <MirrorStage
            source={source}
            onChangeSource={handleChangeSource}
            periods={CLASS_PERIODS}
            activePeriodId={activePeriodId}
            onChangePeriod={setActivePeriodId}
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
            samples={SCHOOL_SAMPLES}
            activeSampleId={activeSampleId}
            onSelectSample={(id) => {
              setActiveSampleId(id);
              setImageVersion((v) => v + 1);
            }}
            uploadedImageUrl={uploadedImageUrl}
            onUploadTestPhoto={handleUploadTestPhoto}
            onImageLoaded={() => setImageVersion((v) => v + 1)}
            faces={faces}
            periodRecordsByStudent={periodRecordsByStudent}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            isFullscreen={isFullscreen}
            onToggleFullscreen={() => setIsFullscreen((f) => !f)}
            onTakeSnapshot={() => void handleTakeSnapshot()}
            onEnrollUnknownFace={handleEnrollUnknownFace}
            snapshotFeedback={snapshotFeedback}
          />

          {/* Right Frosted-Glass School Console */}
          {!isFullscreen && (
            <aside className="w-full lg:w-[400px] xl:w-[430px] shrink-0 glass-pane rounded-2xl flex flex-col min-h-[440px] lg:min-h-0 overflow-hidden">
              {/* Mobile / Tablet Panel Switcher */}
              <div className="flex md:hidden border-b border-white/80 px-3 py-2 gap-1 bg-white/35">
                {(
                  [
                    { id: 'rollcall', label: 'ROLL CALL' },
                    { id: 'sheet', label: 'SHEET' },
                    { id: 'students', label: 'STUDENTS' },
                    { id: 'calibration', label: 'TUNE' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 py-2 text-[10px] font-bold tracking-[0.08em] uppercase rounded-lg transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-[#1D4ED8] text-white'
                        : 'text-[#365077] hover:text-[#0F2140]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                {activeTab === 'rollcall' && (
                  <InspectorPanel
                    faces={faces}
                    settings={settings}
                    activePeriod={activePeriod}
                    dateKey={dateKey}
                    totalStudents={students.length}
                    presentCount={presentCount}
                    lateCount={lateCount}
                    absentCount={absentCount}
                    visitorCount={periodVisitorCount}
                    periodRecordsByStudent={periodRecordsByStudent}
                    classMoodSummary={classMoodSummary}
                    inferenceMs={inferenceMs}
                    onUpdateSettings={handleUpdateSettings}
                    onEnrollUnknownFace={handleEnrollUnknownFace}
                    onOpenEnrollModal={handleOpenEnrollModal}
                    onOpenSheet={() => setActiveTab('sheet')}
                  />
                )}

                {activeTab === 'sheet' && (
                  <ActivityLogPanel
                    students={students}
                    attendanceRecords={attendanceRecords}
                    visitorAlerts={visitorAlerts}
                    activePeriod={activePeriod}
                    dateKey={dateKey}
                    onManualMark={handleManualMark}
                    onResetPeriod={handleResetPeriod}
                    onClearVisitors={handleClearVisitors}
                  />
                )}

                {activeTab === 'students' && (
                  <RosterPanel
                    students={students}
                    canCaptureLive={canCaptureLive}
                    isSeeding={isSeeding}
                    onOpenEnroll={handleOpenEnrollModal}
                    onAddLiveSample={handleAddLiveSampleToStudent}
                    onRemoveStudent={handleRemoveStudent}
                    onImportStudents={handleImportStudents}
                    onResetDemoClass={handleResetDemoClass}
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
      </div>

      <EnrollModal
        isOpen={enrollModalOpen}
        suggestedRollNumber={suggestedRoll}
        initialCapture={initialEnrollCapture}
        canCaptureFromMirror={canCaptureLive}
        onCaptureFromMirror={handleCaptureFromMirror}
        onSaveStudent={handleSaveStudent}
        onClose={() => setEnrollModalOpen(false)}
      />
    </div>
  );
}
