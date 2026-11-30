# TAG — The Anointed Generation Photobooth (December 12, 2026)

An offline-ready church youth event photobooth built with **React (Vite) + React Bootstrap + HTML5 Canvas + Node.js/Express**.

Designed to run standalone on an event laptop with zero database requirements:
- Automatically saves every final 300 DPI photostrip **and** individual raw poses to `./server/saved_photos/` for event documentation.
- Generates an instant LAN QR code so youth guests on the same Wi-Fi/hotspot can scan and download their photo strip directly to their phones.
- Includes 5 procedural Raspberry Red themed layouts out of the box, with support for custom transparent PNG frame overlays in `client/public/frames/`.

> **Note:** The previous version of this repository is preserved on the [`archive-v1`](https://github.com/prudenciadopaulleen/preach-photobooth/tree/archive-v1) branch.

---

## Project Structure

```text
.
├── client/                  # Vite + React + React Bootstrap + qrcode.react SPA
│   ├── public/frames/       # Optional transparent PNG frame overlays (layout-a.png .. layout-e.png)
│   └── src/
│       ├── App.jsx          # 4-screen photobooth flow (Setup -> Capture -> Edit -> QR)
│       ├── canvasUtils.js   # Procedural frame rendering, filters & Web Audio cues
│       ├── layouts.js       # Raspberry Red palette, filter definitions & 5 TAG layouts
│       ├── main.jsx         # Entry point (loads local Bootstrap 5.3 CSS + theme.css)
│       └── theme.css        # Complete Raspberry Red kiosk theme
└── server/                  # Lightweight Express API & LAN download server
    ├── saved_photos/        # Auto-created folder storing final strips + raw shots
    ├── package.json
    └── server.js            # Listens on 0.0.0.0:5000, auto-detects LAN IPv4
```

---

## Quick Setup & Run (Event Laptop)

Requires **Node.js 18+** installed on the laptop.

### 1. Start the Backend Server (`server/`)

```bash
cd server
npm install
npm start
```

The server listens on `http://0.0.0.0:5000` and logs the detected local LAN IPv4 URL (e.g., `http://192.168.1.25:5000`).

### 2. Start the Photobooth Client (`client/`)

Open a second terminal window:

```bash
cd client
npm install
npm start
```

Then open **http://localhost:5173** in Chrome or Edge on the event laptop (allow webcam permissions when prompted).

---

## Mobile LAN QR Code Setup

1. Connect both the **event laptop** and the **guests' phones** to the same Wi-Fi network or mobile hotspot (no internet access is needed).
2. On Windows, make sure **TCP Port 5000** is allowed through Windows Defender Firewall for Private/Public networks (or click **Allow access** when Node.js prompts on first run) so phones can reach `http://<laptop-lan-ip>:5000/download/...`.
3. Every captured strip and raw shot is automatically written to `server/saved_photos/` using filenames like:
   - `TAG2026_CinemaFilmstrip_20261212_184512.png`
   - `TAG2026_CinemaFilmstrip_20261212_184512_raw_1.png`

---

## Custom Transparent PNG Frames (Optional)

All 5 frames are rendered procedurally via HTML5 Canvas out of the box. If you want to override any frame with a custom graphic overlay:
1. Place transparent PNG files inside `client/public/frames/`:
   - `layout-a.png` (`600x1800` px) — Scrapbook Polaroid (3 poses)
   - `layout-b.png` (`600x1800` px) — Cinema Filmstrip (4 poses)
   - `layout-c.png` (`1200x1800` px) — Double Strip 4x6 (4 poses × 2 columns)
   - `layout-d.png` (`1200x1800` px) — Editorial Cover (1 pose)
   - `layout-e.png` (`1200x1800` px) — Duo Split (2 poses)
2. Keep the photo slot windows transparent so captured photos appear underneath.

---

## Option A: Let Guests Download on 4G/5G Mobile Data (No Wi-Fi Needed!)

If the event laptop has internet (e.g., connected to a staff phone's hotspot), you can keep **100% local auto-saving** to `server/saved_photos/` while giving guests a public HTTPS QR code that works on their own mobile data:

1. Start a free Cloudflare Quick Tunnel in a terminal:
   ```bash
   npx cloudflared tunnel --url http://localhost:5000
   ```
   *(Or install `cloudflared` once via `winget install Cloudflare.cloudflared`.)*
2. Copy the `https://....trycloudflare.com` URL it prints and start `server/` with `PUBLIC_URL`:
   - **Command Prompt (cmd):**
     ```cmd
     cd server
     set PUBLIC_URL=https://your-url.trycloudflare.com
     npm start
     ```
   - **PowerShell:**
     ```powershell
     cd server
     $env:PUBLIC_URL="https://your-url.trycloudflare.com"
     npm start
     ```

---

## Option B: 100% Offline Venue — Built-In Wi-Fi Auto-Join QR

If there is zero internet at the venue, turn on your laptop's Mobile Hotspot and pass `WIFI_SSID` and `WIFI_PASSWORD` when starting `server/`:

```powershell
cd server
$env:WIFI_SSID="TAG_Photobooth"
$env:WIFI_PASSWORD="tag2026"
npm start
```

Screen 4 will automatically display a **"Need Wi-Fi? Show Join QR"** button so guests can scan once to join your hotspot in 2 seconds before scanning their photo QR!
