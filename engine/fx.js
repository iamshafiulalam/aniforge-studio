// fx.js — AniForge Atmospheric Effects, Style Presets, Subtitles & Creator Watermark
// Includes specialized Bangla 2D Horror Mode derived from supplied Skill.md principles.

AF.drawAtmosphere = (ctx, W, H, t, opts = {}) => {
  const { style = 'CARTOON_2D', weather = 'clear', lighting = 'normal' } = opts;

  // Rain streaks
  if (weather === 'rain' || weather === 'storm') {
    ctx.save();
    ctx.strokeStyle = 'rgba(200,225,255,0.42)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 85; i++) {
      const rx = ((AF.hash(i * 13.7) * (W + 200) - t * 240) % (W + 200) + (W + 200)) % (W + 200) - 100;
      const ry = ((AF.hash(i * 5.9) * H + t * 980) % (H + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 34);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rolling ground fog (Bangla Horror Mode / fog / night)
  if (weather === 'fog' || style === 'DARK_HORROR' || lighting === 'horror') {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const fx = ((i * 340 + t * (18 + i * 3)) % (W + 520)) - 260;
      const fy = H * (0.72 + (i % 3) * 0.08);
      const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 260);
      fg.addColorStop(0, 'rgba(185,205,225,0.16)');
      fg.addColorStop(1, 'rgba(185,205,225,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(fx, fy, 260, 72, 0, 0, window.TAU); ctx.fill();
    }
    ctx.restore();
  }

  // Floating fireflies / dust motes
  const isWarmDust = style === 'STORYBOOK' || style === 'VILLAGE_DRAMA';
  const count = style === 'DARK_HORROR' ? 18 : (isWarmDust ? 20 : 10);
  for (let i = 0; i < count; i++) {
    const px = ((AF.hash(i * 19.3) * W + Math.sin(t * 0.7 + i) * 35) % W + W) % W;
    const py = ((AF.hash(i * 8.1) * H * 0.75 + Math.cos(t * 0.9 + i * 1.4) * 26) % H + H) % H;
    const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 3.2 + i * 2.1));
    const col = style === 'DARK_HORROR' ? `rgba(255,214,110,${0.6 * pulse})` : `rgba(255,248,215,${0.35 * pulse})`;
    AF.ellipse(ctx, px, py, style === 'DARK_HORROR' ? 3.2 : 2.3, style === 'DARK_HORROR' ? 3.2 : 2.3, col, 0);
  }

  // Occasional subtle lightning flash in storm
  if (weather === 'storm' && (Math.sin(t * 0.65) > 0.975 && Math.sin(t * 27) > 0.2)) {
    ctx.fillStyle = 'rgba(230,242,255,0.28)';
    ctx.fillRect(0, 0, W, H);
  }

  // Subtle organic film grain & atmospheric mood grade by style preset
  if (style === 'DARK_HORROR') {
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, Math.min(W, H) * 0.20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.65, 'rgba(8,10,20,0.22)');
    vig.addColorStop(1, 'rgba(5,4,12,0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    // Faint moving cinema film-grain speckles
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let g = 0; g < 55; g++) {
      const gx = AF.hash(g * 17.3 + Math.floor(t * 12) * 3.1) * W;
      const gy = AF.hash(g * 29.7 + Math.floor(t * 12) * 5.7) * H;
      ctx.fillRect(gx, gy, 2, 2);
    }
  } else if (style === 'VILLAGE_DRAMA' || style === 'STORYBOOK') {
    ctx.fillStyle = 'rgba(255,190,115,0.06)';
    ctx.fillRect(0, 0, W, H);
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.34, W * 0.5, H * 0.5, Math.max(W, H) * 0.76);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(30,18,12,0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  } else if (style === 'COMIC_SKETCH') {
    // Subtle crisp frame border for graphic novel feel
    ctx.strokeStyle = 'rgba(20,16,28,0.65)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  } else {
    // Subtle cinematic vignette
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.38, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10,12,24,0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }
};

