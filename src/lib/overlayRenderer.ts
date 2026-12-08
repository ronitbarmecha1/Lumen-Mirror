import type {
  AttendanceStatus,
  DetectedFace,
  MirrorSettings,
} from '../types/mirror';
import { EMOTION_META } from './greetings';

export interface MediaProjection {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  renderedW: number;
  renderedH: number;
}

export function computeMediaProjection(
  containerW: number,
  containerH: number,
  mediaW: number,
  mediaH: number,
  fit: 'contain' | 'cover'
): MediaProjection {
  if (!mediaW || !mediaH || !containerW || !containerH) {
    return {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      renderedW: containerW,
      renderedH: containerH,
    };
  }

  const containerRatio = containerW / containerH;
  const mediaRatio = mediaW / mediaH;

  let renderedW = containerW;
  let renderedH = containerH;

  if (fit === 'contain') {
    if (mediaRatio > containerRatio) {
      renderedW = containerW;
      renderedH = containerW / mediaRatio;
    } else {
      renderedH = containerH;
      renderedW = containerH * mediaRatio;
    }
  } else {
    if (mediaRatio > containerRatio) {
      renderedH = containerH;
      renderedW = containerH * mediaRatio;
    } else {
      renderedW = containerW;
      renderedH = containerW / mediaRatio;
    }
  }

  const offsetX = (containerW - renderedW) / 2;
  const offsetY = (containerH - renderedH) / 2;

  return {
    scaleX: renderedW / mediaW,
    scaleY: renderedH / mediaH,
    offsetX,
    offsetY,
    renderedW,
    renderedH,
  };
}

const LANDMARK_CHAINS: Array<{ indices: number[]; closed?: boolean }> = [
  { indices: range(0, 16) },
  { indices: range(17, 21) },
  { indices: range(22, 26) },
  { indices: range(27, 30) },
  { indices: range(31, 35) },
  { indices: range(36, 41), closed: true },
  { indices: range(42, 47), closed: true },
  { indices: range(48, 59), closed: true },
  { indices: range(60, 67), closed: true },
];

