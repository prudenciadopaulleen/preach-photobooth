import { PALETTE, getFrameById } from './layouts';

const overlayCache = new Map();

let fontsLoadPromise = null;

/**
 * Explicitly triggers loading of all bundled Fontsource families used by canvas frames
 * so the first preview/print render uses crisp display typography instead of fallbacks.
 */
export function ensureCanvasFontsLoaded() {
  if (fontsLoadPromise) return fontsLoadPromise;
  if (typeof document === 'undefined' || !document.fonts) {
    fontsLoadPromise = Promise.resolve();
    return fontsLoadPromise;
  }

  const fontSpecs = [
    '700 48px "Syne"',
    '800 72px "Syne"',
    '600 48px "Cormorant Garamond"',
    '700 64px "Cormorant Garamond"',
    'italic 700 64px "Cormorant Garamond"',
    '700 56px "Playfair Display"',
    '800 56px "Playfair Display"',
    '700 32px "Plus Jakarta Sans"',
    '800 32px "Plus Jakarta Sans"',
    '700 56px "Dancing Script"'
  ];

  fontsLoadPromise = Promise.all([
    document.fonts.ready.catch(() => {}),
    document.fonts.load
      ? Promise.allSettled(fontSpecs.map((spec) => document.fonts.load(spec)))
      : Promise.resolve()
  ]);
  return fontsLoadPromise;
}

function measureTrackedWidth(ctx, text, trackingPx = 0) {
  if (!text) return 0;
  if (!trackingPx) return ctx.measureText(text).width;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += trackingPx;
  }
  return total;
}

/**
 * Draws text with explicit horizontal letter-spacing (trackingPx),
 * honoring left, center, and right ctx.textAlign values.
 */
