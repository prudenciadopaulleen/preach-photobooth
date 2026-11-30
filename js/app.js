// TAG EXALT Church Photobooth - Main Application Logic
class PhotoboothApp {
  constructor() {
    this.state = {
      currentScreen: 'standby',
      timerSeconds: 5,           // Chosen by user: 3, 5, or 10
      layout: 'classic-4',        // classic-4, wide-3, grid-2x2, twin-strip
      template: 'tag-exalt',      // tag-exalt, ticket-stub, classic-90s, heavenly-grace
      filter: 'original',        // original, retro-90s, sepia, grainy-bw, holy-glow, analog-film, vibrant
      stickers: [],
      rawPhotos: [],             // Array of captured Image elements
      rawBase64s: [],            // Array of base64 strings
      guestInfo: {
        names: '',
        ministry: '',
        dedication: ''
      },
      cameraStream: null,
      selectedDeviceId: null,
      isMirrored: true,
      currentSession: null,
      autoResetInterval: null,
      resetCountdown: 60,
      adminAuthenticated: false
    };

    this.initElements();
    this.bindEvents();
    const csvBtn = document.getElementById('btnExportCsv');
    if (csvBtn) {
      csvBtn.addEventListener('click', (e) => {
        if (!this.adminSessionsList || this.adminSessionsList.length === 0) return;
        // Generate browser client-side CSV
        let csv = 'Session ID,Date,Time,Names,Ministry/Group,Dedication/Verse,Timer,Filter,Template\r\n';
        this.adminSessionsList.forEach(s => {
          const esc = v => '"' + String(v || '').replace(/"/g, '""') + '"';
          csv += [esc(s.id), esc(s.displayDate), esc(s.timestamp), esc(s.names), esc(s.ministry), esc(s.dedication), esc(s.timerSeconds), esc(s.filterName), esc(s.templateName)].join(',') + '\r\n';
        });
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'TAG_EXALT_Attendees_Documentation.csv';
        a.click();
        URL.revokeObjectURL(url);
        e.preventDefault();
      });
    }
    this.fetchSystemInfo();
  }

  initElements() {
    // Screens
    this.screens = {
      standby: document.getElementById('screen-standby'),
      register: document.getElementById('screen-register'),
      setup: document.getElementById('screen-setup'),
      shooting: document.getElementById('screen-shooting'),
      studio: document.getElementById('screen-studio'),
      qr: document.getElementById('screen-qr')
    };

    // Video elements
    this.previewVideo = document.getElementById('previewVideo');
    this.activeVideo = document.getElementById('activeVideo');
    this.flashOverlay = document.getElementById('flashOverlay');
    this.countdownOverlay = document.getElementById('countdownOverlay');
    this.countdownNumber = document.getElementById('countdownNumber');
    this.shotCounterText = document.getElementById('shotCounterText');
    this.posePromptText = document.getElementById('posePromptText');
    this.cameraSelect = document.getElementById('cameraDeviceSelect');
    this.mirrorToggleBtn = document.getElementById('mirrorToggleBtn');

    // Studio & QR
    this.studioStripImg = document.getElementById('studioStripImg');
    this.qrCodeImg = document.getElementById('qrCodeImg');
    this.qrUrlDisplay = document.getElementById('qrUrlDisplay');
    this.autoResetTimer = document.getElementById('autoResetTimer');

    // Admin elements
    this.adminModal = document.getElementById('adminModal');
    this.adminAuthView = document.getElementById('adminAuthView');
    this.adminDashboardView = document.getElementById('adminDashboardView');
    this.adminPinInput = document.getElementById('adminPinInput');
    this.adminAuthError = document.getElementById('adminAuthError');
    this.sessionsTableBody = document.getElementById('sessionsTableBody');
  }

  bindEvents() {
    // Fullscreen toggle
    document.getElementById('fullscreenToggleBtn').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen().catch(() => {});
      }
    });

    // 1. Standby -> Register
    document.getElementById('startBoothBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.switchScreen('register');
    });

    // 2. Register -> Setup
    document.getElementById('toSetupBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.state.guestInfo.names = document.getElementById('inputNames').value.trim();
      this.state.guestInfo.ministry = document.getElementById('selectMinistry').value;
      this.state.guestInfo.dedication = document.getElementById('inputDedication').value.trim();
      this.switchScreen('setup');
      this.startCamera();
    });

    document.getElementById('skipRegisterBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.state.guestInfo.names = 'Fellowship Guests';
      this.state.guestInfo.ministry = document.getElementById('selectMinistry').value;
      this.state.guestInfo.dedication = '';
      this.switchScreen('setup');
      this.startCamera();
    });

    // 3. Setup: Timer selection (3, 5, 10s)
    const timerTiles = document.querySelectorAll('#timerTiles .tile-choice');
    timerTiles.forEach(tile => {
      tile.addEventListener('click', () => {
        window.sounds.playTap();
        timerTiles.forEach(t => t.classList.remove('active'));
        tile.classList.add('active');
        this.state.timerSeconds = parseInt(tile.dataset.seconds, 10);
      });
    });

    // Layout selection
    const layoutTiles = document.querySelectorAll('#layoutTiles .tile-choice');
    layoutTiles.forEach(tile => {
      tile.addEventListener('click', () => {
        window.sounds.playTap();
        layoutTiles.forEach(t => t.classList.remove('active'));
        tile.classList.add('active');
        this.state.layout = tile.dataset.layout;
      });
    });

    // Template selection
    const templateCards = document.querySelectorAll('#templateCards .template-card');
    templateCards.forEach(card => {
      card.addEventListener('click', () => {
        window.sounds.playTap();
        templateCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        this.state.template = card.dataset.template;
      });
    });

    // Camera selector
    if (this.cameraSelect) {
      this.cameraSelect.addEventListener('change', () => {
        this.state.selectedDeviceId = this.cameraSelect.value;
        this.startCamera();
      });
    }

    // Mirror toggle
    if (this.mirrorToggleBtn) {
      this.mirrorToggleBtn.addEventListener('click', () => {
        window.sounds.playTap();
        this.state.isMirrored = !this.state.isMirrored;
        if (this.state.isMirrored) {
          this.previewVideo.style.transform = 'scaleX(-1)';
          this.activeVideo.style.transform = 'scaleX(-1)';
        } else {
          this.previewVideo.style.transform = 'none';
          this.activeVideo.style.transform = 'none';
        }
      });
    }

    // Start Shooting
    document.getElementById('startShootingBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.startAutomatedShootingSession();
    });

    // 4. Customization & Filter Studio
    const filterBtns = document.querySelectorAll('#filterGrid .filter-btn');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        window.sounds.playTap();
        const targetBtn = e.currentTarget;
        filterBtns.forEach(b => b.classList.remove('active'));
        targetBtn.classList.add('active');
        this.state.filter = targetBtn.dataset.filter;
        this.refreshStudioStrip();
      });
    });

    const studioTemplateBtns = document.querySelectorAll('#studioTemplateGrid .filter-btn');
    studioTemplateBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        window.sounds.playTap();
        const targetBtn = e.currentTarget;
        studioTemplateBtns.forEach(b => b.classList.remove('active'));
        targetBtn.classList.add('active');
        this.state.template = targetBtn.dataset.template;
        this.refreshStudioStrip();
      });
    });

    const stickerPills = document.querySelectorAll('#stickersTray .sticker-pill');
    stickerPills.forEach(pill => {
      pill.addEventListener('click', () => {
        window.sounds.playTap();
        const text = pill.dataset.sticker;
        const existingIdx = this.state.stickers.findIndex(s => s.text === text);
        if (existingIdx >= 0) {
          // Toggle off if already selected
          this.state.stickers.splice(existingIdx, 1);
          pill.classList.remove('active');
        } else {
          // Toggle on (max 4 distinct badges)
          if (this.state.stickers.length >= 4) {
            const oldest = this.state.stickers.shift();
            const oldPill = document.querySelector(`#stickersTray .sticker-pill[data-sticker="${oldest.text}"]`);
            if (oldPill) oldPill.classList.remove('active');
          }
          this.state.stickers.push({ text });
          pill.classList.add('active');
        }
        this.refreshStudioStrip();
      });
    });

    const clearStickersBtn = document.getElementById('clearStickersBtn');
    if (clearStickersBtn) {
      clearStickersBtn.addEventListener('click', () => {
        window.sounds.playTap();
        this.state.stickers = []; document.querySelectorAll('#stickersTray .sticker-pill').forEach(p => p.classList.remove('active'));
        stickerPills.forEach(p => p.classList.remove('active'));
        this.refreshStudioStrip();
      });
    }

    document.getElementById('retakeBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.switchScreen('setup');
      this.startCamera();
    });

    document.getElementById('finishSessionBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.saveSessionAndGenerateQR();
    });

    // 5. Result & QR Screen
    const doneNextGroupBtn = document.getElementById('doneNextGroupBtn');
    if (doneNextGroupBtn) {
      doneNextGroupBtn.addEventListener('click', () => {
        window.sounds.playTap();
        this.resetToStandby();
      });
    }

    const printStripBtn = document.getElementById('printStripBtn');
    if (printStripBtn) {
      printStripBtn.addEventListener('click', () => {
        window.sounds.playTap();
        this.printPhotostrip();
      });
    }

    const downloadLocalBtn = document.getElementById('downloadLocalBtn');
    if (downloadLocalBtn) {
      downloadLocalBtn.addEventListener('click', () => {
        window.sounds.playTap();
        if (this.currentStripDataUrl) {
          const a = document.createElement('a');
          a.href = this.currentStripDataUrl;
          a.download = `TAG_${Date.now()}_photostrip.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      });
    }

    // 6. Admin Portal
    document.getElementById('adminModalOpenBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.openAdminModal();
    });

    document.getElementById('adminModalCloseBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.adminModal.classList.remove('active');
    });

    document.getElementById('adminAuthSubmitBtn').addEventListener('click', () => {
      window.sounds.playTap();
      this.verifyAdminPin();
    });

    document.getElementById('adminPinInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.verifyAdminPin();
    });

    document.getElementById('adminSearchInput').addEventListener('input', (e) => {
      this.filterAdminSessions(e.target.value);
    });
  }

  switchScreen(screenName) {
    this.state.currentScreen = screenName;
    Object.keys(this.screens).forEach(key => {
      if (key === screenName) {
        this.screens[key].classList.add('active');
      } else {
        this.screens[key].classList.remove('active');
      }
    });

    // Clean up reset timer if not on QR screen
    if (screenName !== 'qr' && this.state.autoResetInterval) {
      clearInterval(this.state.autoResetInterval);
      this.state.autoResetInterval = null;
    }
  }

  async fetchSystemInfo() {
    try {
      const res = await fetch('/api/system-info');
      const data = await res.json();
      if (data.eventTitle) {
        document.getElementById('headerTitle').textContent = data.churchName || 'TAG EXALT';
        document.getElementById('headerSubtitle').textContent = `${data.eventDate || 'DEC 12'} • ${data.eventTitle}`;
        document.getElementById('standbyTitle').innerHTML = `<span>${data.eventDate || 'DEC 12'}</span> EXALT`;
        document.getElementById('standbySubtitle').textContent = `${data.eventTitle} • ${data.churchName}`;
      }
      if (data.localIp) {
        document.getElementById('statLanIp').textContent = data.localIp;
      }
    } catch (e) {
      console.warn('System info error:', e);
    }
  }

  // Camera Management
  async startCamera() {
    try {
      if (this.state.cameraStream) {
        this.state.cameraStream.getTracks().forEach(t => t.stop());
      }

      const constraints = {
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      };

      if (this.state.selectedDeviceId) {
        constraints.video.deviceId = { exact: this.state.selectedDeviceId };
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.state.cameraStream = stream;
      this.previewVideo.srcObject = stream;
      this.activeVideo.srcObject = stream;

      // Populate camera devices dropdown
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      this.cameraSelect.innerHTML = videoDevices.map((d, i) =>
        `<option value="${d.deviceId}" ${d.deviceId === this.state.selectedDeviceId ? 'selected' : ''}>${d.label || 'Camera ' + (i+1)}</option>`
      ).join('');

    } catch (err) {
      console.warn('Camera access error, activating fallback generator:', err);
      this.activateProceduralCameraFallback();
    }
  }

  // Fallback simulator if no physical webcam is plugged in
  activateProceduralCameraFallback() {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');

    const drawFrame = () => {
      ctx.fillStyle = '#241a13';
      ctx.fillRect(0, 0, 1280, 720);

      // Draw cozy studio silhouette & church fellowship graphic
      ctx.fillStyle = '#422e20';
      ctx.beginPath();
      ctx.arc(640, 480, 180, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(640, 260, 90, 0, Math.PI * 2);
      ctx.fill();

      // Animated time pulse
      const t = Date.now() / 1000;
      ctx.font = 'bold 36px sans-serif';
      ctx.fillStyle = '#f28b44';
      ctx.textAlign = 'center';
      ctx.fillText('TAG EXALT Live Studio Camera', 640, 100);

      ctx.font = '24px sans-serif';
      ctx.fillStyle = '#cfbeaf';
      ctx.fillText('Smile & Strike a Pose! • Fellowship 2026', 640, 150);

      requestAnimationFrame(drawFrame);
    };
    drawFrame();

    const stream = canvas.captureStream(30);
    this.state.cameraStream = stream;
    this.previewVideo.srcObject = stream;
    this.activeVideo.srcObject = stream;
  }

  // Capture current high-res frame from video
  captureFrame() {
    const video = this.activeVideo;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');

    if (this.state.isMirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // Flash animation
  triggerFlash() {
    this.flashOverlay.classList.add('active');
    setTimeout(() => {
      this.flashOverlay.classList.remove('active');
    }, 120);
  }

  // AUTOMATED SHOOTING SEQUENCE
  // "that timer is for the before not every picture they can choose a specific timer it must keep going."
  async startAutomatedShootingSession() {
    this.switchScreen('shooting');
    this.state.rawPhotos = [];
    this.state.rawBase64s = [];
    this.state.stickers = [];

    // Shots count depends on layout
    let totalShots = 4;
    if (this.state.layout === 'wide-3') totalShots = 3;

    const prompts = [
      'Pose 1: Big Warm Smiles!',
      'Pose 2: Silly & Fun Face!',
      'Pose 3: Strike Your Favorite Pose!',
      'Pose 4: Peace & Fellowship Celebration!'
    ];

    for (let shotIdx = 1; shotIdx <= totalShots; shotIdx++) {
      this.shotCounterText.textContent = `Shot ${shotIdx} of ${totalShots}`;
      this.posePromptText.textContent = prompts[shotIdx - 1] || 'Get Ready!';

      // Run countdown using user-selected timer (3s, 5s, or 10s)
      await this.runCountdown(this.state.timerSeconds);

      // Take Photo!
      window.sounds.playShutter();
      this.triggerFlash();

      const frameCanvas = this.captureFrame();
      const photoDataUrl = frameCanvas.toDataURL('image/jpeg', 0.95);
      const img = new Image();
      await new Promise(res => {
        img.onload = res;
        img.onerror = res;
        img.src = photoDataUrl;
      });
      this.state.rawPhotos.push(img);
      this.state.rawBase64s.push(photoDataUrl);

      // Short 1.5s preview and pause before the next shot automatically starts!
      if (shotIdx < totalShots) {
        this.countdownOverlay.style.display = 'none';
        this.posePromptText.textContent = 'Great shot! Get ready for next pose...';
        await new Promise(r => setTimeout(r, 1600));
      }
    }

    // Sequence finished
    window.sounds.playSuccess();
    this.countdownOverlay.style.display = 'none';

    // Transition to Customization Studio
    this.switchScreen('studio');

    // Synchronize active buttons in studio controls to state
    document.querySelectorAll('#studioTemplateGrid .filter-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.template === this.state.template);
    });
    document.querySelectorAll('#filterGrid .filter-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.filter === this.state.filter);
    });

    await this.refreshStudioStrip();
  }

  // Countdown timer loop
  runCountdown(seconds) {
    return new Promise(resolve => {
      let current = seconds;
      this.countdownOverlay.style.display = 'flex';
      this.countdownNumber.textContent = current;
      window.sounds.playCountdownPip(false);

      const interval = setInterval(() => {
        current--;
        if (current > 0) {
          this.countdownNumber.textContent = current;
          window.sounds.playCountdownPip(current === 1);
        } else {
          clearInterval(interval);
          resolve();
        }
      }, 1000);
    });
  }

  // Render composite strip on Canvas
  async refreshStudioStrip() {
    try {
      if (!window.canvasRenderer) {
        console.error('canvasRenderer not loaded');
        return;
      }
      if (!this.state.rawPhotos || this.state.rawPhotos.length === 0) {
        console.warn('No photos in state to render');
        return;
      }
      const dataUrl = await window.canvasRenderer.renderPhotostrip({
      photos: this.state.rawPhotos,
      template: this.state.template,
      filter: this.state.filter,
      layout: this.state.layout,
      sessionInfo: {
        names: this.state.guestInfo.names,
        ministry: this.state.guestInfo.ministry,
        dedication: this.state.guestInfo.dedication,
        displayDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      },
      stickers: this.state.stickers
    });

    this.currentStripDataUrl = dataUrl;
    this.studioStripImg.src = dataUrl;
    } catch (err) {
      console.error('Error rendering photostrip in canvas:', err);
    }
  }

  // Save session to backend and show QR code
  async saveSessionAndGenerateQR() {
    try {
      this.studioStripImg.style.opacity = '0.5';

      const payload = {
        names: this.state.guestInfo.names || 'Beloved Church Guests',
        ministry: this.state.guestInfo.ministry || 'Church Gathering',
        dedication: this.state.guestInfo.dedication || '',
        timerSeconds: this.state.timerSeconds,
        filterName: this.state.filter,
        templateName: this.state.template,
        stripDataUrl: this.currentStripDataUrl,
        rawPhotos: this.state.rawBase64s
      };

      let sessionSaved = false;
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const sessionId = 'TAG-' + dateStr + '-' + randomSuffix;
      const downloadUrl = window.location.origin + '/download/' + sessionId;

      try {
        const res = await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            this.state.currentSession = data.session;
            this.qrCodeImg.src = data.qrCodeDataUrl;
            this.qrUrlDisplay.textContent = data.downloadUrl;
            sessionSaved = true;
          }
        }
      } catch (backendErr) {
        console.warn('Backend session save offline, switching to client storage:', backendErr);
      }

      // If backend was offline, generate QR code from the downloadUrl
      if (!sessionSaved) {
        let qrDataUrl = '';
        if (window.QRCode && window.QRCode.toDataURL) {
          try {
            qrDataUrl = await window.QRCode.toDataURL(downloadUrl, {
              width: 480,
              margin: 2,
              color: { dark: '#2c1e13', light: '#fffdfa' }
            });
          } catch(e) {
            console.warn('Local QRCode error:', e);
          }
        }
        if (!qrDataUrl) {
          qrDataUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=480x480&color=2c1e13&bgcolor=fffdfa&margin=2&data=' + encodeURIComponent(downloadUrl);
        }

        const localSession = {
          id: sessionId,
          timestamp: new Date().toISOString(),
          displayDate: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
          names: payload.names || 'Anonymous Guests',
          ministry: payload.ministry || 'Church Gathering',
          dedication: payload.dedication || '',
          timerSeconds: payload.timerSeconds || 5,
          filterName: payload.filterName || 'Original',
          templateName: payload.templateName || 'TAG EXALT (Pubmat)',
          stripUrl: this.currentStripDataUrl,
          downloadUrl: downloadUrl,
          qrCodeDataUrl: qrDataUrl
        };

        try {
          const saved = JSON.parse(localStorage.getItem('tag_photobooth_sessions') || '[]');
          saved.unshift(localSession);
          localStorage.setItem('tag_photobooth_sessions', JSON.stringify(saved.slice(0, 50)));
        } catch(e){}

        this.state.currentSession = localSession;
        this.qrCodeImg.src = qrDataUrl;
        this.qrUrlDisplay.textContent = downloadUrl;
      }

      // Update photostrip preview on final screen
      const finalStripImg = document.getElementById('finalStripPreviewImg');
      if (finalStripImg) {
        finalStripImg.src = this.currentStripDataUrl;
      }

      this.studioStripImg.style.opacity = '1';
      this.switchScreen('qr');
      this.startAutoResetTimer();
    } catch (err) {
      this.studioStripImg.style.opacity = '1';
      console.error('Error saving session:', err);
      alert('Error saving session: ' + err.message);
    }
  }

  startAutoResetTimer() {
    this.state.resetCountdown = 60;
    this.autoResetTimer.textContent = this.state.resetCountdown;

    if (this.state.autoResetInterval) clearInterval(this.state.autoResetInterval);

    this.state.autoResetInterval = setInterval(() => {
      this.state.resetCountdown--;
      this.autoResetTimer.textContent = this.state.resetCountdown;
      if (this.state.resetCountdown <= 0) {
        clearInterval(this.state.autoResetInterval);
        this.resetToStandby();
      }
    }, 1000);
  }

  printPhotostrip() {
    if (!this.currentStripDataUrl) {
      alert('Photostrip is not ready to print yet.');
      return;
    }
    
    let printFrame = document.getElementById('photoboothPrintFrame');
    if (printFrame) {
      printFrame.remove();
    }

    printFrame = document.createElement('iframe');
    printFrame.id = 'photoboothPrintFrame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);

    const doc = printFrame.contentWindow.document;
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>TAG EXALT Photostrip</title>
          <style>
            @page { size: auto; margin: 0; }
            body { margin: 0; padding: 0; display: flex; justify-content: center; align-items: center; background: #fff; }
            img { max-width: 100%; height: auto; display: block; }
          </style>
        </head>
        <body>
          <img src="${this.currentStripDataUrl}" onload="window.print();" />
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      if (document.body.contains(printFrame)) {
        document.body.removeChild(printFrame);
      }
    }, 60000);
  }

  resetToStandby() {
    if (this.state.autoResetInterval) {
      clearInterval(this.state.autoResetInterval);
      this.state.autoResetInterval = null;
    }

    // Reset guest fields
    document.getElementById('inputNames').value = '';
    document.getElementById('inputDedication').value = '';
    this.state.guestInfo = { names: '', ministry: '', dedication: '' };
    this.state.rawPhotos = [];
    this.state.rawBase64s = [];
    this.state.stickers = [];
    this.state.filter = 'original';

    this.switchScreen('standby');
  }

  // Admin Portal & Documentation
  openAdminModal() {
    this.adminModal.classList.add('active');
    if (this.state.adminAuthenticated) {
      this.adminAuthView.style.display = 'none';
      this.adminDashboardView.style.display = 'block';
      this.loadAdminSessions();
    } else {
      this.adminAuthView.style.display = 'block';
      this.adminDashboardView.style.display = 'none';
      this.adminPinInput.value = '';
      this.adminPinInput.focus();
    }
  }

  async verifyAdminPin() {
    const pin = this.adminPinInput.value.trim();
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      const data = await res.json();
      if (data.success) {
        this.state.adminAuthenticated = true;
        this.adminAuthError.style.display = 'none';
        this.adminAuthView.style.display = 'none';
        this.adminDashboardView.style.display = 'block';
        this.loadAdminSessions();
      } else {
        this.adminAuthError.style.display = 'block';
      }
    } catch (e) {
      this.adminAuthError.style.display = 'block';
    }
  }

  async loadAdminSessions() {
    let serverSessions = [];
    try {
      const res = await fetch('/api/sessions');
      if (res.ok) {
        const data = await res.json();
        serverSessions = data.sessions || [];
      }
    } catch (e) {
      console.warn('Backend sessions offline, loading local storage:', e);
    }

    let localSessions = [];
    try {
      localSessions = JSON.parse(localStorage.getItem('tag_photobooth_sessions') || '[]');
    } catch(e){}

    // Merge and deduplicate by id
    const map = new Map();
    serverSessions.forEach(s => map.set(s.id, s));
    localSessions.forEach(s => { if (!map.has(s.id)) map.set(s.id, s); });

    this.adminSessionsList = Array.from(map.values());
    document.getElementById('statSessionsCount').textContent = this.adminSessionsList.length;
    const totalShots = this.adminSessionsList.reduce((acc, s) => acc + (s.rawShots ? s.rawShots.length : 4), 0);
    document.getElementById('statPhotosCount').textContent = totalShots;

    this.renderSessionsTable(this.adminSessionsList);
  }

  renderSessionsTable(sessions) {
    if (!sessions || sessions.length === 0) {
      this.sessionsTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted);">No documentation sessions recorded yet.</td></tr>`;
      return;
    }

    this.sessionsTableBody.innerHTML = sessions.map(s => `
      <tr>
        <td>
          <a href="${s.stripUrl}" target="_blank">
            <img src="${s.stripUrl}" class="table-thumb" alt="Strip" />
          </a>
        </td>
        <td>
          <div style="font-weight:700;color:#fff;">${s.names}</div>
          ${s.dedication ? `<div style="font-size:11px;color:var(--accent-orange);font-style:italic;">"${s.dedication}"</div>` : ''}
        </td>
        <td><span style="background:#2b1d16;padding:4px 8px;border-radius:6px;font-size:12px;color:#d9b8a2;">${s.ministry}</span></td>
        <td style="color:#cfbeaf;font-size:12px;">${s.displayDate}</td>
        <td style="font-size:12px;color:#bda597;">${s.filterName} &bull; ${s.templateName}</td>
        <td>
          <div style="display:flex;gap:6px;">
            <a href="${s.stripUrl}" download="${s.id}_photostrip.png" class="icon-btn" style="width:32px;height:32px;" title="Download Strip">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </a>
            <a href="${s.downloadUrl}" target="_blank" class="icon-btn" style="width:32px;height:32px;" title="Open Mobile Page">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </a>
          </div>
        </td>
      </tr>
    `).join('');
  }

  filterAdminSessions(query) {
    if (!this.adminSessionsList) return;
    const q = query.toLowerCase().trim();
    if (!q) {
      this.renderSessionsTable(this.adminSessionsList);
      return;
    }

    const filtered = this.adminSessionsList.filter(s =>
      (s.names && s.names.toLowerCase().includes(q)) ||
      (s.ministry && s.ministry.toLowerCase().includes(q)) ||
      (s.id && s.id.toLowerCase().includes(q))
    );
    this.renderSessionsTable(filtered);
  }
}

// Initialize on DOM load
window.addEventListener('DOMContentLoaded', () => {
  window.photobooth = new PhotoboothApp();
});