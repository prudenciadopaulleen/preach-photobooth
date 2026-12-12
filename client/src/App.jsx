import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Col, Container, Row, Spinner } from 'react-bootstrap';
import { QRCodeSVG } from 'qrcode.react';
import {
  DEFAULT_FRAME_ID,
  DEFAULT_LAYOUT_ID,
  DEFAULT_TIMER,
  FILTERS,
  FRAMES,
  LAYOUTS,
  PALETTE,
  TIMERS,
  getFilterById,
  getFrameById,
  getLayoutById
} from './layouts';
import {
  captureMirroredFrame,
  playBeep,
  playShutterSound,
  renderCompositeStrip
} from './canvasUtils';

const SERVER_PORT = 5000;
const AUTO_RESET_SECONDS = 60;

const POSE_PROMPTS = [
  'Big Warm Smiles!',
  'Strike a Fun Pose!',
  'Peace Signs Up!',
  'Celebrate TAG!'
];

const FLOW_STEPS = [
  { key: 'setup', label: 'Setup' },
  { key: 'capture', label: 'Capture' },
  { key: 'edit', label: 'Edit' },
  { key: 'qr', label: 'Download' }
];

function isLocalLanHost() {
  if (typeof window === 'undefined') return true;
  const h = window.location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  );
}

function getSaveEndpoint() {
  if (isLocalLanHost()) {
    const host =
      typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname
        : 'localhost';
    return `http://${host}:${SERVER_PORT}/api/save-photo`;
  }
  return '/api/save-photo';
}

async function compressForCloudIfNeeded(pngDataUrl) {
  // Keep below Vercel's 4.5MB JSON request limit when hosted online
  if (pngDataUrl.length < 3_400_000) return pngDataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      resolve(c.toDataURL('image/jpeg', 0.95));
    };
    img.onerror = () => resolve(pngDataUrl);
    img.src = pngDataUrl;
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


// ============================================================
// "Now Playing" Music Mini Player (Spotify embed or local MP3)
// ============================================================
const SPOTIFY_TRACK_ID = '5CgJdEc2uKyFAHvLMIOtXg';
const LOCAL_MUSIC_PATH = '/music/exalt.mp3';

function MusicPanel({ open, onClose }) {
  const [localTrackOk, setLocalTrackOk] = useState(null);
  const [bgVolume, setBgVolume] = useState(0.25);
  const audioRef = useRef(null);

  // Check immediately on page load so background music starts as soon as possible
  useEffect(() => {
    fetch(LOCAL_MUSIC_PATH, { method: 'HEAD' })
      .then((r) => {
        const type = r.headers.get('content-type') || '';
        setLocalTrackOk(r.ok && type.startsWith('audio/'));
      })
      .catch(() => setLocalTrackOk(false));
  }, []);

  // Auto-start local background MP3 at soft 25% volume (and retry on first user tap if browser blocks autoplay)
  useEffect(() => {
    if (!localTrackOk || !audioRef.current) return;
    const audio = audioRef.current;
    audio.volume = bgVolume;

    const tryPlay = () => {
      audio.play().catch(() => {});
    };
    tryPlay();

    const onFirstGesture = () => {
      tryPlay();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, [localTrackOk]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = bgVolume;
    }
  }, [bgVolume]);

  return (
    <aside className={`music-panel ${open ? '' : 'is-hidden'}`} aria-label="Now playing">
      <div className="music-panel-head">
        <div>
          <div className="music-panel-eyebrow">Now Playing</div>
          <div className="music-panel-title">Exalt</div>
        </div>
        <button type="button" className="kiosk-icon-btn" onClick={onClose} aria-label="Hide music player" title="Hide player (music keeps playing)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {localTrackOk ? (
        <div className="d-flex flex-column gap-2">
          <audio ref={audioRef} className="music-panel-audio" src={LOCAL_MUSIC_PATH} controls loop autoPlay />
          <label className="d-flex align-items-center gap-2 px-1" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
            <span>BG Volume</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={bgVolume}
              onChange={(e) => setBgVolume(Number(e.target.value))}
              style={{ flex: 1, accentColor: '#DF322E' }}
            />
            <span>{Math.round(bgVolume * 100)}%</span>
          </label>
        </div>
      ) : localTrackOk === false ? (
        <iframe
          title="Spotify: Exalt"
          className="music-panel-embed"
          src={`https://open.spotify.com/embed/track/${SPOTIFY_TRACK_ID}?utm_source=generator&theme=0&autoplay=1`}
          width="100%"
          height="152"
          frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        />
      ) : (
        <div className="music-panel-loading">Loading player…</div>
      )}
    </aside>
  );
}

