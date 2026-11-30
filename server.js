const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');
const QRCode = require('qrcode');
// archiver dynamically imported on demand to support ESM

const app = express();
const PORT = process.env.PORT || 3000;

const isVercel = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const BASE_DIR = isVercel ? path.join(os.tmpdir(), 'preach_booth') : __dirname;
const STORAGE_DIR = path.join(BASE_DIR, 'storage');
const SESSIONS_DIR = path.join(STORAGE_DIR, 'sessions');
const DATA_DIR = path.join(BASE_DIR, 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

const DEFAULT_CONFIG = {
  churchName: 'TAG - The Anointed Generation',
  eventTitle: 'EXALT - Last Fellowship of the Year',
  eventDate: 'DEC 12',
  eventSubtitle: 'Praise & Thanksgiving Celebration',
  adminPin: '7777',
  allowAnonymous: true,
  defaultTimer: 5,
  availableTimers: [3, 5, 10],
  soundEnabled: true,
  requirePinForAdmin: true
};

let memorySessions = [];
let memoryConfig = Object.assign({}, DEFAULT_CONFIG);

try {
  [STORAGE_DIR, SESSIONS_DIR, DATA_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
} catch (e) {
  console.warn('Filesystem read-only (Vercel serverless), using in-memory store:', e.message);
}



function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const disk = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      memoryConfig = Object.assign({}, DEFAULT_CONFIG, disk);
      return memoryConfig;
    }
  } catch (e) {}
  return memoryConfig;
}

function saveConfig(cfg) {
  memoryConfig = Object.assign({}, cfg);
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (e) {}
}

function loadSessions() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const disk = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
      if (Array.isArray(disk) && disk.length > 0) {
        return disk;
      }
    }
  } catch (e) {}
  return memorySessions;
}

function saveSessions(sessions) {
  memorySessions = sessions;
  try {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2), 'utf8');
  } catch (e) {}
}

function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        if (iface.address.startsWith('192.168.') || iface.address.startsWith('10.') || iface.address.startsWith('172.')) {
          addresses.unshift(iface.address);
        } else {
          addresses.push(iface.address);
        }
      }
    }
  }
  return addresses.length > 0 ? addresses[0] : 'localhost';
}

app.use(cors());
app.use(express.json({ limit: '65mb' }));
app.use(express.urlencoded({ extended: true, limit: '65mb' }));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(__dirname));

let cachedIndexHtml = '';
try {
  const p = path.join(__dirname, 'index.html');
  if (fs.existsSync(p)) cachedIndexHtml = fs.readFileSync(p, 'utf8');
} catch (e) {}

app.get('/', (req, res) => {
  if (cachedIndexHtml) {
    return res.setHeader('Content-Type', 'text/html; charset=utf-8').send(cachedIndexHtml);
  }
  const candidates = [
    path.join(__dirname, 'public', 'index.html'),
    path.join(__dirname, 'index.html')
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, 'utf8');
        cachedIndexHtml = content;
        return res.setHeader('Content-Type', 'text/html; charset=utf-8').send(content);
      }
    } catch (e) {}
  }
  res.send('<!DOCTYPE html><html><body>TAG Photobooth Server Running</body></html>');
});
// Serve memory-cached session images if not found on disk (crucial for serverless environments)
app.get(['/storage/sessions/:id/:file', '/api/storage/sessions/:id/:file'], (req, res, next) => {
  const { id, file } = req.params;
  const sessions = loadSessions();
  const s = sessions.find(item => item.id === id);
  if (s && s.stripDataUrl && (file === 'photostrip.png' || file === 'strip.png')) {
    const base64Data = s.stripDataUrl.replace(/^data:image\/\w+;base64,/, '');
    const imgBuffer = Buffer.from(base64Data, 'base64');
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(imgBuffer);
  }
  next();
});

app.get(['/api/session-image/:id', '/session-image/:id'], (req, res) => {
  const { id } = req.params;
  const cleanId = id.replace(/\.png$/, '');
  const sessions = loadSessions();
  const s = sessions.find(item => item.id === cleanId);
  if (s && s.stripDataUrl) {
    const base64Data = s.stripDataUrl.replace(/^data:image\/\w+;base64,/, '');
    const imgBuffer = Buffer.from(base64Data, 'base64');
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(imgBuffer);
  }
  const diskPath = path.join(SESSIONS_DIR, cleanId, 'photostrip.png');
  if (fs.existsSync(diskPath)) {
    return res.sendFile(diskPath);
  }
  res.status(404).send('Image not found');
});

