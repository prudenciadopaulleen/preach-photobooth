# 📸 TAG EXALT — Church Gathering Photobooth System

A secure, touch-optimized, full-featured digital photobooth system designed for church fellowships, youth gatherings, and celebration events (**TAG — The Anointed Generation / EXALT: Last Fellowship of the Year**).

---

## 🌟 Key Features

### 1. ⏱️ Continuous Automated Countdown Timer
- **User-selected countdown duration**: Attendees choose from **3 seconds**, **5 seconds**, or **10 seconds** before the session starts.
- **Continuous automatic flow**: Once "Start Session" is tapped, the selected countdown runs automatically for every pose (Shot 1 → Shot 2 → Shot 3 → Shot 4) with visual countdown animations, audio pips, screen flash, and pose prompts without stopping!

### 2. 🎞️ Authentic Retro & 90s Photo Filters
- **Retro 90s Grain**: Faded blacks, warm amber color cast, analog grain, and subtle vignette (disposable camera aesthetic).
- **Vintage Sepia**: Nostalgic warm monochrome glow.
- **Grainy B&W Noir**: High-contrast, silver-halide grainy monochrome (inspired by classic photobooths).
- **Holy Glow / Golden Hour**: Warm highlights and soft bloom for radiant group portraits.
- **35mm Analog Film**: Cinematic film tone with cyan/amber balance.
- **Vibrant Pop**: Crisp, punchy, saturated colors.
- **Natural**: True camera output.

### 3. 🎨 Custom Pubmat & Ticket Stub Designs
- **TAG EXALT (Pubmat Reference)**: Warm kraft & amber paper aesthetic, acoustic guitar vector emblem, floating musical notes, *"DEC 12 EXALT - LAST FELLOWSHIP OF THE YEAR!"*.
- **Vintage Theater Ticket Stub (Ticket Reference)**: Deep burgundy/wine red with perforated ticket borders, *"Row B2 | Show 02"*, *"SAVE THE BEST MOMENT"*, vintage script, and barcode.
- **Classic 90s Film Strip**: Analog wood tone with date timestamp (*"'26 12 12"*).
- **Heavenly Grace**: Pearl white and gold foil borders with a Christian cross emblem and scripture (*"James 1:17"*).
- **Church Stickers**: Attendees can stamp *"Blessed"*, *"TAG 2026"*, *"God is Good"*, *"EXALT"*, *"Fellowship"*, and hearts directly onto their strip.

### 4. 📱 Instant Mobile QR Code (No Printing Needed!)
- Rather than requiring costly photobooth printer paper, a high-resolution QR code is automatically generated for every session.
- Scanning the QR code with any smartphone camera opens a mobile download page with:
  - Full-resolution photo strip preview
  - **"Save Photo Strip to Phone"** instant download button
  - **Native Web Share** (share to Instagram Stories, WhatsApp, AirDrop, Messenger)
  - Grid of individual raw camera takes

### 5. 📋 Church Event Documentation Archive & Security
- **Guest Registration Check-in**: Collects participant names, ministry/cell group (e.g. *Youth Ministry, Worship Team, Ushers, TAG Kids, Visitors*), and optional Bible verse / dedication.
- **Secure Admin Portal** (Protected by PIN, default: `7777`):
  - Live statistics: Total sessions, total attendees documented, total photos taken.
  - Search & filter records by participant name, ministry, or session ID.
  - **"Download All Photos (ZIP)"**: One-click download of the complete event photo archive with organized folders and text log.
  - **"Export Attendee Log (CSV)"**: Documentation spreadsheet for church archives.
- **Kiosk Fullscreen Lock**: Prevents guests from accidentally closing or tampering with settings.

---

## 🚀 Quick Start Guide

### Step 1: Start the Photobooth Server
Open terminal in this directory and run:
```bash
npm start
```
*(Or simply double-click `start.bat` on Windows!)*

The console will display:
```
TAG Photobooth Server running on http://192.168.x.x:3000
Kiosk Screen: http://localhost:3000
Mobile LAN IP: http://192.168.x.x:3000
```

### Step 2: Open on the Photobooth PC / Laptop
Open Google Chrome or Edge and navigate to:
```
http://localhost:3000
```
Click the fullscreen icon in the top right to enter **Kiosk Fullscreen Mode**!

### Step 3: Wi-Fi for Mobile QR Scanning
Ensure the photobooth laptop and attendees' mobile phones are connected to the same church Wi-Fi or phone hotspot. When attendees scan the QR code on the screen, their phone will immediately open their photostrip download page!

---

## 🔐 Admin & Organizer Access
- Click the **Lock icon** in the top-right header.
- Enter the Organizer PIN: **`7777`**
- From here, church leaders and media ministry can search attendees, view all captured photostrips, download the complete ZIP archive, or export the attendance CSV.