// Comic Speech Bubble pointing directly to the speaking character (matches Bengali 2D cartoon storytelling craft!)
AF.drawSpeechBubble = (ctx, W, H, anchorX, anchorY, text, speakerName = '', style = 'CARTOON_2D') => {
  if (!text || !text.trim()) return;
  const isPortrait = H > W;
  const fs = Math.round(isPortrait ? W * 0.036 : H * 0.031);
  ctx.save();
  ctx.font = `700 ${fs}px ${AF.hasBengali(text) ? window.FONT_BN : window.FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxW = Math.min(W * 0.44, 480);
  const lines = AF.wrapText(ctx, text.trim(), maxW).slice(0, 3);
  const lineH = fs * 1.32;
  const bw = Math.max(130, Math.min(maxW + 38, Math.max(...lines.map(l => ctx.measureText(l).width)) + 38));
  const bh = lines.length * lineH + 22;

  // Keep bubble fully inside safe screen margins
  const bx = AF.clamp(anchorX - bw / 2, 22, W - bw - 22);
  const by = AF.clamp(anchorY - bh - 34, 24, H - bh - 95);
  const tailX = AF.clamp(anchorX, bx + 24, bx + bw - 24);
  const tailTipY = Math.min(anchorY - 6, by + bh + 22);

  // Soft drop shadow
  ctx.save();
  ctx.translate(4, 5);
  AF.box(ctx, bx, by, bw, bh, 18, 'rgba(0,0,0,0.34)', 0);
  ctx.restore();

  const fillCol = style === 'DARK_HORROR' ? '#f5f2e9' : '#ffffff';
  const strokeCol = '#14111d';
  // Bubble body
  AF.box(ctx, bx, by, bw, bh, 18, fillCol, 3.0, strokeCol);
  // Pointer tail
  ctx.beginPath();
  ctx.moveTo(tailX - 10, by + bh - 2);
  ctx.lineTo(tailX, tailTipY);
  ctx.lineTo(tailX + 10, by + bh - 2);
  ctx.closePath();
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.lineWidth = 3.0;
  ctx.strokeStyle = strokeCol;
  ctx.stroke();
  // Clean inner join mask so outline doesn't cut across tail base
  AF.box(ctx, tailX - 11, by + bh - 6, 22, 6, 0, fillCol, 0);

  ctx.fillStyle = '#15121f';
  lines.forEach((ln, i) => {
    ctx.fillText(ln, bx + bw / 2, by + 11 + lineH * (i + 0.5));
  });
  ctx.restore();
};

// Sleek cinematic time-chip pill in top-left (e.g., "রাত ১২:০০", "পরদিন সকাল")
AF.drawTimeChip = (ctx, W, H, label) => {
  if (!label) return;
  const fs = Math.max(16, Math.round(Math.min(W, H) * 0.032));
  ctx.save();
  ctx.font = `700 ${fs}px ${AF.hasBengali(label) ? window.FONT_BN : window.FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(label).width + 32;
  const th = fs * 1.55;
  AF.box(ctx, 26, 24, tw, th, 999, 'rgba(11,13,22,0.78)', 2.0, 'rgba(245,198,92,0.65)');
  ctx.fillStyle = '#fde68a';
  ctx.fillText(label, 42, 24 + th / 2 + 1);
  ctx.restore();
};

// Optional subtitle bar with proper Bengali HarfBuzz font shaping (sleek minimal pill for narration!)
AF.drawSubtitle = (ctx, W, H, text, speakerName = '') => {
  if (!text || !text.trim()) return;
  const isPortrait = H > W;
  const fontSize = Math.round(isPortrait ? W * 0.038 : H * 0.031);
  ctx.save();
  ctx.font = `600 ${fontSize}px ${AF.hasBengali(text) ? window.FONT_BN : window.FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxW = W * 0.80;
  const lines = AF.wrapText(ctx, text.trim(), maxW).slice(0, 2);
  const lineH = fontSize * 1.32;
  const boxH = lines.length * lineH + 18;
  const boxY = H - boxH - (isPortrait ? 82 : 34);
  const textW = Math.max(...lines.map(l => ctx.measureText(l).width), 120);
  const boxW = Math.min(W * 0.86, textW + 42);

  AF.box(ctx, (W - boxW) / 2, boxY, boxW, boxH, 12, 'rgba(10,11,18,0.68)', 1.2, 'rgba(255,255,255,0.18)');
  ctx.fillStyle = '#f8fafc';
  lines.forEach((ln, i) => {
    ctx.fillText(ln, W / 2, boxY + 9 + lineH * (i + 0.5));
  });
  ctx.restore();
};

// Required subtle owner watermark in bottom-right corner
AF.drawWatermark = (ctx, W, H) => {
  const txt = 'Created by Shafiul Alam';
  const fs = Math.max(13, Math.round(Math.min(W, H) * 0.021));
  ctx.save();
  ctx.font = `600 ${fs}px ${window.FONT_UI}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(txt, W - 17, H - 11);
  ctx.fillStyle = 'rgba(244,244,248,0.68)';
  ctx.fillText(txt, W - 18, H - 12);
  ctx.restore();
};

// Scene transition overlay
AF.drawTransition = (ctx, W, H, sceneLocalT, sceneDur, transition = 'fade') => {
  const fadeLen = Math.min(0.45, sceneDur * 0.18);
  let alpha = 0;
  if (transition === 'fade' || transition === 'dip_black' || transition === 'dissolve') {
    if (sceneLocalT < fadeLen) alpha = 1 - sceneLocalT / fadeLen;
    else if (sceneLocalT > sceneDur - fadeLen) alpha = (sceneLocalT - (sceneDur - fadeLen)) / fadeLen;
  }
  if (alpha > 0.01) {
    ctx.fillStyle = `rgba(9,9,15,${AF.clamp(alpha)})`;
    ctx.fillRect(0, 0, W, H);
  }
};