app.use('/storage', express.static(STORAGE_DIR));

app.get(['/api/system-info', '/system-info'], (req, res) => {
  const localIp = getLocalIpAddress();
  const config = loadConfig();
  const proto = req.headers['x-forwarded-proto'] || (req.connection && req.connection.encrypted ? 'https' : 'http');
  const host = req.headers.host || (localIp + ':' + PORT);
  const baseUrl = host.includes('localhost') || host.includes('127.0.0.1') ? ('http://' + localIp + ':' + PORT) : (proto + '://' + host);
  res.json({
    localIp,
    port: PORT,
    baseUrl,
    churchName: config.churchName,
    eventTitle: config.eventTitle,
    eventDate: config.eventDate,
    eventSubtitle: config.eventSubtitle,
    availableTimers: config.availableTimers,
    defaultTimer: config.defaultTimer
  });
});

app.get('/api/config', (req, res) => {
  const config = loadConfig();
  const safe = Object.assign({}, config);
  delete safe.adminPin;
  res.json(safe);
});

app.post('/api/admin/verify', (req, res) => {
  const { pin } = req.body;
  const config = loadConfig();
  if (pin === config.adminPin) {
    return res.json({ success: true, message: 'Admin authenticated' });
  }
  return res.status(401).json({ success: false, message: 'Invalid Admin PIN' });
});

app.post('/api/config', (req, res) => {
  const { pin, newConfig } = req.body;
  const config = loadConfig();
  if (pin !== config.adminPin) {
    return res.status(401).json({ error: 'Unauthorized: Invalid Admin PIN' });
  }
  const updated = Object.assign({}, config, newConfig);
  saveConfig(updated);
  const safe = Object.assign({}, updated);
  delete safe.adminPin;
  res.json({ success: true, config: safe });
});

app.post(['/api/sessions', '/sessions'], async (req, res) => {
  try {
    const {
      names,
      ministry,
      dedication,
      timerSeconds,
      filterName,
      templateName,
      stripDataUrl,
      rawPhotos = []
    } = req.body;

    if (!stripDataUrl) {
      return res.status(400).json({ error: 'Missing photostrip image data' });
    }

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const sessionId = 'TAG-' + dateStr + '-' + randomSuffix;

    const sessionFolder = path.join(SESSIONS_DIR, sessionId);
    fs.mkdirSync(sessionFolder, { recursive: true });

    const stripBase64 = stripDataUrl.replace(/^data:image\/\w+;base64,/, '');
    const stripFileName = 'photostrip.png';
    const stripFilePath = path.join(sessionFolder, stripFileName);
    fs.writeFileSync(stripFilePath, Buffer.from(stripBase64, 'base64'));

    const savedShots = [];
    rawPhotos.forEach((dataUrl, idx) => {
      try {
        const rawBase64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
        const shotFileName = 'shot_' + (idx + 1) + '.jpg';
        const shotFilePath = path.join(sessionFolder, shotFileName);
        fs.writeFileSync(shotFilePath, Buffer.from(rawBase64, 'base64'));
        savedShots.push('/storage/sessions/' + sessionId + '/' + shotFileName);
      } catch (err) {
        console.error('Error saving shot ' + idx, err);
      }
    });

    const localIp = getLocalIpAddress();
    const proto = req.headers['x-forwarded-proto'] || (req.connection && req.connection.encrypted ? 'https' : 'http');
    const host = req.headers.host || (localIp + ':' + PORT);
    const origin = (host.includes('localhost') || host.includes('127.0.0.1')) ? ('http://' + localIp + ':' + PORT) : (proto + '://' + host);
    const downloadUrl = origin + '/download/' + sessionId;

    const qrCodeDataUrl = await QRCode.toDataURL(downloadUrl, {
      width: 480,
      margin: 2,
      color: { dark: '#2c1e13', light: '#fffdfa' },
      errorCorrectionLevel: 'H'
    });

    const newSession = {
      id: sessionId,
      timestamp: new Date().toISOString(),
      displayDate: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }),
      names: (names && names.trim()) ? names.trim() : 'Anonymous Guests',
      ministry: (ministry && ministry.trim()) ? ministry.trim() : 'Church Gathering',
      dedication: (dedication && dedication.trim()) ? dedication.trim() : '',
      timerSeconds: timerSeconds || 5,
      filterName: filterName || 'Original',
      templateName: templateName || 'TAG EXALT (Pubmat)',
      stripUrl: '/storage/sessions/' + sessionId + '/' + stripFileName,
      stripDataUrl: stripDataUrl,
      rawShots: savedShots,
      downloadUrl,
      qrCodeDataUrl
    };

    fs.writeFileSync(path.join(sessionFolder, 'meta.json'), JSON.stringify(newSession, null, 2), 'utf8');

    const sessions = loadSessions();
    sessions.unshift(newSession);
    saveSessions(sessions);

    console.log('Recorded session [' + sessionId + '] for ' + newSession.names);

    res.json({
      success: true,
      sessionId,
      session: newSession,
      downloadUrl,
      qrCodeDataUrl
    });
  } catch (err) {
    console.error('Error saving session:', err);
    res.status(500).json({ error: 'Failed to save session: ' + err.message });
  }
});

