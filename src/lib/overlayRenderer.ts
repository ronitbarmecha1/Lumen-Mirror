import type { DetectedFace, MirrorSettings } from '../types/mirror';
import { EMOTION_META } from './greetings';

export interface MediaProjection {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
  renderedW: number;
  renderedH: number;
}

/**
 * Computes exact rendered rectangle for an object-contain or object-cover media element
 * inside its container so overlay bounding boxes and 68-point landmarks align pixel-for-pixel.
 */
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
  { indices: range(0, 16) }, // Jawline
  { indices: range(17, 21) }, // Left eyebrow
  { indices: range(22, 26) }, // Right eyebrow
  { indices: range(27, 30) }, // Nose bridge
  { indices: range(31, 35) }, // Nose base
  { indices: range(36, 41), closed: true }, // Left eye
  { indices: range(42, 47), closed: true }, // Right eye
  { indices: range(48, 59), closed: true }, // Outer lips
  { indices: range(60, 67), closed: true }, // Inner lips
];

function range(start: number, end: number): number[] {
  const out: number[] = [];
  for (let i = start; i <= end; i++) out.push(i);
  return out;
}

export function renderMirrorOverlay(
  canvas: HTMLCanvasElement,
  faces: DetectedFace[],
  mediaW: number,
  mediaH: number,
  fit: 'contain' | 'cover',
  settings: MirrorSettings,
  mirrorX: boolean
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
    const accent = face.isKnown ? '#06B6D4' : '#F59E0B';
    const accentSoft = face.isKnown
      ? 'rgba(6, 182, 212, 0.28)'
      : 'rgba(245, 158, 11, 0.28)';

    const rawLeft = proj.offsetX + face.box.x * proj.scaleX;
    const rawW = face.box.width * proj.scaleX;
    const x = mirrorX ? displayW - (rawLeft + rawW) : rawLeft;
    const y = mapY(face.box.y);
    const w = rawW;
    const h = face.box.height * proj.scaleY;

    // 1. Optional 68-point facial landmark geometry
    if (settings.showLandmarks && face.landmarks.length >= 68) {
      ctx.save();
      ctx.strokeStyle = face.isKnown
        ? 'rgba(34, 211, 238, 0.45)'
        : 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1;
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

      ctx.fillStyle = face.isKnown
        ? 'rgba(103, 232, 249, 0.72)'
        : 'rgba(252, 211, 77, 0.72)';
      for (const pt of face.landmarks) {
        ctx.beginPath();
        ctx.arc(mapX(pt.x), mapY(pt.y), 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Architectural corner reticle brackets & hairline perimeter
    if (settings.showFrame) {
      const cornerLen = Math.max(14, Math.min(28, Math.min(w, h) * 0.18));

      ctx.save();
      // Subtle full hairline frame
      ctx.strokeStyle = accentSoft;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, h);

      // Crisp optical corner brackets
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.25;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x, y + cornerLen);
      ctx.lineTo(x, y);
      ctx.lineTo(x + cornerLen, y);
      // Top-right
      ctx.moveTo(x + w - cornerLen, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + cornerLen);
      // Bottom-right
      ctx.moveTo(x + w, y + h - cornerLen);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w - cornerLen, y + h);
      // Bottom-left
      ctx.moveTo(x + cornerLen, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x, y + h - cornerLen);
      ctx.stroke();
      ctx.restore();

      // 3. Nameplate HUD (clamped cleanly inside viewport)
      const primaryText = face.label;
      const emotionMeta = EMOTION_META[face.dominantEmotion];
      const emotionPct = Math.round(face.dominantEmotionScore * 100);
      const secondaryParts: string[] = [];

      if (settings.showEmotions) {
        secondaryParts.push(`${emotionMeta.label} ${emotionPct}%`);
      }
      if (face.isKnown) {
        secondaryParts.push(`${face.confidence}% match`);
      } else if (face.distance !== null) {
        secondaryParts.push(`d=${face.distance.toFixed(2)}`);
      }
      const secondaryText = secondaryParts.join(' · ');

      ctx.save();
      ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
      const primaryW = ctx.measureText(primaryText).width;
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      const secondaryW = secondaryText ? ctx.measureText(secondaryText).width : 0;

      const padX = 11;
      const padY = 7;
      const tagW = Math.max(primaryW, secondaryW) + padX * 2;
      const tagH = secondaryText ? 42 : 28;

      let tagX = x;
      if (tagX + tagW > displayW - 10) {
        tagX = Math.max(10, displayW - tagW - 10);
      }
      if (tagX < 10) tagX = 10;

      let tagY = y - tagH - 8;
      if (tagY < 10) {
        tagY = Math.min(displayH - tagH - 10, y + h + 8);
      }

      // Scrim plate with crisp 1px border (zero heavy shadow, high 4.5:1 legibility)
      ctx.fillStyle = 'rgba(7, 9, 14, 0.88)';
      ctx.fillRect(tagX, tagY, tagW, tagH);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(tagX + 0.5, tagY + 0.5, tagW - 1, tagH - 1);

      // Name text
      ctx.fillStyle = face.isKnown ? '#F8FAFC' : '#FDE68A';
      ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(primaryText, tagX + padX, tagY + padY);

      // Emotion & match metadata line
      if (secondaryText) {
        ctx.fillStyle = face.isKnown ? '#67E8F9' : '#FCD34D';
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        ctx.fillText(secondaryText, tagX + padX, tagY + padY + 18);
      }
      ctx.restore();
    } else if (settings.showEmotions) {
      // Compact floating emotion-only label if frame is hidden
      const emotionMeta = EMOTION_META[face.dominantEmotion];
      const text = `${face.label} · ${emotionMeta.label} ${Math.round(
        face.dominantEmotionScore * 100
      )}%`;
      ctx.save();
      ctx.font = '500 12px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(text).width + 18;
      const th = 26;
      const tx = Math.max(10, Math.min(displayW - tw - 10, x));
      const ty = Math.max(10, y - th - 6);
      ctx.fillStyle = 'rgba(7, 9, 14, 0.86)';
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
      ctx.fillStyle = '#F8FAFC';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, tx + 9, ty + th / 2);
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Composites the live video/image frame (respecting mirror flip) + HUD overlay canvas
 * into a crisp downloadable PNG snapshot.
 */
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

  ctx.fillStyle = '#07090E';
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

  // Draw crisp HUD overlay right on top (already unflipped)
  ctx.drawImage(overlayCanvas, 0, 0, out.width, out.height);

  return new Promise((resolve) => {
    out.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}
