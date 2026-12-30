// animator.js — AniForge Timeline Sequencer, Camera Director & Lip-Sync Driver
// Deterministically renders any frame at time t from window.SCENE_PACKAGE.

window.AF_ANIM = (function () {
  let pkg = null;
  let canvas = null;
  let ctx = null;
  let charMap = new Map();

  function loadPackage(data) {
    pkg = data;
    charMap = new Map();
    (pkg.characters || []).forEach(c => charMap.set(c.id, c));
    canvas = document.getElementById('stage');
    canvas.width = pkg.width || 1280;
    canvas.height = pkg.height || 720;
    ctx = canvas.getContext('2d');
  }

  function findScene(t) {
    const scenes = pkg.scenes || [];
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i];
      if (t >= s.startTime && t < s.endTime) return s;
    }
    return scenes[scenes.length - 1] || null;
  }

  function getAudioFrame(t) {
    const lip = pkg.lipSync || null;
    if (!lip || !lip.frames || !lip.frames.length) return { energy: 0, viseme: 'rest', isSpeech: false };
    const fps = lip.fps || 30;
    const idx = AF.clamp(Math.floor(t * fps), 0, lip.frames.length - 1);
    const f = lip.frames[idx];
    return {
      energy: typeof f === 'number' ? f : (f.e || 0),
      viseme: typeof f === 'object' ? (f.v || 'rest') : 'rest',
      isSpeech: typeof f === 'object' ? Boolean(f.s) : (f > 0.14)
    };
  }

  function findActiveLine(scene, t) {
    const lines = scene.dialogue || [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (t >= ln.startTime && t <= ln.endTime) return ln;
    }
    return null;
  }

  function computeCamera(scene, localT, dur, W, H) {
    const u = AF.clamp(localT / Math.max(dur, 0.01));
    const cam = scene.camera || {};
    const shot = cam.shot || 'wide';
    const motion = cam.motion || 'slow_push_in';

    let zoom = 1.0;
    let cx = W / 2;
    let cy = H / 2;
    let panX = 0;

    if (shot === 'close_up') zoom = 1.38;
    else if (shot === 'medium') zoom = 1.18;
    else if (shot === 'reaction') zoom = 1.28;
    else if (shot === 'establishing') zoom = 1.0;

    if (motion === 'slow_push_in') {
      zoom *= AF.lerp(1.0, 1.09, AF.easeInOut(u));
    } else if (motion === 'slow_pull_back') {
      zoom *= AF.lerp(1.09, 1.0, AF.easeInOut(u));
    } else if (motion === 'pan_right') {
      panX = AF.lerp(-55, 55, AF.easeInOut(u));
    } else if (motion === 'pan_left') {
      panX = AF.lerp(55, -55, AF.easeInOut(u));
    } else if (motion === 'track') {
      panX = AF.lerp(-85, 85, u);
    } else if (motion === 'handheld') {
      panX = Math.sin(localT * 1.9) * 8 + Math.cos(localT * 3.1) * 4;
      cy += Math.sin(localT * 2.5) * 4;
    }

    // Focus shift if target character is specified in close_up / reaction
    if (cam.focusCharId && (shot === 'close_up' || shot === 'reaction' || shot === 'medium')) {
      const target = (scene.characters || []).find(p => p.charId === cam.focusCharId);
      if (target) {
        const tx = AF.lerp(target.startX, target.endX ?? target.startX, u) * W;
        cx = AF.lerp(W / 2, tx, shot === 'close_up' ? 0.58 : 0.35);
        cy = AF.lerp(H / 2, H * 0.56, 0.35);
      }
    }

    return { zoom, cx, cy, panX };
  }

  function renderFrame(t) {
    if (!pkg || !ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const scene = findScene(t);
    if (!scene) {
      ctx.fillStyle = '#0f0f14';
      ctx.fillRect(0, 0, W, H);
      return;
    }

    const dur = Math.max(0.1, scene.endTime - scene.startTime);
    const localT = AF.clamp(t - scene.startTime, 0, dur);
    const u = localT / dur;
    const style = scene.style || pkg.style || 'CARTOON_2D';
    const cam = computeCamera(scene, localT, dur, W, H);
    const gY = AF.getGroundY(scene.background, H);
    const audio = getAudioFrame(t);
    const activeLine = findActiveLine(scene, t);
    const activeSpeakerId = activeLine ? activeLine.speakerId : null;
    const isNarration = !activeLine || activeLine.isNarration || activeSpeakerId === 'narrator';

    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // Apply camera transform
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.cx - cam.panX * 0.35, -cam.cy);

    // 1. Background (handcrafted 4-layer parallax OR universal procedural world!)
    if (scene.background === 'procedural' && scene.worldSpec) {
      AF.drawProceduralWorld(ctx, scene.worldSpec, W, H, t, cam.panX);
    } else {
      AF.drawBackground(ctx, scene.background, W, H, t, {
        timeOfDay: scene.timeOfDay || 'day',
        style,
        panX: cam.panX,
        labelText: scene.signText || '',
        lightsOut: Boolean(scene.lightsOut),
        busMoving: scene.busMoving !== false
      });
    }

    // 2. Scene props behind characters
    const props = scene.props || [];
    const baseScale = Math.min(W, H) / 720;
    props.forEach(pr => {
      if (pr.layer !== 'fg') {
        AF.drawProp(ctx, pr.name, pr.x * W, (pr.y ? pr.y * H : gY - 8), (pr.scale || 1) * baseScale, t, {
          color: pr.color,
          text: pr.text,
          openAmount: pr.openAmount || 0,
          flicker: pr.flicker
        });
      }
    });

    // Track screen-space head anchors for comic speech bubbles!
    const headAnchors = new Map();

    // 3. Cast characters sorted by depth (y/scale)
    const placements = (scene.characters || []).slice().sort((a, b) => (a.yOffset || 0) - (b.yOffset || 0));
    placements.forEach(pl => {
      const char = charMap.get(pl.charId);
      if (!char) return;
      const moveU = AF.clamp(u);
      const sx = (pl.startX ?? 0.5) * W;
      const ex = (pl.endX ?? pl.startX ?? 0.5) * W;
      const cx = AF.lerp(sx, ex, moveU);
      const cy = gY + (pl.yOffset || 0) * H;
      const facing = pl.facing ?? (ex < sx ? -1 : 1);
      const charScale = (pl.scale || 1.0) * baseScale * (H > W ? 1.15 : 1.06);

      // Compute approximate screen-space top-of-head coordinate for speech bubbles
      const worldHeadY = cy - (pl.action === 'sit' || pl.action === 'sit_talk' ? 190 : 225) * charScale;
      const screenX = W / 2 + (cx - cam.cx - cam.panX * 0.35) * cam.zoom;
      const screenY = H / 2 + (worldHeadY - cam.cy) * cam.zoom;
      headAnchors.set(char.id, { x: screenX, y: screenY });

      // STRICT LIP-SYNC: Only animate mouth for the active dialogue speaker!
      const isThisSpeaker = !isNarration && activeSpeakerId === char.id && audio.isSpeech;

      // Dynamic gaze toward active speaker or opposite character
      let lookX = 0;
      if (placements.length > 1 && !isThisSpeaker && activeSpeakerId) {
        const sp = placements.find(p => p.charId === activeSpeakerId);
        if (sp) {
          const spX = AF.lerp(sp.startX ?? 0.5, sp.endX ?? sp.startX ?? 0.5, moveU) * W;
          lookX = spX > cx ? facing * 0.7 : -facing * 0.7;
        }
      }

      AF.drawCharacter(ctx, char, {
        x: cx,
        y: cy,
        scale: charScale,
        facing,
        t,
        action: pl.action || 'idle',
        expression: pl.expression || 'neutral',
        isSpeaking: isThisSpeaker,
        speakEnergy: isThisSpeaker ? audio.energy : 0,
        viseme: isThisSpeaker ? audio.viseme : 'rest',
        lookX,
        lookY: pl.lookY || 0,
        handProp: pl.handProp || null,
        silhouette: Boolean(pl.silhouette)
      });
    });

    // 4. Foreground props
    props.forEach(pr => {
      if (pr.layer === 'fg') {
        AF.drawProp(ctx, pr.name, pr.x * W, (pr.y ? pr.y * H : gY + 18), (pr.scale || 1) * baseScale, t, {
          color: pr.color
        });
      }
    });

    ctx.restore();

    // 5. Screen-space atmosphere (fog, rain, dust, lantern vignette, style grade)
    AF.drawAtmosphere(ctx, W, H, t, {
      style,
      weather: scene.weather || 'clear',
      lighting: scene.lighting || 'normal'
    });

    // 5b. Sudden blackout overlay when story calls for lights going out ("আলো নিভে গেল")
    if (scene.lightsOut) {
      const flicker = t < scene.startTime + 0.6 ? (Math.sin(t * 42) > 0 ? 0.55 : 0.90) : 0.86;
      ctx.fillStyle = `rgba(3,4,8,${flicker})`;
      ctx.fillRect(0, 0, W, H);
    }

    // 5c. Cinematic Insert Overlays: Midnight Clock / Old Photograph with Handwritten Note / Ringing Phone!
    if (scene.overlay === 'old_photo') {
      ctx.save();
      ctx.fillStyle = 'rgba(8,8,14,0.48)';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(W * 0.5, H * 0.43);
      ctx.rotate(-0.025);
      const pw = Math.min(W, H) * 0.54;
      const ph = pw * 0.68;
      // Soft drop shadow
      AF.box(ctx, -pw / 2 - 4, -ph / 2 + 2, pw + 24, ph + 62, 12, 'rgba(0,0,0,0.48)', 0);
      AF.box(ctx, -pw / 2 - 14, -ph / 2 - 14, pw + 28, ph + 66, 10, '#ebe0c5', 4, '#362619');
      AF.box(ctx, -pw / 2, -ph / 2, pw, ph, 4, '#594636', 2.5, '#362619');
      // Subtle sepia vignette inside photo
      const sg = ctx.createRadialGradient(0, 0, pw * 0.1, 0, 0, pw * 0.62);
      sg.addColorStop(0, 'rgba(218,192,150,0.22)'); sg.addColorStop(1, 'rgba(30,18,10,0.45)');
      ctx.fillStyle = sg; ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      // Detailed elder father portrait in white panjabi inside the old photo
      AF.ellipse(ctx, 0, -ph * 0.16, pw * 0.10, pw * 0.12, '#cbb08a', 2.2, '#362619');
      AF.ellipse(ctx, -pw * 0.035, -ph * 0.17, pw * 0.015, pw * 0.018, '#362619', 0);
      AF.ellipse(ctx, pw * 0.035, -ph * 0.17, pw * 0.015, pw * 0.018, '#362619', 0);
      AF.poly(ctx, [[-pw * 0.04, -ph * 0.09], [pw * 0.04, -ph * 0.09], [pw * 0.05, -ph * 0.07], [-pw * 0.05, -ph * 0.07]], '#7a7570', 0);
      AF.box(ctx, -pw * 0.16, -ph * 0.02, pw * 0.32, ph * 0.48, 16, '#dfd2b8', 2.2, '#362619');
      // Handwritten note caption across bottom polaroid margin
      ctx.fillStyle = '#5c1919';
      const noteFs = Math.max(15, Math.round(pw * 0.048));
      ctx.font = `700 ${noteFs}px ${window.FONT_BN}`;
      ctx.textAlign = 'center';
      const capLines = AF.wrapText(ctx, scene.overlayCaption || 'পুরোনো ছবি', pw - 16).slice(0, 2);
      capLines.forEach((ln, idx) => ctx.fillText(ln, 0, ph / 2 + 16 + idx * (noteFs * 1.2)));
      ctx.restore();
    } else if (scene.overlay === 'letter_note') {
      ctx.save();
      ctx.fillStyle = 'rgba(8,8,14,0.52)';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(W * 0.5, H * 0.43);
      ctx.rotate(0.02);
      const nw = Math.min(W, H) * 0.56;
      const nh = nw * 0.64;
      AF.box(ctx, -nw / 2 + 6, -nh / 2 + 8, nw, nh, 8, 'rgba(0,0,0,0.42)', 0);
      AF.box(ctx, -nw / 2, -nh / 2, nw, nh, 8, '#f3e7c8', 3.5, '#3b2b1d');
      // Subtle ruled paper lines
      ctx.strokeStyle = 'rgba(100,75,55,0.28)'; ctx.lineWidth = 1.6;
      for (let i = 1; i <= 5; i++) {
        AF.line(ctx, [[-nw * 0.42, -nh * 0.36 + i * (nh * 0.12)], [nw * 0.42, -nh * 0.36 + i * (nh * 0.12)]], ctx.strokeStyle, 1.6);
      }
      ctx.fillStyle = '#4a1818';
      const nfs = Math.max(17, Math.round(nw * 0.052));
      ctx.font = `700 ${nfs}px ${AF.hasBengali(scene.overlayCaption || '') ? window.FONT_BN : window.FONT_UI}`;
      ctx.textAlign = 'center';
      const nlines = AF.wrapText(ctx, scene.overlayCaption || 'একটি পুরোনো চিঠি...', nw * 0.80).slice(0, 3);
      nlines.forEach((ln, idx) => ctx.fillText(ln, 0, -nfs * 0.8 + idx * (nfs * 1.45)));
      ctx.restore();
    } else if (scene.overlay === 'clock_midnight') {
      ctx.save();
      ctx.fillStyle = 'rgba(7,8,14,0.88)';
      ctx.fillRect(0, 0, W, H);
      ctx.translate(W * 0.5, H * 0.44);
      const r = Math.min(W, H) * 0.19;
      AF.ellipse(ctx, 0, 0, r + 14, r + 14, '#3b2c22', 4, '#0f0c14');
      AF.ellipse(ctx, 0, 0, r, r, '#f5ecd7', 3, '#1f1914');
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * window.TAU;
        AF.line(ctx, [[Math.sin(a) * r * 0.80, -Math.cos(a) * r * 0.80], [Math.sin(a) * r * 0.92, -Math.cos(a) * r * 0.92]], '#2c2219', h % 3 === 0 ? 4 : 2);
      }
      // Hands near 12:00 with subtle tick jitter
      const secA = ((t * 6) % 60) / 60 * window.TAU;
      AF.line(ctx, [[0, 0], [0, -r * 0.55]], '#18141c', 6);
      AF.line(ctx, [[0, 0], [Math.sin(0.02) * r * 0.72, -Math.cos(0.02) * r * 0.72]], '#18141c', 4);
      AF.line(ctx, [[0, 0], [Math.sin(secA) * r * 0.78, -Math.cos(secA) * r * 0.78]], '#b91c1c', 2.4);
      AF.ellipse(ctx, 0, 0, 6, 6, '#18141c', 0);
      ctx.fillStyle = '#fde68a';
      ctx.font = `700 ${Math.round(r * 0.30)}px ${window.FONT_BN}`;
      ctx.textAlign = 'center';
      ctx.fillText(scene.overlayCaption || 'রাত ১২:০০', 0, r + 48);
      ctx.restore();
    }

    // 5d. Cinematic time chip in top-left (e.g., "রাত ১২:০০", "পরদিন সকাল")
    if (scene.timeChip) {
      AF.drawTimeChip(ctx, W, H, scene.timeChip);
    }

    // 6. Optional title card for first 2.4 seconds of video (top-safe area so character faces stay clear!)
    if (pkg.showTitleCard && t < 2.4 && pkg.title) {
      const a = t < 0.4 ? t / 0.4 : (t > 1.8 ? (2.4 - t) / 0.6 : 1);
      ctx.save();
      ctx.globalAlpha = AF.clamp(a);
      const tfs = Math.round(Math.min(W, H) * 0.048);
      ctx.font = `700 ${tfs}px ${AF.hasBengali(pkg.title) ? window.FONT_BN : window.FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = Math.min(W * 0.88, ctx.measureText(pkg.title).width + 54);
      const th = tfs * 1.62;
      const ty = Math.round(H * 0.05);
      AF.box(ctx, (W - tw) / 2, ty, tw, th, 14, 'rgba(11,13,22,0.82)', 2.0, 'rgba(192,132,252,0.52)');
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(pkg.title, W / 2, ty + th / 2 + 1);
      ctx.restore();
    }

    // 7. Dialogue = COMIC SPEECH BUBBLE above speaker's head! Narration = sleek minimal bottom pill!
    if (pkg.showSubtitles !== false && activeLine && activeLine.text) {
      if (!isNarration && activeSpeakerId) {
        const anchor = headAnchors.get(activeSpeakerId) || { x: W * 0.5, y: H * 0.36 };
        AF.drawSpeechBubble(ctx, W, H, anchor.x, anchor.y, activeLine.text, activeLine.speakerName || '', style);
      } else {
        AF.drawSubtitle(ctx, W, H, activeLine.text, '');
      }
    }

    // 8. Required subtle owner watermark
    AF.drawWatermark(ctx, W, H);

    // 9. Scene transition fade
    AF.drawTransition(ctx, W, H, localT, dur, scene.transition || 'fade');
  }

  return {
    loadPackage,
    renderFrame,
    getMeta: () => ({
      width: pkg ? pkg.width : 1280,
      height: pkg ? pkg.height : 720,
      fps: pkg ? (pkg.fps || 24) : 24,
      duration: pkg ? (pkg.duration || 5) : 5
    })
  };
})();

window.renderFrame = t => window.AF_ANIM.renderFrame(t);
window.getMeta = () => window.AF_ANIM.getMeta();
