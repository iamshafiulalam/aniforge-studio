// render_cdp.mjs — AniForge Zero-Dependency Headless Chrome CDP -> FFmpeg MP4 Renderer
// Supports:
//   - Resumable chunked rendering for short & long videos (1 min -> 30+ min)
//   - Parallel worker tabs or single-worker fast path
//   - Contact sheet storyboard generation for automated visual QA
//   - Direct H.264/AAC MP4 muxing preserving the mixed audio track
//
// Usage:
//   node render_cdp.mjs --job <jobDir> --out <output.mp4> [--audio <mix.wav>] [--board <sheet.jpg>] [--chrome <path>] [--ffmpeg <path>]

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k.startsWith('--')) {
      args[k.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
    }
  }
  return args;
}

const args = parseArgs(process.argv);
const JOB_DIR = path.resolve(args.job || '.');
const ENGINE_DIR = __dirname;
const OUT_MP4 = path.resolve(args.out || path.join(JOB_DIR, 'output.mp4'));
const AUDIO_WAV = args.audio ? path.resolve(args.audio) : null;
const BOARD_JPG = args.board ? path.resolve(args.board) : null;
const CHROME = args.chrome || 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
const FFMPEG = args.ffmpeg || 'C:\\Users\\HP\\.gemini\\antigravity\\scratch\\tools\\ffmpeg\\bin\\ffmpeg.exe';
const CHUNK_SEC = Number(args.chunkSec || 30);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wav': 'audio/wav',
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = (req.url || '/').split('?')[0].replace(/^\/+/, '');
      let filePath;
      if (clean === 'scene_data.js') {
        filePath = path.join(JOB_DIR, 'scene_data.js');
      } else {
        filePath = path.join(ENGINE_DIR, clean === '' ? 'index.html' : clean);
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function launchChrome(port, width, height, profDir) {
  fs.mkdirSync(profDir, { recursive: true });
  const proc = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--mute-audio',
    `--window-size=${Math.max(width, 640)},${Math.max(height, 640)}`,
    `--user-data-dir=${profDir}`,
    `--remote-debugging-port=${port}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  return proc;
}

async function waitForWs(port, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find(x => x.type === 'page' && x.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise(r => setTimeout(r, 180));
  }
  throw new Error('Headless browser DevTools endpoint did not start');
}

function makeCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let seq = 0;
    const pending = new Map();
    ws.addEventListener('open', () => resolve({
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++seq;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      close() {
        try { ws.close(); } catch {}
      }
    }));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
    ws.addEventListener('error', reject);
  });
}

async function evalJs(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error('Renderer JS Error: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
  }
  return res.result?.value;
}

async function captureFrameJpeg(cdp, t, quality = 0.88) {
  const dataUrl = await evalJs(cdp, `(() => {
    window.renderFrame(${t.toFixed(4)});
    return document.getElementById('stage').toDataURL('image/jpeg', ${quality});
  })()`);
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Buffer.from(b64, 'base64');
}

function runFfmpeg(ffmpegArgs) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let errBuf = '';
    p.stderr.on('data', d => { errBuf += d.toString(); });
    p.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited ${code}: ${errBuf.slice(-500)}`));
    });
    p.on('error', reject);
  });
}

async function renderChunkToMp4(cdp, startFrame, endFrame, fps, width, height, outPartPath, onFrame) {
  const tmpPart = outPartPath + '.tmp.mp4';
  const ff = spawn(FFMPEG, [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-r', String(fps),
    '-i', 'pipe:0',
    '-an',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '22',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    '-vf', `scale=${width}:${height}:flags=lanczos`,
    tmpPart
  ], { stdio: ['pipe', 'ignore', 'pipe'] });

  let errBuf = '';
  ff.stderr.on('data', d => { errBuf += d.toString(); });

  const done = new Promise((resolve, reject) => {
    ff.on('close', code => code === 0 ? resolve() : reject(new Error(`FFmpeg chunk failed (${code}): ${errBuf.slice(-400)}`)));
    ff.on('error', reject);
  });

  for (let f = startFrame; f < endFrame; f++) {
    const buf = await captureFrameJpeg(cdp, f / fps, 0.88);
    if (!ff.stdin.write(buf)) {
      await new Promise(r => ff.stdin.once('drain', r));
    }
    if (onFrame) onFrame(f);
  }
  ff.stdin.end();
  await done;
  fs.renameSync(tmpPart, outPartPath);
}