function range(start: number, end: number): number[] {
  const out: number[] = [];
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderMirrorOverlay(
  canvas: HTMLCanvasElement,
  faces: DetectedFace[],
  mediaW: number,
  mediaH: number,
  fit: 'contain' | 'cover',
  settings: MirrorSettings,
  mirrorX: boolean,
  attendanceStatusByStudent?: Map<string, AttendanceStatus>
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const displayW = canvas.clientWidth;
  const displayH = canvas.clientHeight;
  if (!displayW || !displayH) return;

  const targetW = Math.round(displayW * dpr);
  const targetH = Math.round(displayH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, displayW, displayH);

  if (faces.length === 0 || !mediaW || !mediaH) {
    ctx.restore();
    return;
  }

  const proj = computeMediaProjection(displayW, displayH, mediaW, mediaH, fit);
  const mapX = (rawX: number) => {
    const projected = proj.offsetX + rawX * proj.scaleX;
    return mirrorX ? displayW - projected : projected;
  };
  const mapY = (rawY: number) => proj.offsetY + rawY * proj.scaleY;

  for (const face of faces) {
    const attendanceStatus =
      face.isKnown && face.studentId
        ? attendanceStatusByStudent?.get(face.studentId)
        : undefined;

    const accent = !face.isKnown
      ? '#F59E0B'
      : attendanceStatus === 'late'
        ? '#F59E0B'
        : attendanceStatus === 'present'
          ? '#10B981'
          : '#38BDF8';

    const accentSoft = !face.isKnown
      ? 'rgba(245, 158, 11, 0.34)'
      : attendanceStatus === 'late'
        ? 'rgba(245, 158, 11, 0.34)'
        : attendanceStatus === 'present'
          ? 'rgba(16, 185, 129, 0.34)'
          : 'rgba(56, 189, 248, 0.34)';

    const rawLeft = proj.offsetX + face.box.x * proj.scaleX;
    const rawW = face.box.width * proj.scaleX;
    const x = mirrorX ? displayW - (rawLeft + rawW) : rawLeft;
    const y = mapY(face.box.y);
    const w = rawW;
    const h = face.box.height * proj.scaleY;

    // 1. Optional 68-point facial landmark geometry
    if (settings.showLandmarks && face.landmarks.length >= 68) {
      ctx.save();
      ctx.strokeStyle =
        !face.isKnown || attendanceStatus === 'late'
          ? 'rgba(252, 211, 77, 0.55)'
          : 'rgba(110, 231, 183, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      for (const chain of LANDMARK_CHAINS) {
        ctx.beginPath();
        chain.indices.forEach((idx, step) => {
          const pt = face.landmarks[idx];
          const px = mapX(pt.x);
          const py = mapY(pt.y);
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        if (chain.closed) ctx.closePath();
        ctx.stroke();
      }

      ctx.fillStyle =
        !face.isKnown || attendanceStatus === 'late'
          ? 'rgba(253, 224, 71, 0.82)'
          : 'rgba(167, 243, 208, 0.85)';
      for (const pt of face.landmarks) {
        ctx.beginPath();
        ctx.arc(mapX(pt.x), mapY(pt.y), 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Optical corner brackets + frosted school attendance nameplate
    if (settings.showFrame) {
      const cornerLen = Math.max(16, Math.min(30, Math.min(w, h) * 0.18));

      ctx.save();
      ctx.strokeStyle = accentSoft;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, w, h);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x, y + cornerLen);
      ctx.lineTo(x, y);
      ctx.lineTo(x + cornerLen, y);
      ctx.moveTo(x + w - cornerLen, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + cornerLen);
      ctx.moveTo(x + w, y + h - cornerLen);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w - cornerLen, y + h);
      ctx.moveTo(x + cornerLen, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h - cornerLen);
      ctx.stroke();
      ctx.restore();

      const primaryText = face.isKnown
        ? `${face.label.toUpperCase()}${
            face.rollNumber ? ` · ${face.rollNumber}` : ''
          }`
        : 'UNKNOWN VISITOR';

      const statusLabel = !face.isKnown
        ? 'NOT ENROLLED'
        : attendanceStatus === 'present'
          ? 'PRESENT'
          : attendanceStatus === 'late'
            ? 'LATE'
            : 'VERIFYING';

      const emotionMeta = EMOTION_META[face.dominantEmotion];
      const emotionPct = Math.round(face.dominantEmotionScore * 100);
      const secondaryParts: string[] = [statusLabel];

      if (settings.showEmotions) {
        secondaryParts.push(`${emotionMeta.label} ${emotionPct}%`);
      }
      if (face.isKnown) {
        secondaryParts.push(`${face.confidence}% MATCH`);
      }
      const secondaryText = secondaryParts.join(' · ');

      ctx.save();
      const titleFont =
        '700 13px "Century Gothic", "CenturyGothic", "Didact Gothic", "Jost", sans-serif';
      const metaFont = '600 10.5px "IBM Plex Mono", monospace';
      ctx.font = titleFont;
      const primaryW = ctx.measureText(primaryText).width;
      ctx.font = metaFont;
      const secondaryW = ctx.measureText(secondaryText).width;

      const padX = 12;
      const padY = 8;
      const tagW = Math.max(primaryW, secondaryW) + padX * 2;
      const tagH = 44;

      let tagX = x;
      if (tagX + tagW > displayW - 10) {
        tagX = Math.max(10, displayW - tagW - 10);
      }
      if (tagX < 10) tagX = 10;

      let tagY = y - tagH - 10;
      if (tagY < 10) {
        tagY = Math.min(displayH - tagH - 10, y + h + 10);
      }

      // Frosted dark-navy glass nameplate with crisp luminous highlight border
      drawRoundedRect(ctx, tagX, tagY, tagW, tagH, 8);
      ctx.fillStyle = 'rgba(11, 25, 50, 0.80)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Inner top glass reflection line
      ctx.beginPath();
      ctx.moveTo(tagX + 8, tagY + 1.5);
      ctx.lineTo(tagX + tagW - 8, tagY + 1.5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = face.isKnown ? '#FFFFFF' : '#FDE68A';
      ctx.font = titleFont;
      ctx.textBaseline = 'top';
      ctx.fillText(primaryText, tagX + padX, tagY + padY);

      ctx.fillStyle =
        !face.isKnown || attendanceStatus === 'late'
          ? '#FCD34D'
          : attendanceStatus === 'present'
            ? '#6EE7B7'
            : '#7DD3FC';
      ctx.font = metaFont;
      ctx.fillText(secondaryText, tagX + padX, tagY + padY + 18);
      ctx.restore();
    } else if (settings.showEmotions) {
      const emotionMeta = EMOTION_META[face.dominantEmotion];
      const text = `${face.label.toUpperCase()} · ${emotionMeta.label} ${Math.round(
        face.dominantEmotionScore * 100
      )}%`;
      ctx.save();
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(text).width + 20;
      const th = 28;
      const tx = Math.max(10, Math.min(displayW - tw - 10, x));
      const ty = Math.max(10, y - th - 6);
      drawRoundedRect(ctx, tx, ty, tw, th, 7);
      ctx.fillStyle = 'rgba(11, 25, 50, 0.82)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, tx + 10, ty + th / 2);
      ctx.restore();
    }
  }

  ctx.restore();
}

export function exportCompositeSnapshot(
  source: HTMLVideoElement | HTMLImageElement,
  overlayCanvas: HTMLCanvasElement,
  fit: 'contain' | 'cover',
  mirrorX: boolean
): Promise<Blob | null> {
  const displayW = overlayCanvas.clientWidth || 1280;
  const displayH = overlayCanvas.clientHeight || 720;
  const scale = 2;
  const out = document.createElement('canvas');
  out.width = Math.round(displayW * scale);
  out.height = Math.round(displayH * scale);
  const ctx = out.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  const mediaW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const mediaH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.naturalHeight;

  ctx.fillStyle = '#0F2140';
  ctx.fillRect(0, 0, out.width, out.height);

  if (mediaW && mediaH) {
    const proj = computeMediaProjection(
      out.width,
      out.height,
      mediaW,
      mediaH,
      fit
    );
    ctx.save();
    if (mirrorX) {
      ctx.translate(out.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      source,
      proj.offsetX,
      proj.offsetY,
      proj.renderedW,
      proj.renderedH
    );
    ctx.restore();
  }

  ctx.drawImage(overlayCanvas, 0, 0, out.width, out.height);

  return new Promise((resolve) => {
    out.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}