// ============================================================
// Persistent Kiosk Top Bar (Brand + 4-Step Progress + Controls)
// ============================================================
function KioskTopBar({
  screen,
  soundEnabled,
  onToggleSound,
  musicOpen,
  onToggleMusic,
  darkMode,
  onToggleDarkMode
}) {
  const currentIdx = FLOW_STEPS.findIndex((s) => s.key === screen);
  const currentStep = FLOW_STEPS[currentIdx] || FLOW_STEPS[0];

  return (
    <header className="kiosk-topbar">
      <div className="mobile-step-indicator">
        <span className="mobile-step-pill">
          Step {currentIdx + 1} / {FLOW_STEPS.length}
        </span>
        <span>{currentStep.label}</span>
      </div>

      <nav className="step-stepper" aria-label="Photobooth steps">
        {FLOW_STEPS.map((step, idx) => {
          const isDone = idx < currentIdx;
          const isActive = idx === currentIdx;
          return (
            <React.Fragment key={step.key}>
              <div
                className={`stepper-item ${isActive ? 'active' : isDone ? 'done' : ''}`}
              >
                <span className="stepper-dot">
                  {isDone ? '✓' : idx + 1}
                </span>
                <span>{step.label}</span>
              </div>
              {idx < FLOW_STEPS.length - 1 && <span className="stepper-sep" />}
            </React.Fragment>
          );
        })}
      </nav>

      <div className="kiosk-tools">
        <button
          type="button"
          className={`kiosk-music-pill ${musicOpen ? 'active' : ''}`}
          onClick={onToggleMusic}
          title="Play photobooth song: Exalt"
          aria-label="Toggle Exalt music player"
        >
          <span className="eq-bars" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="music-pill-label">Exalt</span>
        </button>

        <button
          type="button"
          className={`kiosk-icon-btn ${soundEnabled ? '' : 'muted'}`}
          onClick={onToggleSound}
          title={soundEnabled ? 'Mute camera sounds' : 'Unmute camera sounds'}
          aria-label={soundEnabled ? 'Mute camera sounds' : 'Unmute camera sounds'}
        >
          {soundEnabled ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className={`kiosk-icon-btn ${darkMode ? 'active' : ''}`}
          onClick={onToggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {darkMode ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.93 4.93 1.41 1.41" />
              <path d="m17.66 17.66 1.41 1.41" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.34 17.66-1.41 1.41" />
              <path d="m19.07 4.93-1.41 1.41" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          )}
        </button>

      </div>
    </header>
  );
}

// ============================================================
// Inline SVG Schematic Icons (100% Offline, Raspberry Palette)
// ============================================================
function LayoutSchematicIcon({ layoutId }) {
  const stroke = PALETTE.oxblood;
  const fillSlot = 'rgba(233, 104, 103, 0.35)';

  if (layoutId === 'layout-a') {
    return (
      <svg width="24" height="50" viewBox="0 0 24 52" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="20" height="48" rx="3" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
        <rect x="5" y="6" width="14" height="11" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="5" y="19" width="14" height="11" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="5" y="32" width="14" height="11" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }

  if (layoutId === 'layout-b') {
    return (
      <svg width="24" height="50" viewBox="0 0 24 52" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="20" height="48" rx="3" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
        <rect x="5" y="5" width="14" height="8" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="5" y="15" width="14" height="8" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="5" y="25" width="14" height="8" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="5" y="35" width="14" height="8" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }

  if (layoutId === 'layout-c') {
    return (
      <svg width="36" height="50" viewBox="0 0 36 52" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="32" height="48" rx="3" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
        <rect x="5" y="6" width="12" height="17" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="19" y="6" width="12" height="17" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="5" y="25" width="12" height="17" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
        <rect x="19" y="25" width="12" height="17" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }

  if (layoutId === 'layout-d') {
    return (
      <svg width="36" height="50" viewBox="0 0 36 52" fill="none" aria-hidden="true">
        <rect x="2" y="2" width="32" height="48" rx="3" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
        <rect x="5" y="6" width="26" height="36" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
      </svg>
    );
  }

  return (
    <svg width="36" height="50" viewBox="0 0 36 52" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="32" height="48" rx="3" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
      <rect x="5" y="6" width="26" height="17" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
      <rect x="5" y="25" width="26" height="17" fill={fillSlot} stroke={stroke} strokeWidth="1.2" />
    </svg>
  );
}

function FramePreviewIcon({ frameId, size = 'md' }) {
  const w = size === 'sm' ? 24 : 38;
  const h = size === 'sm' ? 30 : 48;

  if (frameId === 'frame-1') {
    return (
      <svg width={w} height={h} viewBox="0 0 38 48" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="36" height="46" rx="5" fill={PALETTE.oxblood} />
        <polygon points="7,5 31,5 33,7 33,41 31,43 7,43 5,41 5,7" fill={PALETTE.offWhite} />
        <rect x="8" y="9" width="22" height="22" fill="rgba(233, 104, 103, 0.32)" stroke={PALETTE.crimson} strokeWidth="1.2" />
        <circle cx="13" cy="37" r="1.8" fill={PALETTE.scarlet} />
        <circle cx="19" cy="37" r="2.2" fill={PALETTE.oxblood} />
        <circle cx="25" cy="37" r="1.8" fill={PALETTE.scarlet} />
      </svg>
    );
  }

  if (frameId === 'frame-2') {
    return (
      <svg width={w} height={h} viewBox="0 0 38 48" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="36" height="46" rx="5" fill={PALETTE.offWhite} stroke={PALETTE.crimson} strokeWidth="2" strokeDasharray="3 2" />
        <rect x="4" y="4" width="12" height="40" fill="rgba(233, 104, 103, 0.35)" />
        <rect x="22" y="4" width="12" height="40" fill="rgba(233, 104, 103, 0.35)" />
        <rect x="7" y="9" width="24" height="21" fill="#FFFFFF" stroke={PALETTE.blushRose} strokeWidth="1.5" />
        <path d="M19 39 C15 35, 13 33, 16 31 C17.5 30, 19 31.5, 19 32.5 C19 31.5, 20.5 30, 22 31 C25 33, 23 35, 19 39 Z" fill={PALETTE.scarlet} />
      </svg>
    );
  }

  if (frameId === 'frame-5') {
    return (
      <svg width={w} height={h} viewBox="0 0 38 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="exaltPrism" x1="0" y1="0" x2="38" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D0A0B" />
            <stop offset="45%" stopColor="#1B1218" />
            <stop offset="72%" stopColor="#2EAA78" />
            <stop offset="88%" stopColor="#DF322E" />
            <stop offset="100%" stopColor="#3C78E6" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="36" height="46" rx="5" fill="url(#exaltPrism)" />
        <rect x="11" y="4.5" width="16" height="2.6" rx="1" fill="#FFFFFF" />
        <rect x="7" y="10" width="24" height="12" fill="rgba(255,255,255,0.08)" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="0.9" />
        <rect x="7" y="24" width="24" height="12" fill="rgba(255,255,255,0.08)" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="0.9" />
        <rect x="8" y="39" width="22" height="2" rx="1" fill="#FFFFFF" />
        <rect x="12" y="42.5" width="14" height="1.8" rx="0.9" fill="#F2877A" />
      </svg>
    );
  }

  if (frameId === 'frame-4') {
    return (
      <svg width={w} height={h} viewBox="0 0 38 48" fill="none" aria-hidden="true">
        <rect x="1" y="1" width="36" height="46" rx="5" fill="#161515" />
        <rect x="5" y="4" width="11" height="2" fill="#F4F3F1" />
        <rect x="5" y="7" width="8" height="2" fill="#F4F3F1" />
        <rect x="27.5" y="4" width="2.2" height="2.2" fill="#F4F3F1" />
        <rect x="30.8" y="4" width="2.2" height="2.2" fill="#F4F3F1" />
        <rect x="27.5" y="7.3" width="2.2" height="2.2" fill="#F4F3F1" />
        <rect x="30.5" y="7" width="1.2" height="1.2" fill="#F4F3F1" />
        <rect x="31.8" y="8.3" width="1.2" height="1.2" fill="#F4F3F1" />
        <rect x="7" y="11" width="24" height="11" fill="#2E2C2C" stroke="#EFE7DC" strokeOpacity="0.4" strokeWidth="0.8" />
        <rect x="7" y="24" width="24" height="11" fill="#2E2C2C" stroke="#EFE7DC" strokeOpacity="0.4" strokeWidth="0.8" />
        <circle cx="3" cy="20" r="2.2" fill="#EFE7DC" />
        <circle cx="35" cy="30" r="2.2" fill="#EFE7DC" />
        <rect x="6" y="38" width="17" height="3" rx="0.5" fill="#B2322D" />
        <rect x="15" y="42" width="17" height="3" rx="0.5" fill="#EFE7DC" />
      </svg>
    );
  }

  return (
    <svg width={w} height={h} viewBox="0 0 38 48" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="36" height="46" rx="5" fill={PALETTE.oxblood} />
      <rect x="9" y="4" width="20" height="40" fill={PALETTE.crimson} />
      {[6, 13, 20, 27, 34, 40].map((y) => (
        <React.Fragment key={y}>
          <rect x="3" y={y} width="4" height="4" rx="1" fill={PALETTE.offWhite} />
          <rect x="31" y={y} width="4" height="4" rx="1" fill={PALETTE.offWhite} />
        </React.Fragment>
      ))}
      <rect x="11" y="8" width="16" height="12" fill={PALETTE.offWhite} opacity="0.9" />
      <rect x="11" y="23" width="16" height="12" fill={PALETTE.offWhite} opacity="0.9" />
    </svg>
  );
}

// ============================================================
// SCREEN 1: Setup & Border Selection (Layout + Frame + Timer)
// ============================================================
function SetupScreen({
  selectedLayout,
  onSelectLayout,
  selectedFrame,
  onSelectFrame,
  countdownSeconds,
  onSelectTimer,
  miniPreviewUrl,
  onConfirmStart
}) {
  return (
    <Container fluid="xl" className="my-auto py-1 screen-enter">
      <div className="mb-3">
        <h1 className="tag-main-title">Select Your Preferred Border</h1>
        <p className="tag-subtitle">
          Pick a layout, choose your favorite frame style, set your timer, and strike a pose!
        </p>
      </div>

      <Row className="g-4 align-items-stretch">
        <Col xl={9} lg={8} className="d-flex flex-column justify-content-between gap-3">
          {/* Step 1: 5 Schematic Layout Cards */}
          <div>
            <div className="section-step-title">
              <span className="step-num-badge">1</span>
              Choose a Layout
            </div>
            <div className="layout-cards-grid">
              {LAYOUTS.map((layout) => {
                const isSelected = layout.id === selectedLayout.id;
                return (
                  <button
                    key={layout.id}
                    type="button"
                    className={`layout-choice-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelectLayout(layout.id)}
                  >
                    {isSelected && <span className="selection-check-badge">&#10003;</span>}
                    <div className="layout-schematic-wrap">
                      <LayoutSchematicIcon layoutId={layout.id} />
                    </div>
                    <div className="layout-card-title">{layout.title}</div>
                    <div className="layout-card-meta">
                      {layout.sizeLabel}
                      <br />
                      {layout.posesLabel}
                    </div>
                    {layout.isDefault && (
                      <span className="layout-default-pill">DEFAULT</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: 4 Independent Frame Cards (2x2 Grid) */}
          <div>
            <div className="section-step-title">
              <span className="step-num-badge">2</span>
              Choose a Frame
            </div>
            <div className="frame-cards-grid">
              {FRAMES.map((frame) => {
                const isSelected = frame.id === selectedFrame.id;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    className={`frame-choice-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelectFrame(frame.id)}
                  >
                    {isSelected && <span className="selection-check-badge">&#10003;</span>}
                    <div className="frame-mini-icon">
                      <FramePreviewIcon frameId={frame.id} />
                    </div>
                    <div>
                      <div className="frame-card-title">{frame.title}</div>
                      <div className="frame-card-subtitle">{frame.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Countdown Timer & Primary CTA */}
          <Row className="g-3 align-items-end">
            <Col md={5}>
              <div className="section-step-title">
                <span className="step-num-badge">3</span>
                Countdown Timer
              </div>
              <div className="timer-pill-group">
                {TIMERS.map((sec) => {
                  const isActive = countdownSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      className={`timer-pill-btn ${isActive ? 'active' : ''}`}
                      onClick={() => onSelectTimer(sec)}
                    >
                      {sec}S
                    </button>
                  );
                })}
              </div>
            </Col>
            <Col md={7}>
              <Button
                type="button"
                className="btn-tag-primary w-100"
                onClick={onConfirmStart}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>CONFIRM &amp; START</span>
                <span className="cta-meta-chip">
                  {selectedLayout.poseCount} {selectedLayout.poseCount === 1 ? 'Pose' : 'Poses'} &middot; {countdownSeconds}s
                </span>
              </Button>
            </Col>
          </Row>
        </Col>

        {/* Clean Studio Combination Preview Card */}
        <Col xl={3} lg={4}>
          <div className="mini-preview-card">
            <div className="mini-preview-stage">
              {miniPreviewUrl ? (
                <img
                  src={miniPreviewUrl}
                  alt={`${selectedLayout.title} with ${selectedFrame.title}`}
                  className="mini-preview-img"
                />
              ) : (
                <Spinner animation="border" className="tag-spinner" />
              )}
            </div>
            <div className="preview-combo-pill">
              {selectedLayout.code} &middot; {selectedFrame.title.replace(/^Frame \d+ · /, '')}
            </div>
          </div>
        </Col>
      </Row>
    </Container>
  );
}

// ============================================================
// SCREEN 2: Live Camera Capture & Countdown
// ============================================================
function CaptureScreen({
  layout,
  frame,
  countdownSeconds,
  retakeSlotIndex,
  existingPhotos,
  soundEnabled,
  onCaptureComplete,
  onCancelToPrevious
}) {
  const videoRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [poseIdx, setPoseIdx] = useState(
    retakeSlotIndex !== null ? retakeSlotIndex : 0
  );
  const [countLeft, setCountLeft] = useState(countdownSeconds);
  const [isFlashing, setIsFlashing] = useState(false);
  const [liveCaptured, setLiveCaptured] = useState(() => [...existingPhotos]);
  const [cameraError, setCameraError] = useState('');
  const [retrySeed, setRetrySeed] = useState(0);

  const isSingleRetake = retakeSlotIndex !== null;

  useEffect(() => {
    let cancelled = false;
    let stream = null;

    async function runSession() {
      setCameraError('');
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error(
            'Webcam access is not available in this browser context. Open via localhost or HTTPS.'
          );
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1440 }, facingMode: 'user' },
          audio: false
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;

        videoEl.srcObject = stream;
        await new Promise((resolve) => {
          if (videoEl.readyState >= 1) {
            resolve();
            return;
          }
          const onMeta = () => {
            videoEl.removeEventListener('loadedmetadata', onMeta);
            resolve();
          };
          videoEl.addEventListener('loadedmetadata', onMeta);
        });

        await videoEl.play().catch(() => {});
        if (cancelled) return;

        await sleep(450);
        if (cancelled) return;

        const targetSlots = isSingleRetake
          ? [retakeSlotIndex]
          : Array.from({ length: layout.poseCount }, (_, i) => i);

        const nextPhotos = [...existingPhotos];
        setLiveCaptured([...nextPhotos]);

        for (let step = 0; step < targetSlots.length; step++) {
          const slotIndex = targetSlots[step];
          if (cancelled) return;

          setPoseIdx(slotIndex);

          for (let sec = countdownSeconds; sec >= 1; sec--) {
            if (cancelled) return;
            setCountLeft(sec);
            if (soundEnabledRef.current) {
              playBeep(sec === 1);
            }
            await sleep(1000);
          }

          if (cancelled) return;
          setCountLeft(0);
          if (soundEnabledRef.current) {
            playShutterSound();
          }
          setIsFlashing(true);

          const frameDataUrl = captureMirroredFrame(videoEl);
          nextPhotos[slotIndex] = frameDataUrl;
          setLiveCaptured([...nextPhotos]);

          await sleep(160);
          if (!cancelled) {
            setIsFlashing(false);
          }

          if (step < targetSlots.length - 1) {
            await sleep(750);
          } else {
            await sleep(340);
          }
        }

        if (!cancelled) {
          onCaptureComplete(nextPhotos);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err.message || 'Could not access webcam. Check browser camera permissions.'
          );
        }
      }
    }

    runSession();

    return () => {
      cancelled = true;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [
    layout.id,
    layout.poseCount,
    countdownSeconds,
    retakeSlotIndex,
    isSingleRetake,
    retrySeed
  ]);

  const currentPrompt =
    countLeft === 1
      ? 'Hold it... Smile!'
      : POSE_PROMPTS[poseIdx % POSE_PROMPTS.length];

  return (
    <>
      <div className={`camera-flash-overlay ${isFlashing ? 'flashing' : ''}`} />

      <div className="capture-stage screen-enter">
        <div className="d-flex align-items-center justify-content-center gap-3 flex-wrap">
          <div className="pose-progress-pill">
            {isSingleRetake
              ? `Retaking Pose ${poseIdx + 1} of ${layout.poseCount}`
              : `Pose ${poseIdx + 1} of ${layout.poseCount}`}
          </div>
          <span className="preview-combo-pill">
            {layout.code} &middot; {frame.title.replace(/^Frame \d+ · /, '')}
          </span>
        </div>

        {cameraError ? (
          <div
            className="mini-preview-card w-100 text-center"
            style={{ maxWidth: '640px', padding: '32px' }}
          >
            <h3 className="fw-bold mb-2 text-tag-primary">
              Webcam Unavailable
            </h3>
            <p className="mb-3 text-tag-muted">
              {cameraError}
            </p>
            <div className="d-flex gap-3 flex-wrap justify-content-center">
              <Button
                type="button"
                className="btn-tag-primary"
                onClick={() => setRetrySeed((n) => n + 1)}
              >
                Retry Camera
              </Button>
              <Button
                type="button"
                className="btn-tag-outline"
                onClick={onCancelToPrevious}
              >
                {isSingleRetake ? 'Back to Editor' : 'Back to Setup'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="camera-frame-wrap">
            <span className="vf-corner vf-tl" />
            <span className="vf-corner vf-tr" />
            <span className="vf-corner vf-bl" />
            <span className="vf-corner vf-br" />

            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="mirrored-video"
            />
            {countLeft > 0 && (
              <div className="countdown-overlay">
                <div key={`${poseIdx}-${countLeft}`} className="countdown-ring-wrap">
                  <div className="countdown-number">{countLeft}</div>
                </div>
                <div className="countdown-hint-pill">{currentPrompt}</div>
              </div>
            )}
          </div>
        )}

        {/* Live Captured Thumbnail Strip */}
        <div className="capture-thumb-strip">
          {Array.from({ length: layout.poseCount }, (_, i) => {
            const shot = liveCaptured[i];
            const isCurrent = i === poseIdx;
            const cls = isCurrent
              ? 'capture-thumb-slot current'
              : shot
              ? 'capture-thumb-slot done'
              : 'capture-thumb-slot';
            return (
              <div key={i} className={cls} title={`Pose ${i + 1}`}>
                {shot ? <img src={shot} alt={`Captured pose ${i + 1}`} /> : `#${i + 1}`}
              </div>
            );
          })}
        </div>

        <Button
          type="button"
          className="btn-tag-outline"
          onClick={onCancelToPrevious}
        >
          {isSingleRetake ? 'Cancel Retake' : 'Cancel Session'}
        </Button>
      </div>
    </>
  );
}

// ============================================================
// SCREEN 3: Filter Selection, Live Frame Switch & Retake
// ============================================================
function EditScreen({
  layout,
  photos,
  selectedFilterId,
  onSelectFilter,
  selectedSlotIndex,
  onSelectSlot,
  onRetakeSlot,
  composedPreviewUrl,
  isFinishing,
  onFinishAndSave
}) {
  const sampleThumb = photos[0] || '';

  return (
    <Container fluid="xl" className="my-auto py-1 screen-enter">
      <div className="mb-3">
        <h1 className="tag-main-title mb-1">Pick a Filter or Retake a Pose</h1>
        <p className="tag-subtitle">
          Tap any photo on your strip to re-shoot a single pose, or pick a filter for your strip.
        </p>
      </div>

      <Row className="g-4 align-items-start">
        <Col lg={6}>
          <div className="edit-strip-card">
            {composedPreviewUrl ? (
              <div className="interactive-strip-stage">
                <img
                  src={composedPreviewUrl}
                  alt="Composed TAG Photostrip"
                  className="interactive-strip-img"
                />
                {layout.slots.map((slot, idx) => {
                  const isSlotSelected = selectedSlotIndex === slot.photoIndex;
                  return (
                    <button
                      key={`${slot.photoIndex}-${idx}`}
                      type="button"
                      className={`slot-hitbox ${isSlotSelected ? 'selected' : ''}`}
                      style={{
                        left: `${(slot.x / layout.width) * 100}%`,
                        top: `${(slot.y / layout.height) * 100}%`,
                        width: `${(slot.w / layout.width) * 100}%`,
                        height: `${(slot.h / layout.height) * 100}%`
                      }}
                      title={`Select or retake Pose ${slot.photoIndex + 1}`}
                      onClick={() => onSelectSlot(slot.photoIndex)}
                    >
                      <span
                        className="slot-retake-pill"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRetakeSlot(slot.photoIndex);
                        }}
                      >
                        &#8635; Retake
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-5">
                <Spinner animation="border" className="tag-spinner" />
              </div>
            )}

            {/* Touch-Friendly Pose Selection Chips */}
            <div className="pose-chip-row">
              {Array.from({ length: layout.poseCount }, (_, idx) => {
                const isActive = selectedSlotIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`pose-chip-btn ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectSlot(idx)}
                  >
                    Pose {idx + 1}
                  </button>
                );
              })}
            </div>

            <div
              className="mt-2 fw-semibold text-center text-tag-muted"
              style={{ fontSize: '0.82rem' }}
            >
              {selectedSlotIndex !== null
                ? `Pose ${selectedSlotIndex + 1} selected — tap "Retake Selected Photo" below.`
                : 'Tap any pose chip or photo slot above to retake a single shot.'}
            </div>
          </div>
        </Col>

        <Col lg={6} className="d-flex flex-column gap-3">
          {/* 6 Real-Time Photo Filters with Live User Thumbnail Swatches */}
          <div className="edit-strip-card align-items-stretch" style={{ padding: '20px' }}>
            <div className="section-step-title mb-3">
              Choose a Photo Filter
            </div>
            <div className="filters-grid">
              {FILTERS.map((filter) => {
                const isActive = filter.id === selectedFilterId;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    className={`filter-tile-btn ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectFilter(filter.id)}
                  >
                    <span
                      className="filter-swatch"
                      style={sampleThumb ? undefined : { background: filter.swatchBg }}
                    >
                      {sampleThumb && (
                        <img
                          src={sampleThumb}
                          alt=""
                          style={{ filter: filter.cssFilter }}
                        />
                      )}
                    </span>
                    <span>{filter.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="d-flex flex-column gap-2">
            <Button
              type="button"
              className="btn-tag-secondary w-100"
              disabled={selectedSlotIndex === null || isFinishing}
              onClick={() => {
                if (selectedSlotIndex !== null) {
                  onRetakeSlot(selectedSlotIndex);
                }
              }}
            >
              &#8635; Retake Selected Photo
              {selectedSlotIndex !== null ? ` (Pose ${selectedSlotIndex + 1})` : ''}
            </Button>

            <Button
              type="button"
              className="btn-tag-primary w-100"
              disabled={isFinishing || photos.length === 0}
              onClick={onFinishAndSave}
            >
              {isFinishing ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Generating 300 DPI Print...
                </>
              ) : (
                <>
                  <span>Finish &amp; Save</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </>
              )}
            </Button>
          </div>
        </Col>
      </Row>
    </Container>
  );
}

// ============================================================
// SCREEN 4: Scan-to-Download QR Screen & Laptop Auto-Save
// ============================================================
function QrScreen({
  autoResetLeft,
  autoResetMax,
  onExtendTimer,
  finalImageUrl,
  saveState,
  onEndSession,
  onRetrySave
}) {
  const [showWifiQr, setShowWifiQr] = useState(false);
  const handleLocalFallbackDownload = async () => {
    if (!finalImageUrl) return;
    const filename = saveState.filename || `TAG2026_${Date.now()}.png`;

    // Decode data URL synchronously so iPad/iOS keeps the user-tap gesture for navigator.share
    let blob;
    try {
      const [header, base64] = finalImageUrl.split(',');
      const mimeMatch = header.match(/data:([^;]+)/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      blob = new Blob([bytes], { type: mime });
    } catch {
      blob = null;
    }

    const isAppleTouch =
      typeof navigator !== 'undefined' &&
      (/iPad|iPhone|iPod/i.test(navigator.userAgent || '') ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    // iPadOS / iOS: native Share Sheet lets guests tap "Save Image" straight to Photos
    if (isAppleTouch && blob && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: blob.type });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'TAG Youth Photobooth' });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    // Standard Blob URL download (works across desktop, Android, and iPad Chrome/Safari fallback)
    if (blob) {
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (isAppleTouch) {
        window.open(saveState.downloadUrl || blobUrl, '_blank', 'noopener');
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 20000);
      return;
    }

    const link = document.createElement('a');
    link.href = saveState.downloadUrl || finalImageUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const pct = Math.max(0, Math.min(100, (autoResetLeft / autoResetMax) * 100));

  return (
    <Container fluid="xl" className="qr-screen-shell py-1 screen-enter">
      {/* Top-Left Auto-Reset Pill + Progress Bar */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div className="auto-reset-wrap">
          <span>Auto-reset in {autoResetLeft}s</span>
          <div className="auto-reset-track">
            <div className="auto-reset-fill" style={{ width: `${pct}%` }} />
          </div>
          <button
            type="button"
            className="extend-timer-btn"
            onClick={onExtendTimer}
            title="Add 30 more seconds"
          >
            +30s
          </button>
        </div>
      </div>

      {/* Center-Left QR & Center-Right Strip Preview */}
      <Row className="g-4 align-items-center justify-content-center my-auto">
        <Col lg={5} className="text-center text-lg-start">
          <div className="tag-eyebrow mb-1">&#10022; Session Complete</div>
          <h1 className="tag-main-title mb-3">Your Photo is Ready!</h1>

          <div className="qr-card-frame mb-3">
            {saveState.loading ? (
              <div
                className="d-flex flex-column align-items-center justify-content-center"
                style={{ width: 220, height: 220 }}
              >
                <Spinner animation="border" style={{ color: PALETTE.oxblood }} />
                <div
                  className="mt-3 fw-bold"
                  style={{ color: PALETTE.crimson, fontSize: '0.9rem' }}
                >
                  Saving to event laptop...
                </div>
              </div>
            ) : showWifiQr && saveState.wifiQrString ? (
              <div className="d-flex flex-column align-items-center">
                <QRCodeSVG
                  value={saveState.wifiQrString}
                  size={200}
                  fgColor={PALETTE.oxblood}
                  bgColor="#FFFFFF"
                  level="M"
                />
                <div
                  className="mt-2 fw-bold text-center"
                  style={{ color: PALETTE.oxblood, fontSize: '0.84rem' }}
                >
                  Scan to join Wi-Fi: {saveState.wifiSsid}
                </div>
              </div>
            ) : saveState.downloadUrl ? (
              <QRCodeSVG
                value={saveState.downloadUrl}
                size={220}
                fgColor={PALETTE.oxblood}
                bgColor="#FFFFFF"
                level="M"
              />
            ) : (
              <div
                className="d-flex flex-column align-items-center justify-content-center text-center p-2"
                style={{ width: 220, minHeight: 220 }}
              >
                <div className="fw-bold mb-2" style={{ color: PALETTE.scarlet }}>
                  Server Offline
                </div>
                <div style={{ color: PALETTE.crimson, fontSize: '0.84rem' }}>
                  Start the local Express server on port 5000 for mobile QR downloads.
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="btn-tag-outline mt-3"
                  onClick={onRetrySave}
                >
                  Retry Connection
                </Button>
              </div>
            )}
          </div>

          <p
            className="fw-bold mb-2 text-tag-muted"
            style={{ fontSize: '1.02rem' }}
          >
            {showWifiQr
              ? 'Step 1: Scan to join event Wi-Fi, then tap Back to Photo QR'
              : 'Scan with your phone camera to download your photo'}
          </p>

          {saveState.downloadUrl && !saveState.isPublicUrl && saveState.wifiQrString && (
            <div className="d-flex flex-wrap align-items-center justify-content-center justify-content-lg-start gap-2 mb-2">
              <button
                type="button"
                className="pose-chip-btn"
                onClick={() => setShowWifiQr((v) => !v)}
              >
                {showWifiQr ? 'Back to Photo QR' : 'Need Wi-Fi? Show Join QR'}
              </button>
            </div>
          )}

          {saveState.error && (
            <Alert
              variant="danger"
              className="mt-2 py-2 px-3 tag-alert-box"
            >
              <div className="fw-bold mb-1">Auto-save notice: {saveState.error}</div>
              <Button
                type="button"
                size="sm"
                className="btn-tag-secondary mt-1"
                onClick={handleLocalFallbackDownload}
              >
                Save PNG Directly on Laptop
              </Button>
            </Alert>
          )}
        </Col>

        <Col lg={4} className="text-center">
          {finalImageUrl && (
            <img
              src={finalImageUrl}
              alt="Completed TAG Photostrip"
              className="qr-final-strip-img"
            />
          )}
        </Col>

        {/* Far-Right / Bottom Actions */}
        <Col lg={3} className="d-flex flex-column align-items-stretch justify-content-center gap-2">
          <Button
            type="button"
            className="btn-tag-primary w-100"
            onClick={handleLocalFallbackDownload}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Download Photo</span>
          </Button>
          <Button
            type="button"
            className="btn-tag-secondary w-100"
            onClick={onEndSession}
          >
            NEXT GROUP
          </Button>
        </Col>
      </Row>
    </Container>
  );
}

// ============================================================
// MAIN APPLICATION CONTROLLER
// ============================================================
export default function App() {
  const [screen, setScreen] = useState('setup'); // 'setup' | 'capture' | 'edit' | 'qr'
  const [selectedLayoutId, setSelectedLayoutId] = useState(DEFAULT_LAYOUT_ID);
  const [selectedFrameId, setSelectedFrameId] = useState(DEFAULT_FRAME_ID);
  const [countdownSeconds, setCountdownSeconds] = useState(DEFAULT_TIMER);
  const [miniPreviewUrl, setMiniPreviewUrl] = useState('');

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicOpen, setMusicOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('tag_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  const [photos, setPhotos] = useState([]);
  const [retakeSlotIndex, setRetakeSlotIndex] = useState(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(null);
  const [selectedFilterId, setSelectedFilterId] = useState('original');

  const [composedPreviewUrl, setComposedPreviewUrl] = useState('');
  const [finalImageUrl, setFinalImageUrl] = useState('');
  const [isFinishing, setIsFinishing] = useState(false);

  const [saveState, setSaveState] = useState({
    loading: false,
    filename: '',
    downloadUrl: '',
    isPublicUrl: false,
    wifiSsid: '',
    wifiQrString: '',
    error: ''
  });
  const [autoResetLeft, setAutoResetLeft] = useState(AUTO_RESET_SECONDS);
  const [autoResetMax, setAutoResetMax] = useState(AUTO_RESET_SECONDS);

  const selectedLayout = useMemo(
    () => getLayoutById(selectedLayoutId),
    [selectedLayoutId]
  );
  const selectedFrame = useMemo(
    () => getFrameById(selectedFrameId),
    [selectedFrameId]
  );
  const selectedFilter = useMemo(
    () => getFilterById(selectedFilterId),
    [selectedFilterId]
  );

  // Sync dark mode attribute & persist preference
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    try {
      localStorage.setItem('tag_dark_mode', String(darkMode));
    } catch {
      // Ignore storage restrictions
    }
  }, [darkMode]);

  // Screen 1 live mini-preview whenever layout OR frame changes
  useEffect(() => {
    let active = true;
    setMiniPreviewUrl('');
    renderCompositeStrip({
      layout: selectedLayout,
      frame: selectedFrame,
      photos: [],
      filterCss: 'none',
      scale: 0.36
    }).then((url) => {
      if (active) setMiniPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [selectedLayout, selectedFrame]);

  // Screen 3 real-time composed strip with filter & frame applied
  useEffect(() => {
    if (screen !== 'edit' || photos.length === 0) return;
    let active = true;
    renderCompositeStrip({
      layout: selectedLayout,
      frame: selectedFrame,
      photos,
      filterCss: selectedFilter.cssFilter,
      scale: 0.65
    }).then((url) => {
      if (active) setComposedPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [screen, selectedLayout, selectedFrame, photos, selectedFilter]);

  const handleEndSession = () => {
    setScreen('setup');
    setPhotos([]);
    setRetakeSlotIndex(null);
    setSelectedSlotIndex(null);
    setSelectedFilterId('original');
    setComposedPreviewUrl('');
    setFinalImageUrl('');
    setSaveState({ loading: false, filename: '', downloadUrl: '', error: '' });
    setAutoResetLeft(AUTO_RESET_SECONDS);
    setAutoResetMax(AUTO_RESET_SECONDS);
  };

  // Screen 4 kiosk auto-reset timer
  useEffect(() => {
    if (screen !== 'qr') return;
    setAutoResetLeft(AUTO_RESET_SECONDS);
    setAutoResetMax(AUTO_RESET_SECONDS);

    const timerId = setInterval(() => {
      setAutoResetLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerId);
          handleEndSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timerId);
  }, [screen]);

  const handleExtendTimer = () => {
    setAutoResetLeft((prev) => {
      const next = Math.min(120, prev + 30);
      setAutoResetMax((m) => Math.max(m, next));
      return next;
    });
  };

  const handleConfirmStart = () => {
    setPhotos([]);
    setRetakeSlotIndex(null);
    setSelectedSlotIndex(null);
    setSelectedFilterId('original');
    setComposedPreviewUrl('');
    setFinalImageUrl('');
    setScreen('capture');
  };

  const handleCaptureComplete = (updatedPhotos) => {
    setPhotos(updatedPhotos);
    setRetakeSlotIndex(null);
    setSelectedSlotIndex(null);
    setScreen('edit');
  };

  const handleRetakeSlot = (slotIdx) => {
    setSelectedSlotIndex(slotIdx);
    setRetakeSlotIndex(slotIdx);
    setScreen('capture');
  };

  const uploadSessionToServer = async (finalDataUrl, rawShotsList) => {
    setSaveState({ loading: true, filename: '', downloadUrl: '', error: '' });
    try {
      const localMode = isLocalLanHost();
      const imagePayload = localMode
        ? finalDataUrl
        : await compressForCloudIfNeeded(finalDataUrl);

      const response = await fetch(getSaveEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finalImage: imagePayload,
          rawShots: localMode ? rawShotsList : [],
          layoutId: selectedLayout.id,
          layoutName: `${selectedLayout.fileTag}_${selectedFrame.fileTag}`
        })
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Server failed to save photo.');
      }
      setSaveState({
        loading: false,
        filename: data.filename,
        downloadUrl: data.downloadUrl,
        isPublicUrl: Boolean(data.isPublicUrl),
        wifiSsid: data.wifiSsid || '',
        wifiQrString: data.wifiQrString || '',
        error: ''
      });
    } catch (err) {
      setSaveState({
        loading: false,
        filename: '',
        downloadUrl: '',
        error: err.message || 'Could not reach local save server on port 5000.'
      });
    }
  };

  const handleFinishAndSave = async () => {
    if (isFinishing) return;
    setIsFinishing(true);
    try {
      const fullResUrl = await renderCompositeStrip({
        layout: selectedLayout,
        frame: selectedFrame,
        photos,
        filterCss: selectedFilter.cssFilter,
        scale: 1
      });
      setFinalImageUrl(fullResUrl);
      setScreen('qr');
      uploadSessionToServer(fullResUrl, photos);
    } finally {
      setIsFinishing(false);
    }
  };

  return (
    <main className="booth-shell">
      <KioskTopBar
        screen={screen}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        musicOpen={musicOpen}
        onToggleMusic={() => setMusicOpen((v) => !v)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
      />

      {!musicOpen && (
        <button
          type="button"
          className="music-fab-pill"
          onClick={() => setMusicOpen(true)}
          title="Open Spotify song: Exalt"
        >
          <span className="eq-bars" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>Song: Exalt</span>
        </button>
      )}

      <MusicPanel open={musicOpen} onClose={() => setMusicOpen(false)} />

      {screen === 'setup' && (
        <SetupScreen
          selectedLayout={selectedLayout}
          onSelectLayout={setSelectedLayoutId}
          selectedFrame={selectedFrame}
          onSelectFrame={setSelectedFrameId}
          countdownSeconds={countdownSeconds}
          onSelectTimer={setCountdownSeconds}
          miniPreviewUrl={miniPreviewUrl}
          onConfirmStart={handleConfirmStart}
        />
      )}

      {screen === 'capture' && (
        <CaptureScreen
          layout={selectedLayout}
          frame={selectedFrame}
          countdownSeconds={countdownSeconds}
          retakeSlotIndex={retakeSlotIndex}
          existingPhotos={photos}
          soundEnabled={soundEnabled}
          onCaptureComplete={handleCaptureComplete}
          onCancelToPrevious={() => {
            if (retakeSlotIndex !== null) {
              setRetakeSlotIndex(null);
              setScreen('edit');
            } else {
              setScreen('setup');
            }
          }}
        />
      )}

      {screen === 'edit' && (
        <EditScreen
          layout={selectedLayout}
          photos={photos}
          selectedFilterId={selectedFilterId}
          onSelectFilter={setSelectedFilterId}
          selectedSlotIndex={selectedSlotIndex}
          onSelectSlot={setSelectedSlotIndex}
          onRetakeSlot={handleRetakeSlot}
          composedPreviewUrl={composedPreviewUrl}
          isFinishing={isFinishing}
          onFinishAndSave={handleFinishAndSave}
        />
      )}

      {screen === 'qr' && (
        <QrScreen
          autoResetLeft={autoResetLeft}
          autoResetMax={autoResetMax}
          onExtendTimer={handleExtendTimer}
          finalImageUrl={finalImageUrl}
          saveState={saveState}
          onEndSession={handleEndSession}
          onRetrySave={() => uploadSessionToServer(finalImageUrl, photos)}
        />
      )}
    </main>
  );
}