function drawTrackedText(ctx, text, x, y, trackingPx = 0) {
  if (!text) return;
  if (!trackingPx) {
    ctx.fillText(text, x, y);
    return;
  }
  const total = measureTrackedWidth(ctx, text, trackingPx);
  const align = ctx.textAlign || 'left';
  let curX = x;
  if (align === 'center') {
    curX = x - total / 2;
  } else if (align === 'right' || align === 'end') {
    curX = x - total;
  }

  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, curX, y);
    curX += ctx.measureText(ch).width + trackingPx;
  }
  ctx.restore();
}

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

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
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
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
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
function drawDiamondMark(ctx, cx, cy, r, fillStyle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.85, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFrame1Background(ctx, layout) {
  const { width: W, height: H, slots } = layout;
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

  // Tiny corner diamond ornaments inside cut-corners
  const dOff = pad + notch + (isWide ? 10 : 6);
  const dSize = isWide ? 7 : 5;
  drawDiamondMark(ctx, dOff, pad + (isWide ? 32 : 24), dSize, PALETTE.crimson);
  drawDiamondMark(ctx, W - dOff, pad + (isWide ? 32 : 24), dSize, PALETTE.crimson);
  drawDiamondMark(ctx, dOff, H - pad - (isWide ? 32 : 24), dSize, PALETTE.crimson);
  drawDiamondMark(ctx, W - dOff, H - pad - (isWide ? 32 : 24), dSize, PALETTE.crimson);

  // Clean crisp white inner mat bevel around each photo window
  const matPad = isWide ? 8 : 5;
  slots.forEach((slot) => {
    ctx.save();
    ctx.shadowColor = 'rgba(122, 10, 22, 0.14)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(slot.x - matPad, slot.y - matPad, slot.w + matPad * 2, slot.h + matPad * 2);
    ctx.restore();
  });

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

  // Top Header: Prominent centered Cormorant Garamond EXALT flanked by rules, stars & top-right QR badge
  const b = getSlotBounds(slots);
  const qrSize = isWide ? 66 : 46;
  const qrX = b.maxX - qrSize;
  const qrY = isWide ? 67 : 52;

  const topY = isWide ? 100 : 75;
  ctx.save();
  ctx.fillStyle = PALETTE.oxblood;
  ctx.font = `700 ${isWide ? 66 : 44}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'EXALT', W / 2, topY, isWide ? 11 : 7);

  const starOffset = isWide ? 176 : 112;
  const ruleInner = starOffset + (isWide ? 22 : 14);
  const ruleEnd = qrX - (isWide ? 24 : 16);
  const ruleLeftStart = W - ruleEnd;
  if (ruleEnd > W / 2 + ruleInner + 8) {
    ctx.strokeStyle = 'rgba(154, 41, 47, 0.45)';
    ctx.lineWidth = isWide ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(ruleLeftStart, topY - 1);
    ctx.lineTo(W / 2 - ruleInner, topY - 1);
    ctx.moveTo(W / 2 + ruleInner, topY - 1);
    ctx.lineTo(ruleEnd, topY - 1);
    ctx.stroke();
  }

  drawStar(ctx, W / 2 - starOffset, topY - 2, isWide ? 13 : 9, PALETTE.scarlet);
  drawStar(ctx, W / 2 + starOffset, topY - 2, isWide ? 13 : 9, PALETTE.scarlet);
  ctx.restore();

  drawCornerQrCode(ctx, qrX, qrY, qrSize, PALETTE.oxblood);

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
  ctx.font = `italic 700 ${isWide ? 58 : 36}px "Dancing Script", Georgia, cursive`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('The Anointed Generation', W / 2, isWide ? 1646 : 1650);

  ctx.fillStyle = PALETTE.crimson;
  ctx.font = `700 ${isWide ? 20 : 13.5}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  drawTrackedText(ctx, 'TAG YOUTH NIGHT  •  DECEMBER 12, 2026', W / 2, isWide ? 1708 : 1705, isWide ? 3.5 : 2);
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

  // Top Header Stamp: Double-layer stitched label with Cormorant Garamond EXALT
  ctx.save();
  const pillW = isWide ? 380 : 248;
  const pillH = isWide ? 66 : 46;
  const pillX = (W - pillW) / 2;
  const pillY = isWide ? 46 : 33;
  const pillMidY = pillY + pillH / 2;

  // Offset paper shadow layer
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, pillX + 5, pillY + 5, pillW, pillH, pillH / 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.oxblood;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();

  // Inner cream dashed stitch
  ctx.strokeStyle = 'rgba(244, 243, 241, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  drawRoundedRect(ctx, pillX + 5, pillY + 5, pillW - 10, pillH - 10, (pillH - 10) / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = PALETTE.offWhite;
  ctx.font = `700 ${isWide ? 42 : 28}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'EXALT', W / 2, pillMidY + 1, isWide ? 8 : 5);

  const spOffset = isWide ? 140 : 92;
  drawSparkle(ctx, W / 2 - spOffset, pillMidY, isWide ? 11 : 8, PALETTE.blushRose);
  drawSparkle(ctx, W / 2 + spOffset, pillMidY, isWide ? 11 : 8, PALETTE.blushRose);
  ctx.restore();

  const b = getSlotBounds(slots);
  const qrSize = isWide ? 66 : 46;
  const qrX = b.maxX + (isWide ? 8 : 4) - qrSize;
  const qrY = isWide ? 46 : 36;
  drawCornerQrCode(ctx, qrX, qrY, qrSize, '#640610');

  // Serrated washi tape accents on slot top corners + mini heart on Polaroid chin
  const padTop = isWide ? 16 : 11;
  const padBottom = isWide ? 28 : 22;
  slots.forEach((slot, idx) => {
    ctx.save();
    const tapeX = idx % 2 === 0 ? slot.x + 26 : slot.x + slot.w - 26;
    const tapeY = slot.y - padTop + 2;
    const tw = isWide ? 90 : 62;
    const th = isWide ? 18 : 16;
    const hw = tw / 2;
    const hh = th / 2;
    const teeth = 4;
    ctx.translate(tapeX, tapeY);
    ctx.rotate(idx % 2 === 0 ? -0.32 : 0.32);
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(233, 104, 103, 0.86)' : 'rgba(154, 41, 47, 0.82)';
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, -hh);
    for (let i = 0; i < teeth; i++) {
      const y1 = -hh + ((i + 0.5) / teeth) * th;
      const y2 = -hh + ((i + 1) / teeth) * th;
      ctx.lineTo(hw - 3, y1);
      ctx.lineTo(hw, y2);
    }
    ctx.lineTo(-hw, hh);
    for (let i = teeth; i > 0; i--) {
      const y1 = -hh + ((i - 0.5) / teeth) * th;
      const y2 = -hh + ((i - 1) / teeth) * th;
      ctx.lineTo(-hw + 3, y1);
      ctx.lineTo(-hw, y2);
    }
    ctx.closePath();
    ctx.fill();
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
  ctx.font = `700 ${isWide ? 36 : 24}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isWide) {
    drawTrackedText(ctx, 'TAG  •  The Anointed Generation', W / 2, cardY + 54, 1.5);
    ctx.fillStyle = PALETTE.crimson;
    ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    drawTrackedText(ctx, 'YOUTH NIGHT  •  DECEMBER 12, 2026', W / 2, cardY + 108, 3.5);
  } else {
    drawTrackedText(ctx, 'TAG • The Anointed', W / 2, cardY + 46, 0.8);
    drawTrackedText(ctx, 'Generation', W / 2, cardY + 78, 0.8);
    ctx.fillStyle = PALETTE.crimson;
    ctx.font = '700 13px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    drawTrackedText(ctx, 'DECEMBER 12, 2026', W / 2, cardY + 116, 2.5);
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
    // Tactile dark sprocket bevel
    ctx.fillStyle = 'rgba(38, 2, 6, 0.45)';
    drawRoundedRect(ctx, leftHoleX, y - 2, holeW, holeH, 5);
    ctx.fill();
    drawRoundedRect(ctx, rightHoleX, y - 2, holeW, holeH, 5);
    ctx.fill();

    ctx.fillStyle = PALETTE.offWhite;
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

  // Top Clapperboard Header: Syne geometric EXALT + [ REC • 12.12.26 ] + top-right QR badge
  const b = getSlotBounds(slots);
  const qrSize = isWide ? 66 : 46;
  const qrX = b.maxX - qrSize;
  const qrY = isWide ? 35 : 30;

  drawClapperboardIcon(ctx, isWide ? 102 : 76, isWide ? 40 : 33, isWide ? 1.35 : 1);
  ctx.save();
  const topMidY = isWide ? 68 : 53;
  ctx.fillStyle = PALETTE.offWhite;
  ctx.font = `800 ${isWide ? 54 : 34}px "Syne", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'EXALT', isWide ? 172 : 124, topMidY, isWide ? 7 : 4);

  const badgeRight = qrX - (isWide ? 24 : 16);
  ctx.fillStyle = PALETTE.offWhite;
  ctx.font = `700 ${isWide ? 18 : 12.5}px "Courier New", monospace`;
  ctx.textAlign = 'right';
  drawTrackedText(ctx, 'REC 12.12.26', badgeRight, topMidY, isWide ? 2 : 1);

  const recTextW = measureTrackedWidth(ctx, 'REC 12.12.26', isWide ? 2 : 1);
  const dotX = badgeRight - recTextW - (isWide ? 18 : 13);
  ctx.fillStyle = PALETTE.scarlet;
  ctx.beginPath();
  ctx.arc(dotX, topMidY - 1, isWide ? 7 : 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCornerQrCode(ctx, qrX, qrY, qrSize, PALETTE.offWhite);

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
    ctx.font = '700 32px "Syne", "Plus Jakarta Sans", sans-serif';
    drawTrackedText(ctx, 'THE ANOINTED GENERATION', W / 2, 1648, 3);
    ctx.fillStyle = PALETTE.blushRose;
    ctx.font = '700 20px "Courier New", monospace';
    drawTrackedText(ctx, '• DECEMBER 12, 2026 •', W / 2, 1704, 3);
  } else {
    ctx.font = '700 20px "Syne", "Plus Jakarta Sans", sans-serif';
    drawTrackedText(ctx, 'THE ANOINTED', W / 2, 1660, 1.5);
    drawTrackedText(ctx, 'GENERATION', W / 2, 1690, 1.5);
    ctx.fillStyle = PALETTE.blushRose;
    ctx.font = '700 14.5px "Courier New", monospace';
    drawTrackedText(ctx, '• DEC 12, 2026 •', W / 2, 1732, 2);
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

  // Top Header: Cormorant Garamond EXALT + tracked code caption opposite compact top-right QR badge
  ctx.save();
  ctx.fillStyle = '#F4F3F1';
  ctx.font = `700 ${isWide ? 72 : 46}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'EXALT', leftMargin, isWide ? 72 : 48, isWide ? 8 : 5);

  ctx.fillStyle = 'rgba(239, 231, 220, 0.72)';
  ctx.font = `600 ${isWide ? 15 : 10.5}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  drawTrackedText(ctx, 'CODE · 121226', leftMargin, isWide ? 120 : 84, isWide ? 4 : 2.5);
  ctx.restore();

  const qrSize = isWide ? 66 : 48;
  const qrX = rightEdge - qrSize;
  const qrY = isWide ? 48 : 38;
  drawCornerQrCode(ctx, qrX, qrY, qrSize, '#F4F3F1');

  // Asymmetrical Edge-Bleed Cream Starbursts (outside photo windows & clear of QR quiet zone)
  const burstR = isWide ? 58 : 38;
  [
    [W - 4, H * 0.2],
    [4, H * 0.31],
    [W - 4, H * 0.59],
    [4, H * 0.72],
    [W - (isWide ? 140 : 78), H - 4]
  ].forEach(([bx, by]) => drawModStarburst(ctx, bx, by, burstR, cream));

  // Bottom Editorial Footer: staggered crimson YOUTH + cream NIGHT + DECEMBER 12, 2026
  ctx.save();
  ctx.textBaseline = 'middle';

  // Line 1: YOUTH (crimson display serif)
  ctx.save();
  ctx.translate(leftMargin, isWide ? 1616 : 1626);
  ctx.fillStyle = '#C93832';
  ctx.font = `700 ${isWide ? 96 : 62}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'left';
  drawTrackedText(ctx, 'YOUTH', 0, 0, isWide ? 6 : 4);
  ctx.restore();

  // Line 2: NIGHT (italic cream editorial contrast, staggered right)
  ctx.save();
  ctx.translate(rightEdge - (isWide ? 8 : 4), isWide ? 1698 : 1692);
  ctx.fillStyle = cream;
  ctx.font = `italic 700 ${isWide ? 96 : 62}px "Cormorant Garamond", "Playfair Display", Georgia, serif`;
  ctx.textAlign = 'right';
  drawTrackedText(ctx, 'NIGHT', 0, 0, isWide ? 6 : 4);
  ctx.restore();

  // Date caption underneath with clean tracking
  ctx.fillStyle = 'rgba(239, 231, 220, 0.88)';
  ctx.font = `600 ${isWide ? 22 : 15}px "Plus Jakarta Sans", "Segoe UI", sans-serif`;
  ctx.textAlign = 'left';
  drawTrackedText(ctx, 'DECEMBER 12, 2026', leftMargin, isWide ? 1756 : 1748, isWide ? 5.5 : 3.5);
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

// Exact 33x33 QR bitmatrix decoded from user-provided QR graphic
const EXALT_QR_MATRIX = [
  '111111100110010001100101001111111',
  '100000100000010011011110101000001',
  '101110101100000100011010101011101',
  '101110100100111001111101101011101',
  '101110101100001000111000101011101',
  '100000101100110001110000001000001',
  '111111101010101010101010101111111',
  '000000000000001101100101000000000',
  '010010101011011111011110110110100',
  '110101011010011000101001010001101',
  '101111110110110111001111010001010',
  '101000011001000101110100110000011',
  '001100100000100010101001101001000',
  '010010001110111010010010011101100',
  '100100100011100100110010011101010',
  '101110001111011001111100111110000',
  '101100110001100110101111101010110',
  '100000001110001011000101100001110',
  '100011100110011011101001100101000',
  '100110001001110010111010110100010',
  '000111100010011100100010101101000',
  '101000010010100010111000111100110',
  '001010100001100011101101010110010',
  '000101001011110111100101011110001',
  '111000100011101000111111111110111',
  '000000001001101000100001100010110',
  '111111100011100000001110101011010',
  '100000100010000100011100100010011',
  '101110101111101000101000111111000',
  '101110100111100000010011001111110',
  '101110100000111101110010011110100',
  '100000101001000110011111000000000',
  '111111100011100011001111100001101'
];

/**
 * Renders a crisp, borderless snapped-grid QR code directly on the frame in moduleColor.
 */
function drawCornerQrCode(ctx, x, y, size, moduleColor = '#141213') {
  const mod = size / 33;
  ctx.save();
  ctx.fillStyle = moduleColor;

  for (let r = 0; r < 33; r++) {
    const row = EXALT_QR_MATRIX[r];
    const y0 = Math.round(y + r * mod);
    const y1 = Math.round(y + (r + 1) * mod);
    const h = Math.max(1, y1 - y0);

    let c = 0;
    while (c < 33) {
      if (row[c] !== '1') {
        c++;
        continue;
      }
      const c0 = c;
      while (c < 33 && row[c] === '1') {
        c++;
      }
      const c1 = c - 1;
      const x0 = Math.round(x + c0 * mod);
      const x1 = Math.round(x + (c1 + 1) * mod);
      ctx.fillRect(x0, y0, Math.max(1, x1 - x0), h);
    }
  }
  ctx.restore();
}

// ============================================================
// FRAME 5: EXALT Prism (Iridescent Glow & Obsidian Matte)
// Works cleanly for both 2x6 (600x1800) and 4x6 (1200x1800)
// ============================================================
const PRISM_CORAL = '#F2877A';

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

function fitFontSize(
  ctx,
  text,
  weight,
  startSize,
  minSize,
  maxWidth,
  fontFamily = '"Plus Jakarta Sans", "Segoe UI", sans-serif',
  trackingPx = 0
) {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (measureTrackedWidth(ctx, text, trackingPx) <= maxWidth) break;
    size -= 1;
  }
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  return size;
}

