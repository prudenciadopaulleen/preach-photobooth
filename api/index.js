const fs = require('fs');
const path = require('path');
const os = require('os');

const TMP_PHOTOS_DIR = path.join(os.tmpdir(), 'tag_saved_photos');
const memoryCache = new Map();

function ensureDir() {
  try {
    fs.mkdirSync(TMP_PHOTOS_DIR, { recursive: true });
  } catch {
    // Ignore if already exists
  }
}

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string') {
    return Promise.resolve(JSON.parse(req.body));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  ensureDir();

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ ok: true, mode: 'vercel-serverless' }));
  }

  if (req.method === 'POST' && pathname === '/api/save-photo') {
    try {
      const body = await readJsonBody(req);
      const { finalImage, layoutName = 'Strip' } = body || {};

      if (typeof finalImage !== 'string' || !finalImage.trim()) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ success: false, error: 'Missing finalImage.' }));
      }

      const isJpeg = /^data:image\/jpe?g;base64,/i.test(finalImage);
      const ext = isJpeg ? 'jpg' : 'png';
      const contentType = isJpeg ? 'image/jpeg' : 'image/png';
      const base64Data = finalImage.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');

      const safeLayout = String(layoutName || 'Strip').replace(/[^a-zA-Z0-9]+/g, '') || 'Strip';
      const filename = `TAG2026_${safeLayout}_${formatTimestamp()}.${ext}`;
      const filePath = path.join(TMP_PHOTOS_DIR, filename);

      fs.writeFileSync(filePath, buffer);
      memoryCache.set(filename, { buffer, contentType, createdAt: Date.now() });

      // Keep memory cache bounded to recent 25 strips
      if (memoryCache.size > 25) {
        const oldestKey = memoryCache.keys().next().value;
        memoryCache.delete(oldestKey);
      }

      const proto = req.headers['x-forwarded-proto'] || 'https';
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const downloadUrl = `${proto}://${host}/download/${encodeURIComponent(filename)}`;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ success: true, filename, downloadUrl, isPublicUrl: true }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ success: false, error: err.message || 'Save failed.' }));
    }
  }

  if (req.method === 'GET' && pathname.startsWith('/download/')) {
    const rawName = decodeURIComponent(pathname.slice('/download/'.length));
    const safeName = path.basename(rawName || '');
    if (!safeName || !/\.(png|jpg|jpeg)$/i.test(safeName)) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ success: false, error: 'Invalid filename.' }));
    }

    const cached = memoryCache.get(safeName);
    if (cached) {
      res.statusCode = 200;
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.end(cached.buffer);
    }

    const filePath = path.join(TMP_PHOTOS_DIR, safeName);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      const isJpg = /\.jpe?g$/i.test(safeName);
      res.statusCode = 200;
      res.setHeader('Content-Type', isJpg ? 'image/jpeg' : 'image/png');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.end(buf);
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ success: false, error: 'Photo expired or not found.' }));
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  return res.end(JSON.stringify({ error: 'Not found' }));
};
