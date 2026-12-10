import { PALETTE, getFrameById } from './layouts';

const overlayCache = new Map();

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

/**
 * Checks if a custom transparent PNG frame overlay exists in client/public/frames/.
 * First checks /frames/<layout.id>-<frame.id>.png, then /frames/<layout.id>.png.
 */
export async function tryLoadCustomOverlay(layoutId, frameId) {
  const pathsToCheck = [
    `/frames/${layoutId}-${frameId}.png`,
    `/frames/${layoutId}.png`
  ];

  for (const overlayPath of pathsToCheck) {
    if (overlayCache.has(overlayPath)) {
      const cached = overlayCache.get(overlayPath);
      if (cached) return cached;
      continue;
    }
    try {
      const res = await fetch(overlayPath, { method: 'GET' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.startsWith('image/')) {
        overlayCache.set(overlayPath, null);
        continue;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const img = await loadImage(objectUrl);
      overlayCache.set(overlayPath, img);
      return img;
    } catch {
      overlayCache.set(overlayPath, null);
    }
  }
  return null;
}

/**
 * Draws an image filling (x, y, w, h) with aspect-ratio cover cropping.
 */
export function drawImageCover(ctx, img, x, y, w, h) {
  const srcW = img.naturalWidth || img.videoWidth || img.width;
  const srcH = img.naturalHeight || img.videoHeight || img.height;
  if (!srcW || !srcH) return;

  const srcRatio = srcW / srcH;
  const destRatio = w / h;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcRatio > destRatio) {
    sw = srcH * destRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / destRatio;
    sy = (srcH - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Captures the current webcam video frame horizontally mirrored onto an off-screen canvas.
 */
export function captureMirroredFrame(videoEl) {
  const width = videoEl?.videoWidth || 1280;
  const height = videoEl?.videoHeight || 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.save();
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(videoEl, 0, 0, width, height);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawNotchedRect(ctx, x, y, w, h, notch) {
  ctx.beginPath();
  ctx.moveTo(x + notch, y);
  ctx.lineTo(x + w - notch, y);
  ctx.lineTo(x + w, y + notch);
  ctx.lineTo(x + w, y + h - notch);
  ctx.lineTo(x + w - notch, y + h);
  ctx.lineTo(x + notch, y + h);
  ctx.lineTo(x, y + h - notch);
  ctx.lineTo(x, y + notch);
  ctx.closePath();
}

function drawStar(ctx, cx, cy, outerR, fillStyle) {
  const innerR = outerR * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function drawHeart(ctx, cx, cy, size, fillStyle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.85, -size * 0.3, -size * 0.5, -size * 0.95, 0, -size * 0.42);
  ctx.bezierCurveTo(size * 0.5, -size * 0.95, size * 0.85, -size * 0.3, 0, size * 0.35);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function drawSparkle(ctx, cx, cy, r, fillStyle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    const mid = angle + Math.PI / 4;
    ctx.lineTo(Math.cos(mid) * r * 0.28, Math.sin(mid) * r * 0.28);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function drawCrossStitchMark(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - size, cy - size);
  ctx.lineTo(cx + size, cy + size);
  ctx.moveTo(cx + size, cy - size);
  ctx.lineTo(cx - size, cy + size);
  ctx.stroke();
  ctx.restore();
}

// ============================================================
// FRAME 1: Classic TAG Card (Cut-Corner & Crimson Stars)
// Works cleanly for both 2x6 (600x1800) and 4x6 (1200x1800)
// ============================================================
function drawFrame1Background(ctx, layout) {
  const { width: W, height: H } = layout;
  const isWide = W >= 1000;
  const pad = isWide ? 34 : 22;
  const notch = isWide ? 34 : 24;

  // Deep Oxblood outer frame
  ctx.fillStyle = PALETTE.oxblood;
  ctx.fillRect(0, 0, W, H);

  // Off-white cut-corner inner card
  ctx.save();
  ctx.fillStyle = PALETTE.offWhite;
  drawNotchedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, notch);
  ctx.fill();

  // Inner Blush Rose & Crimson hairline borders
  ctx.strokeStyle = PALETTE.crimson;
  ctx.lineWidth = isWide ? 4 : 3;
  drawNotchedRect(
    ctx,
    pad + 10,
    pad + 10,
    W - (pad + 10) * 2,
    H - (pad + 10) * 2,
    Math.max(10, notch - 8)
  );
  ctx.stroke();

  // Subtle double pin-line inner accent
  ctx.strokeStyle = 'rgba(233, 104, 103, 0.45)';
  ctx.lineWidth = isWide ? 2 : 1.5;
  drawNotchedRect(
    ctx,
    pad + 18,
    pad + 18,
    W - (pad + 18) * 2,
    H - (pad + 18) * 2,
    Math.max(8, notch - 12)
  );
  ctx.stroke();
  ctx.restore();

  drawPaperGrain(ctx, W, H, 0.035, 101);
}

function drawFrame1Foreground(ctx, layout) {
  const { width: W, height: H, slots } = layout;
  const isWide = W >= 1000;

  // Crisp Crimson border around each photo window
  slots.forEach((slot) => {
    ctx.save();
    ctx.strokeStyle = PALETTE.crimson;
    ctx.lineWidth = isWide ? 6 : 4;
    ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);
    ctx.restore();
  });

  // Top Header Eyebrow + Stars
  const topY = isWide ? 96 : 68;
  ctx.save();
  ctx.fillStyle = PALETTE.oxblood;
  ctx.font = `800 ${isWide ? 30 : 18}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAG  ·  DEC 12, 2026', W / 2, topY);

  const starOffset = isWide ? 245 : 155;
  drawStar(ctx, W / 2 - starOffset, topY, isWide ? 14 : 9, PALETTE.scarlet);
  drawStar(ctx, W / 2 + starOffset, topY, isWide ? 14 : 9, PALETTE.scarlet);
  ctx.restore();

  // Bottom Signature & 5-Star Accent Row
  ctx.save();
  const lineY = isWide ? 1580 : 1590;
  ctx.strokeStyle = PALETTE.blushRose;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(isWide ? 140 : 75, lineY);
  ctx.lineTo(W - (isWide ? 140 : 75), lineY);
  ctx.stroke();

  // 5 stars centered on divider
  const starSpacing = isWide ? 38 : 24;
  for (let i = -2; i <= 2; i++) {
    drawStar(
      ctx,
      W / 2 + i * starSpacing,
      lineY,
      i === 0 ? (isWide ? 16 : 11) : isWide ? 11 : 8,
      i === 0 ? PALETTE.oxblood : PALETTE.scarlet
    );
  }

  ctx.fillStyle = PALETTE.oxblood;
  ctx.font = `italic 700 ${isWide ? 56 : 34}px "Dancing Script", Georgia, cursive`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('The Anointed Generation', W / 2, isWide ? 1646 : 1650);

  ctx.fillStyle = PALETTE.crimson;
  ctx.font = `800 ${isWide ? 22 : 15}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.fillText('TAG YOUTH NIGHT  •  DECEMBER 12, 2026', W / 2, isWide ? 1708 : 1705);
  ctx.restore();
}

// ============================================================
// FRAME 2: Scrapbook Gingham (Gingham, Stitches & Hearts)
// Works cleanly for both 2x6 (600x1800) and 4x6 (1200x1800)
// ============================================================
function drawFrame2Background(ctx, layout) {
  const { width: W, height: H, slots } = layout;
  const isWide = W >= 1000;

  ctx.fillStyle = PALETTE.offWhite;
  ctx.fillRect(0, 0, W, H);

  // Festive red-and-white gingham stripes
  const cell = isWide ? 52 : 36;
  for (let x = 0; x < W; x += cell * 2) {
    ctx.fillStyle = 'rgba(233, 104, 103, 0.22)';
    ctx.fillRect(x, 0, cell, H);
  }
  for (let y = 0; y < H; y += cell * 2) {
    ctx.fillStyle = 'rgba(154, 41, 47, 0.14)';
    ctx.fillRect(0, y, W, cell);
  }
  for (let x = 0; x < W; x += cell * 2) {
    for (let y = 0; y < H; y += cell * 2) {
      ctx.fillStyle = 'rgba(122, 10, 22, 0.11)';
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // Outer dashed stitch border
  ctx.save();
  ctx.strokeStyle = PALETTE.crimson;
  ctx.lineWidth = isWide ? 5 : 4;
  ctx.setLineDash([14, 9]);
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 20);
  ctx.stroke();
  ctx.restore();

  // White Polaroid paper mat behind each slot (carefully sized so gaps never overlap)
  const padSide = isWide ? 16 : 11;
  const padTop = isWide ? 16 : 11;
  const padBottom = isWide ? 28 : 22;

  slots.forEach((slot) => {
    ctx.save();
    ctx.shadowColor = 'rgba(122, 10, 22, 0.24)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(
      slot.x - padSide,
      slot.y - padTop,
      slot.w + padSide * 2,
      slot.h + padTop + padBottom
    );
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = PALETTE.blushRose;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      slot.x - padSide,
      slot.y - padTop,
      slot.w + padSide * 2,
      slot.h + padTop + padBottom
    );
    ctx.restore();
  });
}

function drawFrame2Foreground(ctx, layout) {
  drawPaperGrain(ctx, layout.width, layout.height, 0.03, 202);
  const { width: W, height: H, slots } = layout;
  const isWide = W >= 1000;

  // Top Header Ribbon
  ctx.save();
  const pillW = isWide ? 520 : 340;
  const pillH = isWide ? 56 : 42;
  const pillY = isWide ? 52 : 34;
  ctx.fillStyle = PALETTE.oxblood;
  drawRoundedRect(ctx, (W - pillW) / 2, pillY, pillW, pillH, pillH / 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.offWhite;
  ctx.font = `800 ${isWide ? 24 : 16}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DEC 12 · 2026 MEMORIES', W / 2, pillY + pillH / 2);
  ctx.restore();

  // Washi tape accents on slot top corners + mini heart on Polaroid chin
  const padTop = isWide ? 16 : 11;
  const padBottom = isWide ? 28 : 22;
  slots.forEach((slot, idx) => {
    ctx.save();
    const tapeX = idx % 2 === 0 ? slot.x + 26 : slot.x + slot.w - 26;
    const tapeY = slot.y - padTop + 2;
    ctx.translate(tapeX, tapeY);
    ctx.rotate(idx % 2 === 0 ? -0.32 : 0.32);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(233, 104, 103, 0.88)' : 'rgba(154, 41, 47, 0.84)';
    ctx.fillRect(isWide ? -44 : -30, -9, isWide ? 88 : 60, 18);
    ctx.restore();

    drawHeart(
      ctx,
      slot.x + slot.w / 2,
      slot.y + slot.h + padBottom * 0.55,
      isWide ? 11 : 8,
      PALETTE.scarlet
    );
  });

  // Embroidered X corner stitches
  const cornerInset = isWide ? 54 : 42;
  [
    [cornerInset, cornerInset],
    [W - cornerInset, cornerInset],
    [cornerInset, H - cornerInset],
    [W - cornerInset, H - cornerInset]
  ].forEach(([x, y]) => drawCrossStitchMark(ctx, x, y, isWide ? 9 : 7, PALETTE.oxblood));

  // Embroidered Stitched Footer Card
  ctx.save();
  const cardX = isWide ? 140 : 48;
  const cardY = isWide ? 1586 : 1594;
  const cardW = W - cardX * 2;
  const cardH = isWide ? 158 : 152;

  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(122, 10, 22, 0.18)';
  ctx.shadowBlur = 12;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = PALETTE.oxblood;
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  drawRoundedRect(ctx, cardX + 10, cardY + 10, cardW - 20, cardH - 20, 14);
  ctx.stroke();
  ctx.setLineDash([]);

  drawHeart(ctx, cardX + (isWide ? 72 : 46), cardY + cardH / 2, isWide ? 22 : 15, PALETTE.scarlet);
  drawHeart(ctx, W - cardX - (isWide ? 72 : 46), cardY + cardH / 2, isWide ? 22 : 15, PALETTE.scarlet);

  ctx.fillStyle = PALETTE.oxblood;
  ctx.font = `800 ${isWide ? 38 : 25}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isWide) {
    ctx.fillText('TAG • The Anointed Generation', W / 2, cardY + 56);
    ctx.fillStyle = PALETTE.crimson;
    ctx.font = '700 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('YOUTH NIGHT  •  DECEMBER 12, 2026', W / 2, cardY + 108);
  } else {
    ctx.fillText('TAG • The Anointed', W / 2, cardY + 48);
    ctx.fillText('Generation', W / 2, cardY + 80);
    ctx.fillStyle = PALETTE.crimson;
    ctx.font = '700 14px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('DECEMBER 12, 2026', W / 2, cardY + 116);
  }
  ctx.restore();
}

// ============================================================
// FRAME 3: Vintage Cinema Film (Film Strip, Sprockets & Reels)
// Works cleanly for both 2x6 (600x1800) and 4x6 (1200x1800)
// ============================================================
function drawClapperboardIcon(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = PALETTE.offWhite;
  drawRoundedRect(ctx, 0, 10, 38, 26, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.oxblood;
  ctx.fillRect(6, 17, 26, 3);
  ctx.fillRect(6, 24, 18, 3);

  ctx.save();
  ctx.rotate(-0.18);
  ctx.fillStyle = PALETTE.scarlet;
  drawRoundedRect(ctx, -1, 0, 40, 10, 3);
  ctx.fill();
  ctx.fillStyle = PALETTE.offWhite;
  for (let i = 4; i < 34; i += 10) {
    ctx.fillRect(i, 1, 5, 8);
  }
  ctx.restore();
  ctx.restore();
}

function drawFilmReelIcon(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.offWhite;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.scarlet;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.fillStyle = PALETTE.offWhite;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFrame3Background(ctx, layout) {
  const { width: W, height: H } = layout;
  const isWide = W >= 1000;
  const trackInset = isWide ? 72 : 56;
  const bodyInset = isWide ? 80 : 64;

  // Deep Oxblood filmstrip base
  ctx.fillStyle = PALETTE.oxblood;
  ctx.fillRect(0, 0, W, H);

  // Inner crimson film track
  ctx.fillStyle = PALETTE.crimson;
  ctx.fillRect(trackInset, 16, W - trackInset * 2, H - 32);

  // Inner dark frame backing behind photo slots
  ctx.fillStyle = '#5B0610';
  ctx.fillRect(bodyInset, isWide ? 124 : 96, W - bodyInset * 2, isWide ? 1440 : 1510);

  // Crisp off-white sprocket holes down left and right edges (safely outside photo slots)
  ctx.fillStyle = PALETTE.offWhite;
  const holeW = isWide ? 34 : 26;
  const holeH = isWide ? 36 : 30;
  const leftHoleX = isWide ? 20 : 16;
  const rightHoleX = W - leftHoleX - holeW;

  for (let y = 32; y < H - 40; y += isWide ? 64 : 54) {
    drawRoundedRect(ctx, leftHoleX, y, holeW, holeH, 5);
    ctx.fill();
    drawRoundedRect(ctx, rightHoleX, y, holeW, holeH, 5);
    ctx.fill();
  }
}

function drawFrame3Foreground(ctx, layout) {
  const { width: W, slots } = layout;
  const isWide = W >= 1000;

  drawPaperGrain(ctx, layout.width, layout.height, 0.04, 303);

  // Authentic 35mm edge film stock markings along track
  ctx.save();
  ctx.fillStyle = 'rgba(244, 243, 241, 0.42)';
  ctx.font = `700 ${isWide ? 13 : 10}px "Courier New", monospace`;
  ctx.translate(isWide ? 64 : 49, layout.height * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillText('TAG SAFETY FILM 400  •  ◄ 12A  •  EXALT 2026', 0, 0);
  ctx.restore();

  // Top Clapperboard Header
  drawClapperboardIcon(ctx, isWide ? 104 : 78, isWide ? 48 : 34, isWide ? 1.35 : 1);
  ctx.save();
  ctx.fillStyle = PALETTE.offWhite;
  ctx.font = `800 ${isWide ? 32 : 21}px "Courier New", monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ROLL 12 · TAG 2026', isWide ? 174 : 130, isWide ? 76 : 54);

  ctx.fillStyle = PALETTE.blushRose;
  ctx.font = `700 ${isWide ? 20 : 13}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText('35MM EDITION', isWide ? W - 104 : W - 76, isWide ? 76 : 54);
  ctx.restore();

  // Off-white frame border + frame number / pose caption under each slot
  slots.forEach((slot, idx) => {
    ctx.save();
    ctx.strokeStyle = PALETTE.offWhite;
    ctx.lineWidth = isWide ? 5 : 3;
    ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);

    const labelY = slot.y + slot.h + (isWide ? 22 : 22);
    ctx.fillStyle = PALETTE.blushRose;
    ctx.font = `700 ${isWide ? 18 : 15}px "Courier New", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`0${idx + 1}A`, slot.x + 6, labelY);

    if (slot.label) {
      ctx.fillStyle = PALETTE.offWhite;
      ctx.font = `800 ${isWide ? 22 : 19}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(slot.label.toUpperCase(), slot.x + slot.w / 2, labelY);
    }

    ctx.fillStyle = PALETTE.scarlet;
    ctx.font = `700 ${isWide ? 16 : 14}px "Courier New", monospace`;
    ctx.textAlign = 'right';
    ctx.fillText('★ TAG', slot.x + slot.w - 6, labelY);
    ctx.restore();
  });

  // Footer with film reels & bold retro typography
  const reelOffset = isWide ? 150 : 106;
  const footerCenterY = isWide ? 1672 : 1692;
  drawFilmReelIcon(ctx, reelOffset, footerCenterY, isWide ? 40 : 28);
  drawFilmReelIcon(ctx, W - reelOffset, footerCenterY, isWide ? 40 : 28);

  ctx.save();
  ctx.fillStyle = PALETTE.offWhite;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isWide) {
    ctx.font = '900 36px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('THE ANOINTED GENERATION', W / 2, 1648);
    ctx.fillStyle = PALETTE.blushRose;
    ctx.font = '800 22px "Courier New", monospace';
    ctx.fillText('•  DECEMBER 12, 2026  •', W / 2, 1702);
  } else {
    ctx.font = '900 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText('THE ANOINTED', W / 2, 1662);
    ctx.fillText('GENERATION', W / 2, 1692);
    ctx.fillStyle = PALETTE.blushRose;
    ctx.font = '800 16px "Courier New", monospace';
    ctx.fillText('• DEC 12, 2026 •', W / 2, 1732);
  }
  ctx.restore();
}


// ============================================================
// FRAME 4: Archive Memory (Matte Black, Barcode & Editorial Serif)
// Works cleanly for both 2x6 (600x1800) and 4x6 (1200x1800)
// ============================================================
function drawFrame4Background(ctx, layout) {
  const { width: W, height: H } = layout;

  // Matte charcoal-black card base
  ctx.fillStyle = '#161515';
  ctx.fillRect(0, 0, W, H);

  // Deterministic vintage matte paper grain & subtle fiber specks
  ctx.save();
  let seed = 121226;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 2400; i++) {
    const x = nextRand() * W;
    const y = nextRand() * H;
    const size = 0.8 + nextRand() * 1.8;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.018)';
    ctx.fillRect(x, y, size, size);
  }

  for (let i = 0; i < 80; i++) {
    const x = nextRand() * W;
    const y = nextRand() * H;
    const len = 8 + nextRand() * 24;
    ctx.strokeStyle = 'rgba(239, 231, 220, 0.025)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * (nextRand() - 0.5), y + len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBarcode(ctx, x, y, w, h, color) {
  const pattern = '21131221311212312113211213122112';
  let totalUnits = 0;
  for (let i = 0; i < pattern.length; i++) {
    totalUnits += Number(pattern[i]);
  }
  const unitW = w / totalUnits;
  let curX = x;

  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < pattern.length; i++) {
    const bw = Number(pattern[i]) * unitW;
    if (i % 2 === 0) {
      ctx.fillRect(curX, y, Math.max(1, bw), h);
    }
    curX += bw;
  }
  ctx.restore();
}

function drawModStarburst(ctx, cx, cy, outerR, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;

  const petals = 8;
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / petals + 0.15);
    ctx.beginPath();
    ctx.moveTo(-outerR * 0.12, 0);
    ctx.lineTo(-outerR * 0.17, -outerR * 0.92);
    ctx.arc(0, -outerR * 0.92, outerR * 0.17, Math.PI, 0);
    ctx.lineTo(outerR * 0.12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Tiny center dark dot cutout
  ctx.beginPath();
  ctx.arc(0, 0, outerR * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#161515';
  ctx.fill();
  ctx.restore();
}

function drawFrame4Foreground(ctx, layout) {
  const { width: W, height: H, slots } = layout;
  const isWide = W >= 1000;
  const leftMargin = isWide ? 92 : 74;
  const rightEdge = W - leftMargin;
  const cream = '#EFE7DC';

  // Editorial registration crosshairs (+) in corners
  const drawRegMark = (rx, ry) => {
    const s = isWide ? 9 : 6;
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 231, 220, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx - s, ry);
    ctx.lineTo(rx + s, ry);
    ctx.moveTo(rx, ry - s);
    ctx.lineTo(rx, ry + s);
    ctx.stroke();
    ctx.restore();
  };
  drawRegMark(leftMargin - (isWide ? 24 : 18), isWide ? 140 : 102);
  drawRegMark(rightEdge + (isWide ? 24 : 18), isWide ? 140 : 102);

  // Crisp hairline framing around each photo slot
  slots.forEach((slot) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 231, 220, 0.22)';
    ctx.lineWidth = isWide ? 3 : 2;
    ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);
    ctx.restore();
  });

  // Top Header: ENTER CODE: 121226 + Barcode
  ctx.save();
  ctx.fillStyle = '#F4F3F1';
  ctx.font = `800 ${isWide ? 36 : 22}px "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const codeTopY = isWide ? 64 : 46;
  const codeLineGap = isWide ? 40 : 26;
  ctx.fillText('ENTER CODE:', leftMargin, codeTopY);
  ctx.fillText('121226', leftMargin, codeTopY + codeLineGap);

  const barW = isWide ? 360 : 210;
  const barH = isWide ? 66 : 46;
  const barY = isWide ? 52 : 36;
  drawBarcode(ctx, rightEdge - barW, barY, barW, barH, cream);
  ctx.restore();

  // Asymmetrical Edge-Bleed Cream Starbursts (outside photo windows)
  const burstR = isWide ? 58 : 38;
  [
    [W - 4, isWide ? 32 : 22],
    [4, H * 0.31],
    [W - 4, H * 0.59],
    [4, H * 0.72],
    [W - (isWide ? 140 : 78), H - 4]
  ].forEach(([bx, by]) => drawModStarburst(ctx, bx, by, burstR, cream));

  // Bottom Editorial Footer: staggered crimson YOUTH + cream NIGHT + DECEMBER 12, 2026
  ctx.save();
  ctx.textBaseline = 'middle';

  // Line 1: YOUTH (crimson)
  ctx.save();
  ctx.translate(leftMargin, isWide ? 1616 : 1628);
  ctx.scale(0.84, 1.12);
  ctx.fillStyle = '#B2322D';
  ctx.font = `700 ${isWide ? 92 : 60}px "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillText('YOUTH', 0, 0);
  ctx.restore();

  // Line 2: NIGHT (cream, right-aligned & staggered)
  ctx.save();
  ctx.translate(rightEdge, isWide ? 1700 : 1696);
  ctx.scale(0.84, 1.12);
  ctx.fillStyle = cream;
  ctx.font = `700 ${isWide ? 92 : 60}px "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'right';
  ctx.fillText('NIGHT', 0, 0);
  ctx.restore();

  // Date caption underneath
  ctx.fillStyle = 'rgba(239, 231, 220, 0.9)';
  ctx.font = `700 ${isWide ? 26 : 18}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('DECEMBER 12, 2026', leftMargin, isWide ? 1756 : 1750);
  ctx.restore();
}


