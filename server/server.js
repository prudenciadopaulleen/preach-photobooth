const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');

const HOST = '0.0.0.0';
const PORT = Number(process.env.PORT) || 5000;
const PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
const WIFI_SSID = (process.env.WIFI_SSID || '').trim();
const WIFI_PASSWORD = (process.env.WIFI_PASSWORD || '').trim();
const WIFI_SECURITY = (process.env.WIFI_SECURITY || 'WPA').trim().toUpperCase();
const SAVED_PHOTOS_DIR = path.join(__dirname, 'saved_photos');

function escapeWifiField(val) {
  return String(val || '').replace(/([\\;,:"])/g, '\\$1');
}

function getWifiQrString() {
  if (!WIFI_SSID) return '';
  const authType = WIFI_PASSWORD ? WIFI_SECURITY : 'nopass';
  return `WIFI:T:${authType};S:${escapeWifiField(WIFI_SSID)};P:${escapeWifiField(WIFI_PASSWORD)};;`;
}

// Ensure documentation directory exists on startup
fs.mkdirSync(SAVED_PHOTOS_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: '30mb' }));

/**
 * Picks the most likely reachable LAN IPv4 address for mobile devices on the same Wi-Fi/hotspot,
 * preferring physical Wi-Fi/Ethernet adapters and private LAN subnets over virtual interfaces.
 */
function getLocalIPv4() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;

      let score = 0;
      const lowerName = name.toLowerCase();

      // Penalize virtual / tunnel adapters
      if (
        /vethernet|vmware|virtualbox|vbox|docker|wsl|hyper-v|tailscale|zerotier|loopback|bridge|pseudo/.test(
          lowerName
        )
      ) {
        score -= 100;
      }

      // Prefer Wi-Fi / Ethernet physical interfaces
      if (/wi-fi|wifi|wlan|wireless|en0|eth0|ethernet/.test(lowerName)) {
        score += 50;
      }

      // Prefer standard private LAN ranges
      if (addr.address.startsWith('192.168.')) {
        score += 30;
      } else if (addr.address.startsWith('10.')) {
        score += 20;
      } else if (/^172\.(1[6-9]|2\d|3[01])\./.test(addr.address)) {
        score += 15;
      }

      candidates.push({ name, address: addr.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.length > 0 ? candidates[0].address : 'localhost';
}

/**
 * Converts a base64 PNG/JPEG data URL into a binary Buffer.
 */
function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    return null;
  }
  const base64Part = dataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  return Buffer.from(base64Part, 'base64');
}

/**
 * Formats local timestamp as YYYYMMDD_HHmmss.
 */
function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${y}${m}${d}_${hh}${mm}${ss}`;
}

// Health & LAN IP check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    lanIp: getLocalIPv4(),
    port: PORT,
    publicUrl: PUBLIC_URL || null,
    isPublicUrl: Boolean(PUBLIC_URL),
    wifiSsid: WIFI_SSID || null,
    savedPhotosDir: SAVED_PHOTOS_DIR
  });
});

// Save final composed photostrip + individual raw poses to ./saved_photos/
app.post('/api/save-photo', (req, res) => {
  try {
    const { finalImage, rawShots = [], layoutName = 'Strip' } = req.body || {};

    const finalBuffer = decodeDataUrl(finalImage);
    if (!finalBuffer || finalBuffer.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Missing or invalid finalImage payload.'
      });
    }

    const safeLayoutName =
      String(layoutName || 'Strip').replace(/[^a-zA-Z0-9]+/g, '') || 'Strip';
    const timestamp = formatTimestamp(new Date());
    const prefix = `TAG2026_${safeLayoutName}_${timestamp}`;
    const filename = `${prefix}.png`;
    const finalPath = path.join(SAVED_PHOTOS_DIR, filename);

    fs.writeFileSync(finalPath, finalBuffer);

    const rawFilenames = [];
    if (Array.isArray(rawShots)) {
      rawShots.forEach((shotDataUrl, idx) => {
        const rawBuf = decodeDataUrl(shotDataUrl);
        if (rawBuf && rawBuf.length > 0) {
          const rawFilename = `${prefix}_raw_${idx + 1}.png`;
          fs.writeFileSync(path.join(SAVED_PHOTOS_DIR, rawFilename), rawBuf);
          rawFilenames.push(rawFilename);
        }
      });
    }

    const lanIp = getLocalIPv4();
    const baseUrl = PUBLIC_URL || `http://${lanIp}:${PORT}`;
    const downloadUrl = `${baseUrl}/download/${encodeURIComponent(filename)}`;
    const wifiQrString = getWifiQrString();

    console.log(
      `[Saved] ${filename} (+${rawFilenames.length} raw shots) -> ${downloadUrl}`
    );

    return res.json({
      success: true,
      filename,
      rawFilenames,
      lanIp,
      isPublicUrl: Boolean(PUBLIC_URL),
      wifiSsid: WIFI_SSID || '',
      wifiQrString,
      downloadUrl
    });
  } catch (err) {
    console.error('[Error saving photo]', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to save photostrip.'
    });
  }
});

// Direct mobile download route with Content-Disposition: attachment
app.get('/download/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename || '');
  if (!safeName || !safeName.toLowerCase().endsWith('.png')) {
    return res.status(400).json({ success: false, error: 'Invalid filename.' });
  }

  const filePath = path.join(SAVED_PHOTOS_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, error: 'Photo not found.' });
  }

  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(filePath);
});

app.listen(PORT, HOST, () => {
  const lanIp = getLocalIPv4();
  console.log('====================================================');
  console.log(' TAG — The Anointed Generation Photobooth Server');
  console.log('----------------------------------------------------');
  console.log(` Local URL   : http://localhost:${PORT}`);
  console.log(` LAN QR URL  : http://${lanIp}:${PORT}`);
  if (PUBLIC_URL) {
    console.log(` Public QR   : ${PUBLIC_URL} (Works on 4G/5G Mobile Data!)`);
  }
  if (WIFI_SSID) {
    console.log(` Wi-Fi QR    : Enabled for SSID "${WIFI_SSID}"`);
  }
  console.log(` Saved Photos: ${SAVED_PHOTOS_DIR}`);
  console.log('====================================================');
});