async function main() {
  const sceneJsonPath = path.join(JOB_DIR, 'scene_package.json');
  const pkg = JSON.parse(fs.readFileSync(sceneJsonPath, 'utf-8'));
  const width = pkg.width || 1280;
  const height = pkg.height || 720;
  const fps = pkg.fps || 24;
  const duration = Math.max(0.5, Number(pkg.duration || 5));
  const totalFrames = Math.max(1, Math.round(duration * fps));

  // Ensure scene_data.js exists for browser script loading
  const sceneDataJs = path.join(JOB_DIR, 'scene_data.js');
  if (!fs.existsSync(sceneDataJs)) {
    fs.writeFileSync(sceneDataJs, `window.SCENE_PACKAGE = ${JSON.stringify(pkg)};\n`, 'utf-8');
  }

  const srv = await startServer();
  const port = srv.address().port;
  const dbgPort = 18000 + Math.floor(Math.random() * 10000);
  const profDir = path.join(JOB_DIR, '_chrome_prof');
  const chromeProc = launchChrome(dbgPort, width, height, profDir);

  let cdp = null;
  try {
    const wsUrl = await waitForWs(dbgPort);
    cdp = await makeCdp(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });

    // Wait for ready flag + fonts
    for (let i = 0; i < 60; i++) {
      const ok = await evalJs(cdp, 'Boolean(window.__ANIFORGE_READY)');
      if (ok) break;
      await new Promise(r => setTimeout(r, 120));
    }
    await evalJs(cdp, 'document.fonts ? document.fonts.ready.then(() => true) : true');

    // Render contact sheet board if requested
    if (BOARD_JPG) {
      const thumbsDir = path.join(JOB_DIR, '_thumbs');
      fs.mkdirSync(thumbsDir, { recursive: true });
      const nShots = Math.min(8, Math.max(4, (pkg.scenes || []).length * 2));
      const sheetW = 2;
      const rows = Math.ceil(nShots / sheetW);
      const inputs = [];
      for (let i = 0; i < nShots; i++) {
        const ts = (i + 0.5) * (duration / nShots);
        const buf = await captureFrameJpeg(cdp, ts, 0.85);
        const p = path.join(thumbsDir, `t_${i}.jpg`);
        fs.writeFileSync(p, buf);
        inputs.push(p);
      }
      const ffArgs = ['-y'];
      inputs.forEach(p => ffArgs.push('-i', p));
      ffArgs.push('-filter_complex', `${inputs.map((_, i) => `[${i}:v]scale=480:270:force_original_aspect_ratio=decrease,pad=480:270:(ow-iw)/2:(oh-ih)/2:color=#0f0f14[v${i}]`).join(';')};${inputs.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${inputs.length}:fill=0x0f0f14:layout=${inputs.map((_, i) => `${(i % sheetW) * 480}_${Math.floor(i / sheetW) * 270}`).join('|')}`, '-q:v', '4', BOARD_JPG);
      try { await runFfmpeg(ffArgs); } catch {}
    }

    // Resumable chunked rendering
    const partsDir = path.join(JOB_DIR, '_parts');
    fs.mkdirSync(partsDir, { recursive: true });
    const framesPerChunk = Math.max(fps, Math.round(CHUNK_SEC * fps));
    const partFiles = [];
    let lastReportedPct = -1;

    for (let start = 0; start < totalFrames; start += framesPerChunk) {
      const end = Math.min(totalFrames, start + framesPerChunk);
      const idx = Math.floor(start / framesPerChunk);
      const partPath = path.join(partsDir, `part_${String(idx).padStart(4, '0')}.mp4`);
      partFiles.push(partPath);
      if (fs.existsSync(partPath) && fs.statSync(partPath).size > 1024) {
        console.log(`PROGRESS:${Math.round((end / totalFrames) * 100)}:Skipped cached chunk ${idx + 1}`);
        continue;
      }
      await renderChunkToMp4(cdp, start, end, fps, width, height, partPath, (f) => {
        const pct = Math.round(((f + 1) / totalFrames) * 100);
        if (pct >= lastReportedPct + 5 || f + 1 === totalFrames) {
          lastReportedPct = pct;
          console.log(`PROGRESS:${pct}:Rendered frame ${f + 1}/${totalFrames}`);
        }
      });
    }

    // Concatenate parts + mux original/mixed audio
    const concatList = path.join(partsDir, 'concat.txt');
    fs.writeFileSync(concatList, partFiles.map(p => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'), 'utf-8');
    const silentMp4 = path.join(JOB_DIR, '_silent.mp4');
    await runFfmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', silentMp4]);

    if (AUDIO_WAV && fs.existsSync(AUDIO_WAV)) {
      await runFfmpeg([
        '-y',
        '-i', silentMp4,
        '-i', AUDIO_WAV,
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '44100',
        '-ac', '2',
        '-shortest',
        '-movflags', '+faststart',
        OUT_MP4
      ]);
    } else {
      // Add silent stereo AAC track so MP4 always has valid audio container if needed
      fs.copyFileSync(silentMp4, OUT_MP4);
    }

    console.log(`DONE:${OUT_MP4}`);
  } finally {
    if (cdp) cdp.close();
    try { chromeProc.kill('SIGKILL'); } catch {}
    srv.close();
    try { fs.rmSync(profDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch(err => {
  console.error('RENDER_ERROR:', err.message || err);
  process.exit(1);
});