function drawChromeFlare(ctx, cx, cy, r, color = '#FFFFFF') {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft radiant halo
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.45);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  halo.addColorStop(0.35, 'rgba(242, 135, 122, 0.35)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Sharp 4-point optical star spikes
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.quadraticCurveTo(r * 0.11, -r * 0.11, r * 1.35, 0);
  ctx.quadraticCurveTo(r * 0.11, r * 0.11, 0, r * 1.15);
  ctx.quadraticCurveTo(-r * 0.11, r * 0.11, -r * 1.35, 0);
  ctx.quadraticCurveTo(-r * 0.11, -r * 0.11, 0, -r * 1.15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFrame5Background(ctx, layout) {
  const { width: W, height: H } = layout;
  const base = Math.max(W, H * 0.5);

  ctx.fillStyle = '#0D0A0B';
  ctx.fillRect(0, 0, W, H);

  // Soft iridescent ambient aura blobs
  const blobs = [
    [0.98, 0.15, 0.52, '46, 170, 120', 0.68],
    [0.84, 0.32, 0.48, '224, 53, 43', 0.78],
    [1.04, 0.54, 0.54, '110, 80, 220', 0.72],
    [0.72, 0.8, 0.56, '240, 150, 60', 0.68],
    [0.12, 0.96, 0.52, '60, 120, 230', 0.56],
    [0.96, 0.95, 0.45, '233, 104, 103', 0.72],
    [-0.04, 0.44, 0.34, '154, 41, 47', 0.55]
  ];
  for (const [fx, fy, rf, rgb, a] of blobs) {
    const cx = fx * W;
    const cy = fy * H;
    const r = rf * base;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(0.55, `rgba(${rgb}, ${a * 0.32})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Sweeping chromatic prism light-leak ribbons along the right edge with feathered zero-alpha borders
  ctx.save();
  ctx.translate(W * 0.88, H * 0.45);
  ctx.rotate(-0.24);
  const ribbon = ctx.createLinearGradient(-W * 0.16, 0, W * 0.22, 0);
  ribbon.addColorStop(0, 'rgba(46, 170, 120, 0)');
  ribbon.addColorStop(0.25, 'rgba(46, 170, 120, 0.24)');
  ribbon.addColorStop(0.5, 'rgba(224, 53, 43, 0.2)');
  ribbon.addColorStop(0.75, 'rgba(110, 80, 220, 0.24)');
  ribbon.addColorStop(1, 'rgba(60, 120, 230, 0)');
  ctx.fillStyle = ribbon;
  ctx.fillRect(-W * 0.16, -H * 0.62, W * 0.38, H * 1.24);
  ctx.restore();

  // Studio vignette keeping center/left deeply legible for typography
  const shade = ctx.createLinearGradient(0, 0, W * 0.78, 0);
  shade.addColorStop(0, 'rgba(13, 10, 11, 0.78)');
  shade.addColorStop(1, 'rgba(13, 10, 11, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  drawPaperGrain(ctx, W, H, 0.055, 1212);
}

function drawFrame5Foreground(ctx, layout) {
  const { width: W, height: H, slots } = layout;
  const isWide = W >= 1000;
  const b = getSlotBounds(slots);
  const contentW = b.maxX - b.minX;

  // Crisp double glassmorphic hairline around each photo slot
  slots.forEach((slot) => {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = isWide ? 3 : 2;
    ctx.strokeRect(slot.x, slot.y, slot.w, slot.h);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.strokeRect(slot.x + (isWide ? 6 : 4), slot.y + (isWide ? 6 : 4), slot.w - (isWide ? 12 : 8), slot.h - (isWide ? 12 : 8));
    ctx.restore();
  });

  // Top Header: Geometric Syne "EXALT" with wide tracking + flares, capped rules & top-right QR badge
  const qrSize = isWide ? 66 : 46;
  const qrX = b.maxX - qrSize;
  const qrY = Math.round((b.minY - qrSize) / 2);

  ctx.save();
  const headerY = b.minY / 2 + 2;
  const headerTrack = isWide ? 14 : 9;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 16;
  ctx.font = `800 ${isWide ? 72 : 42}px "Syne", "Plus Jakarta Sans", sans-serif`;
  drawTrackedText(ctx, 'EXALT', W / 2, headerY, headerTrack);

  const titleHalfW = measureTrackedWidth(ctx, 'EXALT', headerTrack) / 2;
  const flareGap = isWide ? 38 : 24;
  const ruleSpan = isWide ? 115 : 54;
  const leftFlareX = Math.max(b.minX + 14, W / 2 - titleHalfW - flareGap);
  const rightFlareX = Math.min(b.maxX - 14, W / 2 + titleHalfW + flareGap);

  const flarePad = isWide ? 14 : 10;
  const maxRightRuleEnd = qrX - (isWide ? 24 : 16);
  const actualRuleSpan = Math.max(0, Math.min(ruleSpan, maxRightRuleEnd - (rightFlareX + flarePad)));

  if (actualRuleSpan > 12) {
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftFlareX - flarePad - actualRuleSpan, headerY - 1);
    ctx.lineTo(leftFlareX - flarePad, headerY - 1);
    ctx.moveTo(rightFlareX + flarePad, headerY - 1);
    ctx.lineTo(rightFlareX + flarePad + actualRuleSpan, headerY - 1);
    ctx.stroke();
  }

  ctx.shadowColor = 'transparent';
  drawChromeFlare(ctx, leftFlareX, headerY - 1, isWide ? 10 : 7, '#FFFFFF');
  drawChromeFlare(ctx, rightFlareX, headerY - 1, isWide ? 10 : 7, '#FFFFFF');
  ctx.restore();

  drawCornerQrCode(ctx, qrX, qrY, qrSize, '#FFFFFF');

  // Bottom Footer: Divider + chrome flare + tracked "THE ANOINTED GENERATION" + "DECEMBER 12, 2026"
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const footerMidY = b.maxY + (H - b.maxY) / 2 + (isWide ? 4 : 6);
  const dividerY = b.maxY + (isWide ? 38 : 26);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(b.minX + (isWide ? 110 : 48), dividerY);
  ctx.lineTo(b.maxX - (isWide ? 110 : 48), dividerY);
  ctx.stroke();
  drawChromeFlare(ctx, W / 2, dividerY, isWide ? 8 : 6, '#FFFFFF');

  const tagTrack = isWide ? 6 : 3.2;
  fitFontSize(
    ctx,
    'THE ANOINTED GENERATION',
    700,
    isWide ? 28 : 17.5,
    11,
    contentW - (isWide ? 40 : 12),
    '"Plus Jakarta Sans", "Segoe UI", sans-serif',
    tagTrack
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 10;
  drawTrackedText(ctx, 'THE ANOINTED GENERATION', W / 2, footerMidY - (isWide ? 14 : 10), tagTrack);

  const dateTrack = isWide ? 7.5 : 4.2;
  fitFontSize(
    ctx,
    'DECEMBER 12, 2026',
    600,
    isWide ? 19 : 13,
    9.5,
    contentW - (isWide ? 40 : 12),
    '"Plus Jakarta Sans", "Segoe UI", sans-serif',
    dateTrack
  );
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = PRISM_CORAL;
  drawTrackedText(ctx, 'DECEMBER 12, 2026', W / 2, footerMidY + (isWide ? 28 : 22), dateTrack);

  drawChromeFlare(ctx, b.minX + (isWide ? 22 : 12), footerMidY + 4, isWide ? 7 : 5, 'rgba(255,255,255,0.75)');
  drawChromeFlare(ctx, b.maxX - (isWide ? 22 : 12), footerMidY + 4, isWide ? 7 : 5, 'rgba(255,255,255,0.75)');
  ctx.restore();
}

function drawPlaceholderSlot(ctx, slot, index, frameId) {
  const isDarkTheme = frameId === 'frame-3' || frameId === 'frame-4' || frameId === 'frame-5';
  ctx.save();

  if (isDarkTheme) {
    ctx.fillStyle = frameId === 'frame-3' ? '#3E080F' : '#181416';
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);

    const glow = ctx.createRadialGradient(
      slot.x + slot.w * 0.5,
      slot.y + slot.h * 0.5,
      0,
      slot.x + slot.w * 0.5,
      slot.y + slot.h * 0.5,
      Math.max(slot.w, slot.h) * 0.65
    );
    glow.addColorStop(0, frameId === 'frame-3' ? 'rgba(233, 104, 103, 0.14)' : 'rgba(255, 255, 255, 0.06)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
    ctx.fillStyle = glow;
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);

    ctx.strokeStyle = frameId === 'frame-3' ? 'rgba(244, 243, 241, 0.35)' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(slot.x + 1, slot.y + 1, slot.w - 2, slot.h - 2);

    ctx.fillStyle = frameId === 'frame-5' ? 'rgba(255, 255, 255, 0.72)' : 'rgba(244, 243, 241, 0.72)';
    ctx.font = '700 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, `POSE ${index + 1}`, slot.x + slot.w / 2, slot.y + slot.h / 2, 4);
  } else {
    ctx.fillStyle = '#EAE0DE';
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);

    ctx.strokeStyle = PALETTE.blushRose;
    ctx.lineWidth = 3;
    ctx.strokeRect(slot.x + 1, slot.y + 1, slot.w - 2, slot.h - 2);

    ctx.fillStyle = PALETTE.crimson;
    ctx.font = '700 23px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, `POSE ${index + 1}`, slot.x + slot.w / 2, slot.y + slot.h / 2, 3.5);
  }

  ctx.restore();
}

function parseFilterOps(filterCss) {
  if (!filterCss || filterCss === 'none') return [];
  const ops = [];
  const regex = /([a-z-]+)\(([^)]+)\)/gi;
  let match;
  while ((match = regex.exec(filterCss)) !== null) {
    const fn = match[1].toLowerCase();
    const raw = match[2].trim();
    const num = parseFloat(raw);
    if (Number.isNaN(num)) continue;
    const val = raw.endsWith('%') ? num / 100 : num;
    ops.push({ fn, val });
  }
  return ops;
}

/**
 * Draws a cropped photo and applies CSS-equivalent color filters via pixel buffer
 * so all 6 filters work identically on iOS Safari, WebKit, and desktop browsers.
 */
function drawFilteredImageCover(ctx, img, x, y, w, h, filterCss, scale = 1) {
  const ops = parseFilterOps(filterCss);
  if (ops.length === 0) {
    drawImageCover(ctx, img, x, y, w, h);
    return;
  }

  const sw = Math.max(1, Math.round(w * scale));
  const sh = Math.max(1, Math.round(h * scale));
  const off = document.createElement('canvas');
  off.width = sw;
  off.height = sh;
  const octx = off.getContext('2d');
  drawImageCover(octx, img, 0, 0, sw, sh);

  const imgData = octx.getImageData(0, 0, sw, sh);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    for (let k = 0; k < ops.length; k++) {
      const { fn, val } = ops[k];
      if (fn === 'grayscale') {
        const amt = Math.min(1, Math.max(0, val));
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = r * (1 - amt) + lum * amt;
        g = g * (1 - amt) + lum * amt;
        b = b * (1 - amt) + lum * amt;
      } else if (fn === 'sepia') {
        const amt = Math.min(1, Math.max(0, val));
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = r * (1 - amt) + sr * amt;
        g = g * (1 - amt) + sg * amt;
        b = b * (1 - amt) + sb * amt;
      } else if (fn === 'brightness') {
        r *= val;
        g *= val;
        b *= val;
      } else if (fn === 'contrast') {
        r = (r - 128) * val + 128;
        g = (g - 128) * val + 128;
        b = (b - 128) * val + 128;
      } else if (fn === 'saturate') {
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = lum + (r - lum) * val;
        g = lum + (g - lum) * val;
        b = lum + (b - lum) * val;
      }
    }

    data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  octx.putImageData(imgData, 0, 0);
  ctx.drawImage(off, x, y, w, h);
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
  try {
    await ensureCanvasFontsLoaded();
  } catch {
    // Proceed with fallback fonts if font loading API errors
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
      drawFilteredImageCover(ctx, img, slot.x, slot.y, slot.w, slot.h, filterCss, scale);
    } else {
      drawPlaceholderSlot(ctx, slot, slot.photoIndex, activeFrame.id);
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
