// High-Resolution Photostrip Canvas Compositor
class PhotoboothCanvasRenderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  // Apply real-time pixel filters to an image
  applyFilterToImage(imgSource, filterName) {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = imgSource.naturalWidth || imgSource.width || 800;
    tempCanvas.height = imgSource.naturalHeight || imgSource.height || 600;
    const tempCtx = tempCanvas.getContext('2d');

    // Draw source
    tempCtx.drawImage(imgSource, 0, 0, tempCanvas.width, tempCanvas.height);

    if (filterName === 'original') {
      return tempCanvas;
    }

    const imgData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
    const d = imgData.data;
    const len = d.length;

    if (filterName === 'retro-90s') {
      // 90s disposable camera: warm amber shift, lifted blacks, slight grain, vignette
      for (let i = 0; i < len; i += 4) {
        let r = d[i], g = d[i + 1], b = d[i + 2];
        // Lift shadows (faded blacks)
        r = r * 0.9 + 25;
        g = g * 0.85 + 20;
        b = b * 0.75 + 15;
        // Warm saturation boost
        r = Math.min(255, r * 1.12);
        g = Math.min(255, g * 1.05);
        b = Math.min(255, b * 0.92);
        // Noise
        const noise = (Math.random() - 0.5) * 14;
        d[i] = Math.max(0, Math.min(255, r + noise));
        d[i + 1] = Math.max(0, Math.min(255, g + noise));
        d[i + 2] = Math.max(0, Math.min(255, b + noise));
      }
    } else if (filterName === 'sepia') {
      // Classic nostalgic warm sepia
      for (let i = 0; i < len; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const tr = (r * 0.393) + (g * 0.769) + (b * 0.189);
        const tg = (r * 0.349) + (g * 0.686) + (b * 0.168);
        const tb = (r * 0.272) + (g * 0.534) + (b * 0.131);
        d[i] = Math.min(255, tr * 1.05);
        d[i + 1] = Math.min(255, tg * 0.98);
        d[i + 2] = Math.min(255, tb * 0.85);
      }
    } else if (filterName === 'grainy-bw') {
      // High contrast grainy B&W Noir (matching Media 3 reference)
      for (let i = 0; i < len; i += 4) {
        const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        // S-curve contrast
        let contrastGray = gray < 128 
          ? (Math.pow(gray / 128, 1.3) * 128) 
          : (255 - Math.pow((255 - gray) / 128, 1.3) * 128);
        // Film grain
        const grain = (Math.random() - 0.5) * 26;
        const val = Math.max(0, Math.min(255, contrastGray + grain));
        d[i] = val;
        d[i + 1] = val;
        d[i + 2] = val;
      }
    } else if (filterName === 'holy-glow') {
      // Golden Hour / Holy Glow: warm radiant skin tones and soft bloom
      for (let i = 0; i < len; i += 4) {
        let r = d[i], g = d[i + 1], b = d[i + 2];
        r = Math.min(255, r * 1.15 + 15);
        g = Math.min(255, g * 1.08 + 10);
        b = Math.min(255, b * 0.95);
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
      }
    } else if (filterName === 'analog-film') {
      // 35mm film curve with subtle teal-orange vibe
      for (let i = 0; i < len; i += 4) {
        let r = d[i], g = d[i + 1], b = d[i + 2];
        r = Math.min(255, r * 1.08 + 10);
        g = Math.min(255, g * 1.02);
        b = Math.min(255, b * 1.04 + 8);
        const grain = (Math.random() - 0.5) * 10;
        d[i] = Math.max(0, Math.min(255, r + grain));
        d[i + 1] = Math.max(0, Math.min(255, g + grain));
        d[i + 2] = Math.max(0, Math.min(255, b + grain));
      }
    } else if (filterName === 'vibrant') {
      // Punchy vibrant colors
      for (let i = 0; i < len; i += 4) {
        let r = d[i], g = d[i + 1], b = d[i + 2];
        const avg = (r + g + b) / 3;
        r = Math.min(255, avg + (r - avg) * 1.35);
        g = Math.min(255, avg + (g - avg) * 1.35);
        b = Math.min(255, avg + (b - avg) * 1.35);
        d[i] = Math.max(0, r);
        d[i + 1] = Math.max(0, g);
        d[i + 2] = Math.max(0, b);
      }
    }

    tempCtx.putImageData(imgData, 0, 0);

    // Add subtle vignette
    if (['retro-90s', 'grainy-bw', 'sepia'].includes(filterName)) {
      const grad = tempCtx.createRadialGradient(
        tempCanvas.width / 2, tempCanvas.height / 2, tempCanvas.width * 0.35,
        tempCanvas.width / 2, tempCanvas.height / 2, tempCanvas.width * 0.75
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.35)');
      tempCtx.fillStyle = grad;
      tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
    }

    return tempCanvas;
  }

  // Draw acoustic guitar vector motif (Pubmat inspired)
  drawAcousticGuitar(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);

    // Guitar neck
    ctx.fillStyle = '#4a2c16';
    ctx.fillRect(42, -55, 16, 65);

    // Headstock
    ctx.beginPath();
    ctx.roundRect(40, -80, 20, 26, 4);
    ctx.fill();

    // Tuning pegs
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(34, -75, 6, 4);
    ctx.fillRect(34, -65, 6, 4);
    ctx.fillRect(60, -75, 6, 4);
    ctx.fillRect(60, -65, 6, 4);

    // Guitar body (figure 8)
    ctx.fillStyle = '#b86b32';
    ctx.strokeStyle = '#4a2511';
    ctx.lineWidth = 4;

    // Upper bout
    ctx.beginPath();
    ctx.arc(50, 20, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lower bout
    ctx.beginPath();
    ctx.arc(50, 60, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soundhole
    ctx.beginPath();
    ctx.arc(50, 26, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#2b1408';
    ctx.fill();
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bridge
    ctx.fillStyle = '#3a1e0d';
    ctx.fillRect(36, 65, 28, 7);

    // Strings
    ctx.strokeStyle = '#f5e8d3';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(46, -70); ctx.lineTo(46, 68);
    ctx.moveTo(48, -70); ctx.lineTo(48, 68);
    ctx.moveTo(50, -70); ctx.lineTo(50, 68);
    ctx.moveTo(52, -70); ctx.lineTo(52, 68);
    ctx.moveTo(54, -70); ctx.lineTo(54, 68);
    ctx.stroke();

    ctx.restore();
  }

  // Draw musical notes
  drawMusicNotes(ctx, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;

    // First note head
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.35, size * 0.25, -Math.PI / 6, 0, Math.PI * 2);
    ctx.fill();

    // Second note head
    ctx.beginPath();
    ctx.ellipse(size * 0.8, -size * 0.15, size * 0.35, size * 0.25, -Math.PI / 6, 0, Math.PI * 2);
    ctx.fill();

    // Stems
    ctx.beginPath();
    ctx.moveTo(size * 0.25, -size * 0.1);
    ctx.lineTo(size * 0.25, -size * 0.9);
    ctx.moveTo(size * 1.05, -size * 0.25);
    ctx.lineTo(size * 1.05, -size * 1.05);
    ctx.stroke();

    // Beam connecting
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(size * 0.25, -size * 0.85);
    ctx.lineTo(size * 1.05, -size * 1.0);
    ctx.stroke();

    ctx.restore();
  }

  // Render Stickers in designated non-overlapping perimeter badge positions
  drawStickersBadges(ctx, stickers, W, H) {
    if (!stickers || stickers.length === 0) return;

    // Fixed perimeter badge slots that do not obscure photos or primary titles
    const slots = [
      { x: W - 150, y: 75, angle: 0.04 },             // Top Right
      { x: 150, y: 75, angle: -0.04 },              // Top Left
      { x: 170, y: H - 520, angle: -0.05 },          // Lower Left Above Footer
      { x: W - 170, y: H - 520, angle: 0.05 }        // Lower Right Above Footer
    ];

    stickers.slice(0, 4).forEach((st, idx) => {
      const slot = slots[idx];
      if (!slot) return;
      ctx.save();
      ctx.translate(slot.x, slot.y);
      ctx.rotate(slot.angle);

      const label = st.text || st;
      ctx.font = 'bold 26px "Trebuchet MS", Arial, sans-serif';
      const textWidth = ctx.measureText ? ctx.measureText(label).width : 100;
      const pillW = textWidth + 44;
      const pillH = 46;

      // Badge shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;

      // Badge enamel background
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 23);
      } else if (typeof ctx.rect === 'function') {
        ctx.rect(-pillW / 2, -pillH / 2, pillW, pillH);
      }
      ctx.fill();

      // Badge metallic rim
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#d4af37'; // Warm gold metallic border
      ctx.stroke();

      // Badge inner text
      ctx.fillStyle = '#2d180d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);

      ctx.restore();
    });
  }

  // Main Render Function: takes photos array, template, filter, metadata
  async renderPhotostrip({
    photos,             // Array of Image elements
    template = 'tag-exalt',
    filter = 'original',
    layout = 'classic-4',
    sessionInfo = {},
    stickers = [],
    customColor = null
  }) {
    // Process photos with filter
    const filteredPhotos = photos.map(p => this.applyFilterToImage(p, filter));

    if (layout === 'grid-2x2') {
      return this.renderGrid2x2(filteredPhotos, template, sessionInfo, stickers, customColor);
    } else if (layout === 'wide-3') {
      return this.renderWide3(filteredPhotos, template, sessionInfo, stickers, customColor);
    } else if (layout === 'twin-strip') {
      return this.renderTwinStrip(filteredPhotos, template, sessionInfo, stickers, customColor);
    } else {
      // Default: classic-4
      return this.renderClassic4(filteredPhotos, template, sessionInfo, stickers, customColor);
    }
  }

  // Render Classic 4-Photo Vertical Strip (1200 x 3600 px)
  renderClassic4(photos, template, meta, stickers, customColor) {
    const W = 1200;
    const H = 3600;
    this.canvas.width = W;
    this.canvas.height = H;
    const ctx = this.ctx;

    // Theme Backgrounds
    if (template === 'tag-exalt') {
      // Retro Pubmat Kraft Amber
      ctx.fillStyle = customColor || '#e6d3be';
      ctx.fillRect(0, 0, W, H);

      // Kraft texture speckles
      for (let i = 0; i < 400; i++) {
        const sx = Math.random() * W;
        const sy = Math.random() * H;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(80, 50, 20, 0.05)' : 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(sx, sy, Math.random() * 3 + 1, Math.random() * 3 + 1);
      }
    } else if (template === 'ticket-stub') {
      // Deep burgundy theater ticket
      ctx.fillStyle = customColor || '#4a121a';
      ctx.fillRect(0, 0, W, H);

      // Scalloped perforated ticket cuts on left and right borders
      const cutRadius = 24;
      const numCuts = 32;
      const cutStep = H / numCuts;
      ctx.fillStyle = '#18120d'; // Outside color
      for (let y = cutStep / 2; y < H; y += cutStep) {
        ctx.beginPath();
        ctx.arc(0, y, cutRadius, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W, y, cutRadius, Math.PI / 2, -Math.PI / 2);
        ctx.fill();
      }

      // Ticket inner border line
      ctx.strokeStyle = '#d9b38c';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(50, 40, W - 100, H - 80);
      ctx.setLineDash([]);
    } else if (template === 'classic-90s') {
      // Wood Grain / Analog 90s booth
      ctx.fillStyle = customColor || '#2c1e15';
      ctx.fillRect(0, 0, W, H);
    } else if (template === 'heavenly-grace') {
      // Pearl white & Gold
      ctx.fillStyle = customColor || '#faf8f5';
      ctx.fillRect(0, 0, W, H);
      // Gold thin border
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 6;
      ctx.strokeRect(40, 40, W - 80, H - 80);
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, W - 96, H - 96);
    } else if (template === 'christmas') {
      ctx.fillStyle = customColor || '#751a24';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#e6c367';
      ctx.lineWidth = 8;
      ctx.strokeRect(45, 45, W - 90, H - 90);
    } else {
      // Minimal
      ctx.fillStyle = customColor || '#1f1f1f';
      ctx.fillRect(0, 0, W, H);
    }

    // Photo Geometry
    const photoCount = Math.min(4, photos.length);
    const topMargin = template === 'ticket-stub' ? 360 : 160;
    const bottomMargin = 560;
    const sideMargin = template === 'ticket-stub' ? 110 : 80;
    const photoW = W - (sideMargin * 2);
    const photoH = (H - topMargin - bottomMargin - (photoCount - 1) * 45) / photoCount;

    // Draw Photos
    for (let i = 0; i < photoCount; i++) {
      const py = topMargin + i * (photoH + 45);

      // Photo frame shadow / border
      if (template === 'tag-exalt') {
        ctx.fillStyle = '#fffdfa';
        ctx.fillRect(sideMargin - 12, py - 12, photoW + 24, photoH + 24);
        ctx.strokeStyle = '#3e2415';
        ctx.lineWidth = 3;
        ctx.strokeRect(sideMargin - 12, py - 12, photoW + 24, photoH + 24);
      } else if (template === 'ticket-stub') {
        ctx.fillStyle = '#fffdf7';
        ctx.fillRect(sideMargin - 14, py - 14, photoW + 28, photoH + 28);
        ctx.strokeStyle = '#68252d';
        ctx.lineWidth = 3;
        ctx.strokeRect(sideMargin - 14, py - 14, photoW + 28, photoH + 28);
      } else if (template === 'classic-90s') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sideMargin - 16, py - 16, photoW + 32, photoH + 32);
      } else if (template === 'heavenly-grace') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sideMargin - 10, py - 10, photoW + 20, photoH + 20);
        ctx.strokeStyle = '#e5d19a';
        ctx.lineWidth = 2;
        ctx.strokeRect(sideMargin - 10, py - 10, photoW + 20, photoH + 20);
      }

      // Draw filtered image (Aspect fill)
      const img = photos[i];
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sideMargin, py, photoW, photoH);
        ctx.clip();

        // Calculate aspect fill
        const imgAspect = img.width / img.height;
        const targetAspect = photoW / photoH;
        let dw, dh, dx, dy;
        if (imgAspect > targetAspect) {
          dh = photoH;
          dw = photoH * imgAspect;
          dx = sideMargin - (dw - photoW) / 2;
          dy = py;
        } else {
          dw = photoW;
          dh = photoW / imgAspect;
          dx = sideMargin;
          dy = py - (dh - photoH) / 2;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();
      }
    }

    // Header & Footer Design Banners
    if (template === 'tag-exalt') {
      // Header: small acoustic note
      this.drawMusicNotes(ctx, W / 2 - 120, 95, 24, '#7c4826');
      this.drawMusicNotes(ctx, W / 2 + 100, 95, 24, '#7c4826');
      ctx.textAlign = 'center';
      ctx.font = 'bold 36px "Trebuchet MS", Arial, sans-serif';
      ctx.fillStyle = '#7c4826';
      ctx.fillText('DEC 12', W / 2, 70);

      ctx.font = '900 68px "Impact", "Arial Black", sans-serif';
      ctx.fillStyle = '#d46522';
      ctx.strokeStyle = '#3e2415';
      ctx.lineWidth = 6;
      ctx.strokeText('EXALT', W / 2, 135);
      ctx.fillText('EXALT', W / 2, 135);

      // Footer Banner
      const footerY = H - 470;
      this.drawAcousticGuitar(ctx, 160, footerY + 110, 180);
      this.drawMusicNotes(ctx, 330, footerY + 60, 36, '#8b4d24');
      this.drawMusicNotes(ctx, 880, footerY + 80, 32, '#8b4d24');

      ctx.textAlign = 'center';
      ctx.font = '900 52px "Arial Black", sans-serif';
      ctx.fillStyle = '#c9541a';
      ctx.strokeStyle = '#381e0f';
      ctx.lineWidth = 5;
      ctx.strokeText('LAST FELLOWSHIP', 640, footerY + 95);
      ctx.fillText('LAST FELLOWSHIP', 640, footerY + 95);

      ctx.font = 'bold 38px "Arial Black", sans-serif';
      ctx.fillStyle = '#4a2916';
      ctx.fillText('OF THE YEAR!', 640, footerY + 148);

      ctx.font = 'bold 32px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#8f4b23';
      ctx.fillText('TAG - The Anointed Generation', 640, footerY + 200);

      // Participant attribution
      ctx.fillStyle = '#2d180d';
      ctx.font = 'italic 26px Georgia, serif';
      const attendeeText = meta.names || 'Fellowship Guests';
      const ministryText = meta.ministry ? (' • ' + meta.ministry) : '';
      ctx.fillText(attendeeText + ministryText, W / 2, footerY + 280);

      if (meta.dedication) {
        ctx.font = 'italic 22px Georgia, serif';
        ctx.fillStyle = '#6e3c1d';
        ctx.fillText('"' + meta.dedication + '"', W / 2, footerY + 325);
      }

      ctx.font = '20px monospace';
      ctx.fillStyle = '#8c6751';
      ctx.fillText(meta.displayDate || new Date().toLocaleDateString(), W / 2, footerY + 375);
    } else if (template === 'ticket-stub') {
      // Vintage Theater Ticket Stub (Media 2 Inspo!)
      ctx.textAlign = 'center';

      // Stars
      ctx.font = '24px serif';
      ctx.fillStyle = '#e8c9a7';
      ctx.fillText('★  ★  ★', W / 2, 85);

      // Script title
      ctx.font = 'italic bold 64px "Brush Script MT", "Edwardian Script ITC", cursive, Georgia, serif';
      ctx.fillStyle = '#fffaf2';
      ctx.fillText('Theater Show', W / 2, 155);

      // Ticket row boxes
      const boxY = 190;
      const boxH = 90;
      ctx.strokeStyle = '#e8c9a7';
      ctx.lineWidth = 2;
      ctx.strokeRect(sideMargin, boxY, photoW, boxH);
      ctx.beginPath();
      ctx.moveTo(sideMargin + photoW * 0.3, boxY);
      ctx.lineTo(sideMargin + photoW * 0.3, boxY + boxH);
      ctx.moveTo(sideMargin + photoW * 0.6, boxY);
      ctx.lineTo(sideMargin + photoW * 0.6, boxY + boxH);
      ctx.stroke();

      ctx.fillStyle = '#d9b38c';
      ctx.font = '20px sans-serif';
      ctx.fillText('Row', sideMargin + photoW * 0.15, boxY + 30);
      ctx.fillText('Show', sideMargin + photoW * 0.45, boxY + 30);
      ctx.fillText('Fellowship', sideMargin + photoW * 0.8, boxY + 30);

      ctx.font = 'bold 36px "Courier New", monospace';
      ctx.fillStyle = '#fffdf7';
      ctx.fillText('B2', sideMargin + photoW * 0.15, boxY + 72);
      ctx.fillText('02', sideMargin + photoW * 0.45, boxY + 72);
      ctx.fillText('DEC 12', sideMargin + photoW * 0.8, boxY + 72);

      // Ticket Footer
      const footerY = H - 460;
      ctx.strokeStyle = '#e8c9a7';
      ctx.lineWidth = 2;
      ctx.strokeRect(sideMargin, footerY + 30, photoW, 46);
      ctx.font = 'bold 20px "Courier New", monospace';
      ctx.fillStyle = '#fcefe3';
      ctx.fillText('SAVE THE BEST MOMENT • SAVE THE BEST MOMENT', W / 2, footerY + 62);

      // Logo / Brand script
      ctx.font = 'italic bold 72px Georgia, serif';
      ctx.fillStyle = '#fff9f0';
      ctx.fillText('TAG Studio', W / 2, footerY + 160);

      // Participant info
      ctx.font = '28px Georgia, serif';
      ctx.fillStyle = '#dfc3ad';
      ctx.fillText(meta.names || 'Beloved Guests', W / 2, footerY + 225);

      if (meta.ministry) {
        ctx.font = 'bold 22px sans-serif';
        ctx.fillStyle = '#e5a57e';
        ctx.fillText(meta.ministry.toUpperCase(), W / 2, footerY + 265);
      }

      // Barcode simulation
      const barY = footerY + 310;
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(W / 2 - 200, barY, 400, 60);
      ctx.fillStyle = '#22080c';
      let bx = W / 2 - 180;
      while (bx < W / 2 + 180) {
        const bw = Math.floor(Math.random() * 6) + 2;
        ctx.fillRect(bx, barY + 5, bw, 50);
        bx += bw + Math.floor(Math.random() * 6) + 2;
      }
    } else if (template === 'classic-90s') {
      // Analog 90s booth strip
      ctx.textAlign = 'center';
      ctx.font = 'bold 36px "Courier New", monospace';
      ctx.fillStyle = '#e8ded4';
      ctx.fillText('PHOTO STUDIO \'90', W / 2, 95);

      const footerY = H - 380;
      ctx.font = 'bold 42px "Courier New", monospace';
      ctx.fillStyle = '#f2a654'; // Orange digital timestamp
      const dateStamp = '\'26 12 12';
      ctx.fillText(dateStamp, W / 2, footerY + 90);

      ctx.fillStyle = '#ffffff';
      ctx.font = '30px sans-serif';
      ctx.fillText(meta.names || 'Youth Fellowship', W / 2, footerY + 155);

      ctx.font = '22px sans-serif';
      ctx.fillStyle = '#b3a092';
      ctx.fillText(meta.ministry || 'The Anointed Generation', W / 2, footerY + 200);
    } else if (template === 'heavenly-grace') {
      // Cross emblem
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d4af37';
      // Draw Christian cross
      ctx.fillRect(W / 2 - 4, 60, 8, 48);
      ctx.fillRect(W / 2 - 16, 74, 32, 8);

      ctx.font = 'bold 32px Georgia, serif';
      ctx.fillStyle = '#3a3227';
      ctx.fillText('THE ANOINTED GENERATION', W / 2, 145);

      const footerY = H - 420;
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(W / 2 - 4, footerY + 40, 8, 36);
      ctx.fillRect(W / 2 - 14, footerY + 50, 28, 6);

      ctx.font = 'italic 28px Georgia, serif';
      ctx.fillStyle = '#4a4033';
      ctx.fillText('“Every good and perfect gift is from above”', W / 2, footerY + 120);
      ctx.font = 'bold 22px Georgia, serif';
      ctx.fillStyle = '#8c7b64';
      ctx.fillText('— JAMES 1:17 —', W / 2, footerY + 160);

      ctx.font = 'bold 32px Georgia, serif';
      ctx.fillStyle = '#241e17';
      ctx.fillText(meta.names || 'Church Family', W / 2, footerY + 225);

      ctx.font = '22px sans-serif';
      ctx.fillStyle = '#7a6b58';
      ctx.fillText((meta.ministry || 'Fellowship') + ' • ' + (meta.displayDate || 'DEC 12'), W / 2, footerY + 270);
    } else {
      // Minimal / Christmas fallback
      ctx.textAlign = 'center';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText('TAG EXALT 2026', W / 2, 105);

      const footerY = H - 360;
      ctx.font = 'bold 36px sans-serif';
      ctx.fillStyle = '#f59e56';
      ctx.fillText(meta.names || 'Church Gathering', W / 2, footerY + 90);
      ctx.font = '24px sans-serif';
      ctx.fillStyle = '#ccc';
      ctx.fillText((meta.ministry || 'Ministry') + ' • ' + (meta.displayDate || 'DEC 12'), W / 2, footerY + 145);
    }

    // Render Stickers in designated non-overlapping positions
    this.drawStickersBadges(ctx, stickers, W, H);

    return this.canvas.toDataURL('image/png', 0.95);
  }

  // Render 3-Photo Wide Strip (1200 x 3200 px)
  renderWide3(photos, template, meta, stickers, customColor) {
    const W = 1200;
    const H = 3200;
    this.canvas.width = W;
    this.canvas.height = H;
    const ctx = this.ctx;

    // Theme Backgrounds
    if (template === 'ticket-stub') {
      ctx.fillStyle = customColor || '#4a121a';
      ctx.fillRect(0, 0, W, H);

      // Scalloped perforated ticket cuts
      const cutRadius = 24;
      const numCuts = 28;
      const cutStep = H / numCuts;
      ctx.fillStyle = '#18120d';
      for (let y = cutStep / 2; y < H; y += cutStep) {
        ctx.beginPath();
        ctx.arc(0, y, cutRadius, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(W, y, cutRadius, Math.PI / 2, -Math.PI / 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#d9b38c';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(50, 40, W - 100, H - 80);
      ctx.setLineDash([]);
    } else if (template === 'classic-90s') {
      ctx.fillStyle = customColor || '#2c1e15';
      ctx.fillRect(0, 0, W, H);
    } else if (template === 'heavenly-grace') {
      ctx.fillStyle = customColor || '#faf8f5';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 6;
      ctx.strokeRect(40, 40, W - 80, H - 80);
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, W - 96, H - 96);
    } else {
      // Default: TAG EXALT Kraft Paper
      ctx.fillStyle = customColor || '#e6d3be';
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < 350; i++) {
        const sx = Math.random() * W;
        const sy = Math.random() * H;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(80, 50, 20, 0.05)' : 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(sx, sy, Math.random() * 3 + 1, Math.random() * 3 + 1);
      }
    }

    const photoCount = Math.min(3, photos.length);
    const topMargin = template === 'ticket-stub' ? 320 : 180;
    const bottomMargin = 480;
    const sideMargin = template === 'ticket-stub' ? 100 : 80;
    const photoW = W - (sideMargin * 2);
    const photoH = (H - topMargin - bottomMargin - (photoCount - 1) * 45) / photoCount;

    for (let i = 0; i < photoCount; i++) {
      const py = topMargin + i * (photoH + 45);

      if (template === 'tag-exalt') {
        ctx.fillStyle = '#fffdfa';
        ctx.fillRect(sideMargin - 12, py - 12, photoW + 24, photoH + 24);
        ctx.strokeStyle = '#3e2415';
        ctx.lineWidth = 3;
        ctx.strokeRect(sideMargin - 12, py - 12, photoW + 24, photoH + 24);
      } else if (template === 'ticket-stub') {
        ctx.fillStyle = '#fffdf7';
        ctx.fillRect(sideMargin - 14, py - 14, photoW + 28, photoH + 28);
        ctx.strokeStyle = '#68252d';
        ctx.lineWidth = 3;
        ctx.strokeRect(sideMargin - 14, py - 14, photoW + 28, photoH + 28);
      } else if (template === 'classic-90s') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sideMargin - 16, py - 16, photoW + 32, photoH + 32);
      } else if (template === 'heavenly-grace') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sideMargin - 10, py - 10, photoW + 20, photoH + 20);
        ctx.strokeStyle = '#e5d19a';
        ctx.lineWidth = 2;
        ctx.strokeRect(sideMargin - 10, py - 10, photoW + 20, photoH + 20);
      }

      const img = photos[i];
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sideMargin, py, photoW, photoH);
        ctx.clip();

        const imgAspect = img.width / img.height;
        const targetAspect = photoW / photoH;
        let dw, dh, dx, dy;
        if (imgAspect > targetAspect) {
          dh = photoH;
          dw = photoH * imgAspect;
          dx = sideMargin - (dw - photoW) / 2;
          dy = py;
        } else {
          dw = photoW;
          dh = photoW / imgAspect;
          dx = sideMargin;
          dy = py - (dh - photoH) / 2;
        }
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();
      }
    }

    // Headers & Footers per template
    if (template === 'ticket-stub') {
      ctx.textAlign = 'center';
      ctx.font = '24px serif';
      ctx.fillStyle = '#e8c9a7';
      ctx.fillText('★  ★  ★', W / 2, 75);

      ctx.font = 'italic bold 58px "Brush Script MT", Georgia, serif';
      ctx.fillStyle = '#fffaf2';
      ctx.fillText('Theater Show', W / 2, 140);

      const boxY = 175;
      const boxH = 80;
      ctx.strokeStyle = '#e8c9a7';
      ctx.lineWidth = 2;
      ctx.strokeRect(sideMargin, boxY, photoW, boxH);
      ctx.beginPath();
      ctx.moveTo(sideMargin + photoW * 0.3, boxY);
      ctx.lineTo(sideMargin + photoW * 0.3, boxY + boxH);
      ctx.moveTo(sideMargin + photoW * 0.6, boxY);
      ctx.lineTo(sideMargin + photoW * 0.6, boxY + boxH);
      ctx.stroke();

      ctx.fillStyle = '#d9b38c';
      ctx.font = '18px sans-serif';
      ctx.fillText('Row', sideMargin + photoW * 0.15, boxY + 26);
      ctx.fillText('Show', sideMargin + photoW * 0.45, boxY + 26);
      ctx.fillText('Fellowship', sideMargin + photoW * 0.8, boxY + 26);

      ctx.font = 'bold 32px "Courier New", monospace';
      ctx.fillStyle = '#fffdf7';
      ctx.fillText('B2', sideMargin + photoW * 0.15, boxY + 65);
      ctx.fillText('02', sideMargin + photoW * 0.45, boxY + 65);
      ctx.fillText('DEC 12', sideMargin + photoW * 0.8, boxY + 65);

      const footerY = H - 420;
      ctx.font = 'italic bold 64px Georgia, serif';
      ctx.fillStyle = '#fff9f0';
      ctx.fillText('TAG Studio', W / 2, footerY + 80);

      ctx.font = '26px Georgia, serif';
      ctx.fillStyle = '#dfc3ad';
      ctx.fillText(meta.names || 'Beloved Guests', W / 2, footerY + 140);

      const barY = footerY + 200;
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(W / 2 - 180, barY, 360, 55);
      ctx.fillStyle = '#22080c';
      let bx = W / 2 - 165;
      while (bx < W / 2 + 165) {
        const bw = Math.floor(Math.random() * 5) + 2;
        ctx.fillRect(bx, barY + 4, bw, 47);
        bx += bw + Math.floor(Math.random() * 5) + 2;
      }
    } else if (template === 'classic-90s') {
      ctx.textAlign = 'center';
      ctx.font = 'bold 36px "Courier New", monospace';
      ctx.fillStyle = '#e8ded4';
      ctx.fillText("PHOTO STUDIO '90", W / 2, 95);

      const footerY = H - 380;
      ctx.font = 'bold 44px "Courier New", monospace';
      ctx.fillStyle = '#f2a654';
      ctx.fillText("'26 12 12", W / 2, footerY + 90);

      ctx.fillStyle = '#ffffff';
      ctx.font = '30px sans-serif';
      ctx.fillText(meta.names || 'Youth Fellowship', W / 2, footerY + 160);

      ctx.font = '22px sans-serif';
      ctx.fillStyle = '#b3a092';
      ctx.fillText(meta.ministry || 'The Anointed Generation', W / 2, footerY + 210);
    } else if (template === 'heavenly-grace') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(W / 2 - 4, 60, 8, 48);
      ctx.fillRect(W / 2 - 16, 74, 32, 8);

      ctx.font = 'bold 32px Georgia, serif';
      ctx.fillStyle = '#3a3227';
      ctx.fillText('THE ANOINTED GENERATION', W / 2, 145);

      const footerY = H - 400;
      ctx.font = 'italic 28px Georgia, serif';
      ctx.fillStyle = '#4a4033';
      ctx.fillText('“Every good and perfect gift is from above”', W / 2, footerY + 90);
      ctx.font = 'bold 22px Georgia, serif';
      ctx.fillStyle = '#8c7b64';
      ctx.fillText('— JAMES 1:17 —', W / 2, footerY + 130);

      ctx.font = 'bold 32px Georgia, serif';
      ctx.fillStyle = '#241e17';
      ctx.fillText(meta.names || 'Church Family', W / 2, footerY + 195);
      ctx.font = '22px sans-serif';
      ctx.fillStyle = '#7a6b58';
      ctx.fillText((meta.ministry || 'Fellowship') + ' • ' + (meta.displayDate || 'DEC 12'), W / 2, footerY + 240);
    } else {
      // TAG EXALT Kraft
      this.drawMusicNotes(ctx, W / 2 - 120, 95, 24, '#7c4826');
      this.drawMusicNotes(ctx, W / 2 + 100, 95, 24, '#7c4826');
      ctx.textAlign = 'center';
      ctx.font = 'bold 36px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#7c4826';
      ctx.fillText('DEC 12', W / 2, 70);

      ctx.font = '900 68px "Impact", "Arial Black", sans-serif';
      ctx.fillStyle = '#d46522';
      ctx.strokeStyle = '#3e2415';
      ctx.lineWidth = 6;
      ctx.strokeText('EXALT', W / 2, 135);
      ctx.fillText('EXALT', W / 2, 135);

      const footerY = H - 440;
      this.drawAcousticGuitar(ctx, 160, footerY + 90, 170);

      ctx.textAlign = 'center';
      ctx.font = '900 50px "Arial Black", sans-serif';
      ctx.fillStyle = '#c9541a';
      ctx.strokeStyle = '#381e0f';
      ctx.lineWidth = 5;
      ctx.strokeText('LAST FELLOWSHIP', 640, footerY + 80);
      ctx.fillText('LAST FELLOWSHIP', 640, footerY + 80);

      ctx.font = 'bold 36px "Arial Black", sans-serif';
      ctx.fillStyle = '#4a2916';
      ctx.fillText('OF THE YEAR!', 640, footerY + 130);

      ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#8f4b23';
      ctx.fillText('TAG - The Anointed Generation', 640, footerY + 180);

      ctx.fillStyle = '#2d180d';
      ctx.font = 'italic 26px Georgia, serif';
      const attendeeText = meta.names || 'Fellowship Guests';
      const ministryText = meta.ministry ? (' • ' + meta.ministry) : '';
      ctx.fillText(attendeeText + ministryText, W / 2, footerY + 250);

      ctx.font = '20px monospace';
      ctx.fillStyle = '#8c6751';
      ctx.fillText(meta.displayDate || new Date().toLocaleDateString(), W / 2, footerY + 310);
    }

    this.drawStickersBadges(ctx, stickers, W, H);
    return this.canvas.toDataURL('image/png', 0.95);
  }

  // Render 2x2 Polaroid Grid (2400 x 2400 px)
  renderGrid2x2(photos, template, meta, stickers, customColor) {
    const S = 2400;
    this.canvas.width = S;
    this.canvas.height = S;
    const ctx = this.ctx;

    if (template === 'ticket-stub') {
      ctx.fillStyle = customColor || '#4a121a';
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#d9b38c';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.strokeRect(50, 50, S - 100, S - 100);
      ctx.setLineDash([]);
    } else if (template === 'classic-90s') {
      ctx.fillStyle = customColor || '#2c1e15';
      ctx.fillRect(0, 0, S, S);
    } else if (template === 'heavenly-grace') {
      ctx.fillStyle = customColor || '#faf8f5';
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 8;
      ctx.strokeRect(45, 45, S - 90, S - 90);
    } else {
      ctx.fillStyle = customColor || '#e6d3be';
      ctx.fillRect(0, 0, S, S);
    }

    const margin = 120;
    const gap = 80;
    const photoSize = (S - (margin * 2) - gap) / 2;

    const coords = [
      { x: margin, y: margin },
      { x: margin + photoSize + gap, y: margin },
      { x: margin, y: margin + photoSize + gap },
      { x: margin + photoSize + gap, y: margin + photoSize + gap }
    ];

    for (let i = 0; i < 4; i++) {
      const c = coords[i];
      if (template === 'ticket-stub') {
        ctx.fillStyle = '#fffdf7';
        ctx.fillRect(c.x - 14, c.y - 14, photoSize + 28, photoSize + 28);
        ctx.strokeStyle = '#68252d';
        ctx.lineWidth = 3;
        ctx.strokeRect(c.x - 14, c.y - 14, photoSize + 28, photoSize + 28);
      } else if (template === 'heavenly-grace') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(c.x - 10, c.y - 10, photoSize + 20, photoSize + 20);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 2;
        ctx.strokeRect(c.x - 10, c.y - 10, photoSize + 20, photoSize + 20);
      } else {
        ctx.fillStyle = '#fffdfa';
        ctx.fillRect(c.x - 12, c.y - 12, photoSize + 24, photoSize + 24);
        ctx.strokeStyle = '#3e2415';
        ctx.lineWidth = 3;
        ctx.strokeRect(c.x - 12, c.y - 12, photoSize + 24, photoSize + 24);
      }

      const img = photos[i];
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(c.x, c.y, photoSize, photoSize);
        ctx.clip();
        ctx.drawImage(img, c.x, c.y, photoSize, photoSize);
        ctx.restore();
      }
    }

    // Bottom banner
    ctx.textAlign = 'center';
    if (template === 'ticket-stub') {
      ctx.font = 'italic bold 64px Georgia, serif';
      ctx.fillStyle = '#fff9f0';
      ctx.fillText('TAG Studio • Theater Ticket', S / 2, S - 160);
      ctx.font = 'bold 36px Georgia, serif';
      ctx.fillStyle = '#dfc3ad';
      ctx.fillText((meta.names || 'Fellowship Guests') + ' • DEC 12', S / 2, S - 90);
    } else if (template === 'classic-90s') {
      ctx.font = 'bold 52px "Courier New", monospace';
      ctx.fillStyle = '#f2a654';
      ctx.fillText("'26 12 12 • PHOTO STUDIO '90", S / 2, S - 160);
      ctx.font = '36px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText((meta.names || 'Youth Fellowship'), S / 2, S - 90);
    } else if (template === 'heavenly-grace') {
      ctx.font = 'italic 40px Georgia, serif';
      ctx.fillStyle = '#3a3227';
      ctx.fillText('“Every good and perfect gift is from above”', S / 2, S - 160);
      ctx.font = 'bold 34px Georgia, serif';
      ctx.fillStyle = '#8c7b64';
      ctx.fillText((meta.names || 'Church Family') + ' • ' + (meta.displayDate || 'DEC 12'), S / 2, S - 90);
    } else {
      ctx.font = '900 68px "Arial Black", sans-serif';
      ctx.fillStyle = '#c9541a';
      ctx.fillText('TAG EXALT • DEC 12', S / 2, S - 160);
      ctx.font = 'bold 40px sans-serif';
      ctx.fillStyle = '#3e2415';
      ctx.fillText((meta.names || 'Church Family') + ' • ' + (meta.displayDate || 'DEC 12'), S / 2, S - 90);
    }

    this.drawStickersBadges(ctx, stickers, S, S);
    return this.canvas.toDataURL('image/png', 0.95);
  }

  // Render Twin Strip (Side-by-side twin 2x6 strips: 2400 x 3600 px)
  renderTwinStrip(photos, template, meta, stickers, customColor) {
    this.renderClassic4(photos, template, meta, stickers, customColor);

    const twinCanvas = document.createElement('canvas');
    twinCanvas.width = 2400;
    twinCanvas.height = 3600;
    const tCtx = twinCanvas.getContext('2d');

    // Draw left strip
    tCtx.drawImage(this.canvas, 0, 0, 1200, 3600);
    // Draw right strip
    tCtx.drawImage(this.canvas, 1200, 0, 1200, 3600);

    // Center perforated cut guide
    tCtx.strokeStyle = 'rgba(0,0,0,0.25)';
    tCtx.lineWidth = 4;
    tCtx.setLineDash([16, 12]);
    tCtx.beginPath();
    tCtx.moveTo(1200, 40);
    tCtx.lineTo(1200, 3560);
    tCtx.stroke();

    return twinCanvas.toDataURL('image/png', 0.95);
  }
}

window.canvasRenderer = new PhotoboothCanvasRenderer();