app.get(['/api/sessions', '/sessions'], (req, res) => {
  const sessions = loadSessions();
  res.json({ total: sessions.length, sessions });
});

app.get(['/api/sessions/:id', '/sessions/:id'], (req, res) => {
  const sessions = loadSessions();
  const session = sessions.find(s => s.id === req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  res.json(session);
});

app.delete(['/api/sessions/:id', '/sessions/:id'], (req, res) => {
  const { pin } = req.body;
  const config = loadConfig();
  if (pin !== config.adminPin) {
    return res.status(401).json({ error: 'Unauthorized: Invalid Admin PIN' });
  }
  const { id } = req.params;
  const sessions = loadSessions();
  const index = sessions.findIndex(s => s.id === id);
  if (index === -1) return res.status(404).json({ error: 'Session not found' });

  const sessionFolder = path.join(SESSIONS_DIR, id);
  if (fs.existsSync(sessionFolder)) {
    try { fs.rmSync(sessionFolder, { recursive: true, force: true }); } catch (e) {}
  }
  sessions.splice(index, 1);
  saveSessions(sessions);
  res.json({ success: true, message: 'Session deleted' });
});

app.get('/api/export/zip', async (req, res) => {
  const sessions = loadSessions();
  const config = loadConfig();
  const archiverModule = await import('archiver');
  const ArchiveClass = archiverModule.ZipArchive || archiverModule.default || archiverModule;
  const archive = new ArchiveClass({ zlib: { level: 9 } });
  const filename = config.churchName.replace(/[^a-zA-Z0-9]/g, '_') + '_Photobooth_Archive.zip';

  res.attachment(filename);
  archive.on('error', err => res.status(500).send({ error: err.message }));
  archive.pipe(res);

  let summary = 'CHURCH EVENT PHOTOBOOTH DOCUMENTATION ARCHIVE\r\n';
  summary += 'Event: ' + config.churchName + ' - ' + config.eventTitle + '\r\n';
  summary += 'Date: ' + config.eventDate + '\r\n';
  summary += 'Generated: ' + new Date().toLocaleString() + '\r\n';
  summary += 'Total Recorded Sessions: ' + sessions.length + '\r\n\r\n';
  summary += '=======================================================\r\n\r\n';

  sessions.forEach((s, idx) => {
    summary += '[#' + (idx + 1) + '] Session ID: ' + s.id + '\r\n';
    summary += 'Participants: ' + s.names + '\r\n';
    summary += 'Ministry/Group: ' + s.ministry + '\r\n';
    summary += 'Time: ' + s.displayDate + '\r\n';
    summary += 'Filter: ' + s.filterName + ' | Template: ' + s.templateName + '\r\n';
    if (s.dedication) summary += 'Message: ' + s.dedication + '\r\n';
    summary += '-------------------------------------------------------\r\n';

    const stripFilePath = path.join(SESSIONS_DIR, s.id, 'photostrip.png');
    if (fs.existsSync(stripFilePath)) {
      const sanitizedName = (s.names || 'Guests').replace(/[^a-zA-Z0-9_-]/g, '_');
      archive.file(stripFilePath, { name: 'Photostrips/' + s.id + '_' + sanitizedName + '.png' });
    }

    if (Array.isArray(s.rawShots)) {
      s.rawShots.forEach((shotUrl) => {
        const shotFilename = path.basename(shotUrl);
        const shotFilePath = path.join(SESSIONS_DIR, s.id, shotFilename);
        if (fs.existsSync(shotFilePath)) {
          archive.file(shotFilePath, { name: 'Raw_Shots/' + s.id + '/' + shotFilename });
        }
      });
    }
  });

  archive.append(summary, { name: 'ATTENDEES_DOCUMENTATION_LOG.txt' });
  archive.finalize();
});

app.get('/api/export/csv', (req, res) => {
  const sessions = loadSessions();
  let csv = 'Session ID,Timestamp,Participants,Ministry/Group,Dedication/Verse,Filter,Template,Strip URL\r\n';
  sessions.forEach(s => {
    const escapeCsv = (str) => '\"' + (str || '').toString().replace(/\"/g, '\"\"') + '\"';
    csv += [
      escapeCsv(s.id),
      escapeCsv(s.displayDate),
      escapeCsv(s.names),
      escapeCsv(s.ministry),
      escapeCsv(s.dedication),
      escapeCsv(s.filterName),
      escapeCsv(s.templateName),
      escapeCsv(s.stripUrl)
    ].join(',') + '\r\n';
  });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=\"photobooth_attendees_documentation.csv\"');
  res.send(csv);
});

app.get(['/download/:id', '/d/:id'], (req, res) => {
  const { id } = req.params;
  const sessions = loadSessions();
  const session = sessions.find(s => s.id === id);
  const config = loadConfig();

  if (!session) {
    return res.status(404).send('<!DOCTYPE html><html><body style="background:#18120d;color:#fff;text-align:center;padding:40px;font-family:sans-serif;"><h2>Session not found</h2><p>Please check with the booth coordinator.</p></body></html>');
  }

  const rawShotsHtml = (session.rawShots && session.rawShots.length > 0) ?
    '<div style="margin-top:24px;border-top:1px solid #3d2d22;padding-top:16px;"><div style="font-size:13px;font-weight:600;color:#cfbeaf;margin-bottom:10px;">Individual Shots (' + session.rawShots.length + ')</div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">' +
    session.rawShots.map((url, i) => '<a href="' + url + '" download="' + session.id + '_shot_' + (i+1) + '.jpg"><img src="' + url + '" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px;border:1px solid #433328;"/></a>').join('') +
    '</div></div>' : '';

  const imgSource = session.stripUrl || ('/api/session-image/' + session.id);

  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"><title>' + config.churchName + ' Photobooth</title><meta name="theme-color" content="#251a13"><style>*{box-sizing:border-box;margin:0;padding:0;}body{font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;background:linear-gradient(145deg,#18120d 0%,#241913 50%,#16100c 100%);color:#f7ede2;min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:20px 16px 40px;}.header{text-align:center;margin-bottom:16px;max-width:440px;width:100%;}.badge{display:inline-block;background:rgba(242,139,68,0.15);color:#f59e56;border:1px solid rgba(242,139,68,0.35);padding:4px 14px;border-radius:20px;font-size:12px;font-weight:600;text-transform:uppercase;margin-bottom:6px;}h1{font-size:20px;font-weight:700;color:#fffaf5;}.subtitle{font-size:13px;color:#bfa89b;margin-top:3px;}.container{max-width:440px;width:100%;background:#251b14;border:1px solid #433328;border-radius:22px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,0.5);display:flex;flex-direction:column;align-items:center;}.strip-wrapper{width:100%;max-width:300px;background:#110d0a;border-radius:14px;padding:8px;box-shadow:0 10px 24px rgba(0,0,0,0.6);margin-bottom:16px;}.strip-img{width:100%;height:auto;display:block;border-radius:8px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:default;}.meta-box{width:100%;background:#1d1510;border-radius:12px;padding:12px;margin-bottom:16px;border:1px solid #36281f;font-size:13px;}.meta-row{display:flex;justify-content:space-between;margin-bottom:5px;}.meta-row:last-child{margin-bottom:0;}.meta-label{color:#8e7b70;font-weight:500;}.meta-val{color:#fcece0;font-weight:600;text-align:right;}.dedication-box{margin-top:8px;padding-top:8px;border-top:1px dashed #3a2c22;font-style:italic;color:#f7a261;font-size:12px;text-align:center;}.btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:14px;border-radius:14px;font-size:15px;font-weight:700;text-decoration:none;cursor:pointer;border:none;}.btn-primary{background:linear-gradient(135deg,#f28b44 0%,#db6522 100%);color:#fff;box-shadow:0 6px 18px rgba(242,139,68,0.35);margin-bottom:10px;}.btn-secondary{background:#34261d;color:#ebdcd2;border:1px solid #4d3a2e;margin-bottom:10px;}.tip-box{margin-top:12px;padding:12px 14px;background:rgba(242,139,68,0.12);border:1px solid rgba(242,139,68,0.25);border-radius:12px;font-size:12px;color:#fcece0;line-height:1.5;text-align:center;width:100%;}</style></head><body><div class="header"><span class="badge">' + config.eventTitle + '</span><h1>' + config.churchName + '</h1><p class="subtitle">' + config.eventSubtitle + ' &bull; ' + config.eventDate + '</p></div><div class="container"><div class="strip-wrapper"><img src="' + imgSource + '" alt="Photobooth Strip" class="strip-img" id="photoStripImg"/></div><div class="meta-box"><div class="meta-row"><span class="meta-label">Participants</span><span class="meta-val">' + session.names + '</span></div><div class="meta-row"><span class="meta-label">Ministry</span><span class="meta-val">' + session.ministry + '</span></div><div class="meta-row"><span class="meta-label">Time</span><span class="meta-val">' + session.displayDate + '</span></div>' + (session.dedication ? '<div class="dedication-box">&ldquo;' + session.dedication + '&rdquo;</div>' : '') + '</div><button class="btn btn-primary" id="savePhotoBtn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>Save Photo to Gallery / Photos</button><a href="' + imgSource + '" download="' + session.id + '_photostrip.png" class="btn btn-secondary" id="directDlBtn"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>Download Image File</a><div class="tip-box"><strong>💡 Tip for Mobile (iPhone &amp; Android):</strong><br/>You can also <strong>press and hold (long-press)</strong> the photo strip above, then tap <strong>&ldquo;Save Image&rdquo;</strong> to add it directly to your Camera Roll!</div>' + rawShotsHtml + '</div><div style="margin-top:24px;text-align:center;font-size:12px;color:#7d6c62;"><p>&copy; ' + new Date().getFullYear() + ' ' + config.churchName + '</p><p style="margin-top:4px;">Thanks for celebrating with us!</p></div><script>const saveBtn = document.getElementById("savePhotoBtn"); const stripImg = document.getElementById("photoStripImg"); const imgUrl = stripImg.src; saveBtn.addEventListener("click", async () => { saveBtn.textContent = "Saving..."; try { const resp = await fetch(imgUrl); const blob = await resp.blob(); const file = new File([blob], "' + session.id + '_photostrip.png", { type: "image/png" }); if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "' + config.churchName + ' Photostrip" }); saveBtn.textContent = "✅ Saved to Photos!"; setTimeout(() => { saveBtn.textContent = "📲 Save Photo to Gallery / Photos"; }, 3500); return; } } catch(err) { console.warn("Share closed or unsupported:", err); } const a = document.createElement("a"); a.href = imgUrl; a.download = "' + session.id + '_photostrip.png"; document.body.appendChild(a); a.click(); document.body.removeChild(a); saveBtn.textContent = "✅ Downloaded to Phone!"; setTimeout(() => { saveBtn.textContent = "📲 Save Photo to Gallery / Photos"; }, 3500); });</script></body></html>';
  res.send(html);
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    const localIp = getLocalIpAddress();
    console.log('TAG Photobooth Server running on http://' + localIp + ':' + PORT);
  });
}

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found: ' + req.method + ' ' + req.url });
});

app.use((err, req, res, next) => {
  console.error('Unhandled photobooth server error:', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

module.exports = app;