// ============================================================
// SHARED ENHANCEMENTS: photo depth shadow + paper grain
// ============================================================
function drawPhotoDepth(ctx, slot) {
  const d = Math.max(10, Math.min(slot.w, slot.h) * 0.07);
  const edges = [
    [slot.x, slot.y, slot.x, slot.y + d, slot.x, slot.y, slot.w, d],
    [slot.x, slot.y + slot.h, slot.x, slot.y + slot.h - d, slot.x, slot.y + slot.h - d, slot.w, d],
    [slot.x, slot.y, slot.x + d, slot.y, slot.x, slot.y, d, slot.h],
    [slot.x + slot.w, slot.y, slot.x + slot.w - d, slot.y, slot.x + slot.w - d, slot.y, d, slot.h]
  ];
  ctx.save();
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.2)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
  ctx.restore();
}

function drawPaperGrain(ctx, W, H, alpha = 0.05, seedStart = 2026) {
  let seed = seedStart;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const count = Math.floor((W * H) / 360);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const dark = rand() > 0.5;
    ctx.fillStyle = dark ? `rgba(60, 10, 16, ${alpha})` : `rgba(255, 255, 255, ${alpha * 1.4})`;
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }
  ctx.restore();
}

// ============================================================
// FRAME 5: EXALT Set List (Iridescent Glow & Numbered Tracks)
// Works cleanly for both 2x6 (600x1800) and 4x6 (1200x1800)
// ============================================================
const EXALT_SETLIST = [
  { title: 'Give Us Clean Hands', artist: 'Chris Tomlin' },
  { title: 'At The Cross', artist: 'Hillsong Worship' },
  { title: 'Turn It Up', artist: 'Planetshakers' },
  { title: 'The Joy / Joy To The World', artist: 'The Belonging Co, David Dennis' },
  { title: 'Joy Of The Lord', artist: 'Planetshakers' }
];
const SETLIST_CORAL = '#F2877A';

