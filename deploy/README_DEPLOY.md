# AniForge — Deployment, Hosting & APK Signing Guide

Creator and Owner: **Shafiul Alam**  
Tagline: *Turn Stories Into Animation.*

## 1. Run Locally (Already Verified Ready)

Prerequisites present in this environment:
- Python 3.12 (`tools/python/python.exe`) + `numpy`
- Node.js 22 (`tools/node/node.exe`)
- Google Chrome (`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`)
- FFmpeg / ffprobe 9.1 (`tools/ffmpeg/bin/`)
- Bengali Fonts (`kalpurush.ttf`, `Nirmala.ttc`)

Start the backend + public web studio:
```powershell
& "C:\Users\HP\.gemini\antigravity\scratch\tools\python\python.exe" backend\server.py
```
Open: `http://127.0.0.1:8090`

Default owner account (override via environment variables before public launch!):
- `ANIFORGE_OWNER_EMAIL` (default `owner@aniforge.local`)
- `ANIFORGE_OWNER_PASSWORD` (default `AniForgeOwner!2026` — **CHANGE BEFORE PUBLIC DEPLOYMENT**)

## 2. Public Cloud Deployment (Docker)

```bash
export ANIFORGE_OWNER_EMAIL="shafiul@yourdomain.com"
export ANIFORGE_OWNER_PASSWORD="STRONG_UNIQUE_PASSWORD"
docker compose -f deploy/docker-compose.yml up --build -d
```

Recommended production additions for large multi-user traffic:
- Reverse proxy with HTTPS (Caddy or Nginx + Let's Encrypt)
- PostgreSQL + Redis/Celery worker queue
- S3-compatible object storage (Cloudflare R2 / MinIO / AWS S3)
- Dedicated CPU workers for 1080p long-form rendering (10–30+ min stories)

## 3. Android APK Build & Release Signing (Honest Status)

In this environment:
- Android SDK 36 + Build-Tools 36.0.0 + Gradle 9.5.0 cache are present.
- **JDK (`java.exe`) and a release keystore (`.jks`) are NOT installed locally.**
- Therefore, no APK has been compiled or fabricated.

To build & sign a real release APK on a machine with JDK 17 + Android Studio:
1. Install JDK 17 (Temurin or Android Studio JBR) and set `JAVA_HOME`.
2. Generate a signing keystore:
   ```bash
   keytool -genkey -v -keystore aniforge-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias aniforge
   ```
3. Configure `signingConfigs.release` in `app/build.gradle.kts` reading credentials from `local.properties` or CI secrets (never commit keys!).
4. Run `./gradlew assembleDebug assembleRelease`.
5. Upload the verified signed APK to **GitHub Releases** or place it in `data/releases/` for `/api/app-info` distribution.

## 4. Missing External Inputs Noted Honestly
- `Master-Prompt-2D-Video (1).pdf`: Not found inside the accessible workspace (`C:\Users\HP\.gemini\antigravity\scratch`).
- Custom PNG/SVG brand logo file: Only the existing vector mark in `app/src/main/res/drawable/ic_launcher_foreground.xml` and `ic_splash_logo.xml` exists — preserved verbatim without replacement.
- Public domain & cloud hosting credentials: Not provided; deployment configs are ready for launch.
