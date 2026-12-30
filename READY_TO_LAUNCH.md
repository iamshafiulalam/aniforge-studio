# AniForge — Ready to Launch Guide (Shafiul Alam)

Everything is built, verified, and packaged inside **`AniForge-Deploy-Ready.zip`** (no local DB, no test MP4s, no secret keys).

## Option A — 24/7 Public Website (Recommended: Anyone on Mobile Data / Wi-Fi)

1. Extract `AniForge-Deploy-Ready.zip` into a new folder.
2. Create a new **GitHub repository** (e.g. `aniforge-studio`) and upload all extracted files.
3. Go to **Render.com** (or **Railway.app**) → **New Web Service** → connect your GitHub repo.
   - Render detects `render.yaml` & `backend/Dockerfile` automatically.
   - Railway detects `railway.json` & `backend/Dockerfile` automatically.
4. Set these **Environment Variables** before deploying:
   - `ANIFORGE_OWNER_EMAIL` = your email (e.g. `shafiul@yourdomain.com`)
   - `ANIFORGE_OWNER_PASSWORD` = a strong unique password
   - *(Optional)* `ANIFORGE_LLM_API_KEY` = your Gemini / OpenAI / Groq key (or paste it later inside **Owner Admin → AI Story Director**!)
5. Click **Deploy**. In 2–3 minutes you get a live **`https://...`** URL.
6. Open that URL → **Owner Admin** → copy the link and send it to anyone!
   - Friends click **Create Account** → log in → upload story + voice → generate & download their own MP4.
   - Per-user isolation + daily quota (`25 renders/24h` for normal users, unlimited for owner) are enabled automatically.

> Note: Render `starter` + `disk` is a paid plan for persistent storage. For a temporary free test, change `plan: starter` to `plan: free` and remove the `disk:` block in `render.yaml` (note: free container restarts clear saved files and have lower RAM/CPU).

## Option B — Share From This PC (Zero GitHub Needed)

Double-click **`Start-Public-Share.bat`** inside `C:\Users\HP\.gemini\antigravity\scratch\AniForge\`:
- `[1]` Local PC only (`http://127.0.0.1:8090`)
- `[2]` Same Wi-Fi / LAN (`http://<your-PC-IP>:8090`)
- `[3]` Public HTTPS via your free **Cloudflare Zero Trust Tunnel Token**