function getSlotBounds(slots) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of slots) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x + s.w);
    maxY = Math.max(maxY, s.y + s.h);
  }
  return { minX, minY, maxX, maxY };
}

function fitFontSize(ctx, text, weight, startSize, minSize, maxWidth) {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  return size;
}

function drawFrame5Background(ctx, layout) {
  const { width: W, height: H } = layout;
  const base = Math.max(W, H * 0.5);

  ctx.fillStyle = '#0D0A0B';
  ctx.fillRect(0, 0, W, H);

  // Soft iridescent glow blobs (green, red, violet, amber, blue, rose)
  const blobs = [
    [1.0, 0.1, 0.55, '46, 170, 120', 0.85],
    [0.82, 0.33, 0.5, '224, 53, 43', 0.8],
    [1.05, 0.55, 0.55, '110, 80, 220', 0.75],
    [0.68, 0.8, 0.6, '240, 150, 60', 0.7],
    [0.1, 0.96, 0.55, '60, 120, 230', 0.6],
    [0.98, 0.95, 0.45, '233, 104, 103', 0.75],
    [-0.05, 0.42, 0.35, '154, 41, 47', 0.6]
  ];
  for (const [fx, fy, rf, rgb, a] of blobs) {
    const cx = fx * W;
    const cy = fy * H;
    const r = rf * base;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(0.55, `rgba(${rgb}, ${a * 0.35})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Darken the left side so the header & list stay readable
  const shade = ctx.createLinearGradient(0, 0, W * 0.75, 0);
  shade.addColorStop(0, 'rgba(13, 10, 11, 0.78)');
  shade.addColorStop(1, 'rgba(13, 10, 11, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  drawPaperGrain(ctx, W, H, 0.06, 1212);
}

function drawFrame5Foreground(ctx, layout) {
  const { width: W, height: H, slots, poseCount } = layout;
  const isWide = W >= 1000;
  const b = getSlotBounds(slots);

  // Header: "EXALT, Set List" + date
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isWide ? 64 : 40}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.fillText('EXALT, Set List', b.minX, b.minY / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillStyle = SETLIST_CORAL;
  ctx.font = `700 ${isWide ? 24 : 15}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.fillText('DEC 12 · 2026', b.maxX, b.minY / 2 + 6);
  ctx.restore();

  // Each photo becomes a numbered track
  slots.forEach((slot) => {
    const song = EXALT_SETLIST[slot.photoIndex % EXALT_SETLIST.length];
    const num = String((slot.photoIndex % EXALT_SETLIST.length) + 1);

    ctx.save();
    const scrimTop = slot.y + slot.h * 0.58;
    const scrim = ctx.createLinearGradient(0, scrimTop, 0, slot.y + slot.h);
    scrim.addColorStop(0, 'rgba(10, 6, 8, 0)');
    scrim.addColorStop(1, 'rgba(10, 6, 8, 0.82)');
    ctx.fillStyle = scrim;
    ctx.fillRect(slot.x, scrimTop, slot.w, slot.y + slot.h - scrimTop);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = isWide ? 3 : 2;
    ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);

    const pad = Math.max(12, slot.w * 0.04);
    const bottom = slot.y + slot.h - pad;
    const numSize = Math.round(Math.min(110, Math.max(40, slot.h * 0.22)));

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = SETLIST_CORAL;
    ctx.font = `800 ${numSize}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    const numX = slot.x + pad;
    ctx.fillText(num, numX, bottom + numSize * 0.04);
    const textX = numX + ctx.measureText(num).width + pad * 0.8;
    const maxTextW = slot.x + slot.w - pad - textX;

    const artistSize = fitFontSize(ctx, song.artist, 500, Math.round(numSize * 0.27), 10, maxTextW);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(song.artist, textX, bottom);

    fitFontSize(ctx, song.title, 800, Math.round(numSize * 0.42), 12, maxTextW);
    ctx.fillStyle = SETLIST_CORAL;
    ctx.fillText(song.title, textX, bottom - artistSize * 1.4);
    ctx.restore();
  });

  // Footer: remaining tracks of the set list + branding
  ctx.save();
  const rowH = isWide ? 40 : 34;
  const footerTop = b.maxY + (isWide ? 40 : 30);
  const reserve = isWide ? 70 : 56;
  const remaining = EXALT_SETLIST.slice(poseCount);
  const rows = Math.min(remaining.length, Math.floor((H - footerTop - reserve) / rowH));
  const listW = b.maxX - b.minX;

  for (let i = 0; i < rows; i++) {
    const song = remaining[i];
    const y = footerTop + rowH * (i + 0.8);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = SETLIST_CORAL;
    ctx.font = `800 ${Math.round(rowH * 0.78)}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
    const n = String(poseCount + i + 1);
    ctx.fillText(n, b.minX, y);
    const tx = b.minX + ctx.measureText(n).width + 14;
    const line = `${song.title}  ·  ${song.artist}`;
    fitFontSize(ctx, line, 700, Math.round(rowH * 0.46), 10, b.minX + listW - tx);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillText(line, tx, y - 2);
  }

  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  fitFontSize(ctx, 'TAG · THE ANOINTED GENERATION · DECEMBER 12, 2026', 700, isWide ? 20 : 13, 9, listW);
  ctx.fillText('TAG · THE ANOINTED GENERATION · DECEMBER 12, 2026', b.minX, H - (isWide ? 40 : 30));
  ctx.restore();
}

function drawPlaceholderSlot(ctx, slot, index) {
  ctx.save();
  ctx.fillStyle = '#E8DFDD';
  ctx.fillRect(slot.x, slot.y, slot.w, slot.h);

  ctx.strokeStyle = PALETTE.blushRose;
  ctx.lineWidth = 3;
  ctx.strokeRect(slot.x + 1, slot.y + 1, slot.w - 2, slot.h - 2);

  ctx.fillStyle = PALETTE.crimson;
  ctx.font = '700 26px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`POSE ${index + 1}`, slot.x + slot.w / 2, slot.y + slot.h / 2);
  ctx.restore();
}

/**
 * Composites photos + filter + chosen frame design (or custom PNG overlay if placed in /frames/).
 */
export async function renderCompositeStrip({
  layout,
  frame,
  photos = [],
  filterCss = 'none',
  scale = 1
}) {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if font loading API errors
    }
  }
  const activeFrame = frame || getFrameById('frame-1');
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(layout.width * scale);
  canvas.height = Math.round(layout.height * scale);
  const ctx = canvas.getContext('2d');

  ctx.save();
  ctx.scale(scale, scale);

  // 1. Procedural frame background
  switch (activeFrame.id) {
    case 'frame-1':
      drawFrame1Background(ctx, layout);
      break;
    case 'frame-2':
      drawFrame2Background(ctx, layout);
      break;
    case 'frame-3':
      drawFrame3Background(ctx, layout);
      break;
    case 'frame-4':
      drawFrame4Background(ctx, layout);
      break;
    case 'frame-5':
      drawFrame5Background(ctx, layout);
      break;
    default:
      drawFrame1Background(ctx, layout);
  }

  // 2. Load unique captured photos once
  const loadedImages = {};
  const uniqueIndices = [...new Set(layout.slots.map((s) => s.photoIndex))];
  await Promise.all(
    uniqueIndices.map(async (idx) => {
      const src = photos[idx];
      if (src) {
        try {
          loadedImages[idx] = await loadImage(src);
        } catch {
          loadedImages[idx] = null;
        }
      }
    })
  );

  // 3. Draw each photo into its slot with filter applied
  for (const slot of layout.slots) {
    const img = loadedImages[slot.photoIndex];
    ctx.save();
    if (img) {
      ctx.filter = filterCss || 'none';
      drawImageCover(ctx, img, slot.x, slot.y, slot.w, slot.h);
    } else {
      drawPlaceholderSlot(ctx, slot, slot.photoIndex);
    }
    ctx.restore();
  }

  // 4. Custom PNG overlay (if dropped in client/public/frames/) OR procedural foreground
  const customOverlay = await tryLoadCustomOverlay(layout.id, activeFrame.id);
  if (customOverlay) {
    ctx.drawImage(customOverlay, 0, 0, layout.width, layout.height);
  } else {
    switch (activeFrame.id) {
      case 'frame-1':
        drawFrame1Foreground(ctx, layout);
        break;
      case 'frame-2':
        drawFrame2Foreground(ctx, layout);
        break;
      case 'frame-3':
        drawFrame3Foreground(ctx, layout);
        break;
      case 'frame-4':
        drawFrame4Foreground(ctx, layout);
        break;
      case 'frame-5':
        drawFrame5Foreground(ctx, layout);
        break;
      default:
        drawFrame1Foreground(ctx, layout);
    }
  }

  ctx.restore();
  return canvas.toDataURL('image/png');
}

// ============================================================
// Offline Web Audio API Cues (Zero External Audio Files)
// ============================================================
let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playBeep(isFinal = false) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFinal ? 920 : 620, ctx.currentTime);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isFinal ? 0.18 : 0.11));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isFinal ? 0.19 : 0.12));
  } catch {
    // Ignore audio context restrictions
  }
}

export function playShutterSound() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.38, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  } catch {
    // Ignore audio context restrictions
  }
}
