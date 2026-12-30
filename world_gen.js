// world_gen.js — AniForge Universal Procedural 4-Layer World Generator
// Generates custom story-matched 2D parallax environments for ANY setting in the world
// (space/Mars, snow/mountains, desert, ocean/underwater, castle/palace, beach/island,
// cave, wedding, stadium, airplane, courtroom, police_station, market, jungle, fire).

AF.drawProceduralWorld = (ctx, spec, W, H, t, panX = 0) => {
  const theme = (spec && spec.theme) || 'fantasy';
  const gY = H * 0.81;
  const ink = window.INK;

  const palettes = {
    space: { top: '#050614', mid: '#0d1433', low: '#1b1d42', terrain1: '#5c2d26', terrain2: '#8a3e32', ground: '#6e3028', celestial: 'planet', particles: 'stars_dust', label: 'মহাশূন্য' },
    snow: { top: '#243b55', mid: '#4b79a1', low: '#cbd5e1', terrain1: '#94a3b8', terrain2: '#cbd5e1', ground: '#eef2f6', celestial: 'moon', particles: 'snow', label: 'বরফের পাহাড়' },
    desert: { top: '#4a2c40', mid: '#c06c48', low: '#f4b971', terrain1: '#c98448', terrain2: '#de9d56', ground: '#d49450', celestial: 'sun_big', particles: 'dust', label: 'মরুভূমি' },
    ocean: { top: '#032030', mid: '#07405c', low: '#0e607a', terrain1: '#073b4c', terrain2: '#0b4f66', ground: '#2a4a5e', celestial: 'light_rays', particles: 'bubbles', label: 'সমুদ্রতল' },
    beach: { top: '#2e86c1', mid: '#76c7eb', low: '#fce9c8', terrain1: '#1a7fb5', terrain2: '#2e9ed4', ground: '#ebd09a', celestial: 'sun_big', particles: 'dust', label: 'সমুদ্রসৈকত' },
    castle: { top: '#14172b', mid: '#2c3154', low: '#594a63', terrain1: '#211e33', terrain2: '#2f2a47', ground: '#332f3d', celestial: 'moon', particles: 'embers', label: 'রাজপ্রাসাদ' },
    cave: { top: '#0b090f', mid: '#1a1521', low: '#291d2b', terrain1: '#16111c', terrain2: '#221b2b', ground: '#2b2430', celestial: 'glow_opening', particles: 'embers', label: 'গুহা' },
    wedding: { top: '#42182b', mid: '#7a2540', low: '#d97757', terrain1: '#521a30', terrain2: '#6b223b', ground: '#8c3448', celestial: 'fairy_lights', particles: 'petals', label: 'বিয়ের আসর' },
    airplane: { top: '#1d3557', mid: '#457b9d', low: '#a8dadc', terrain1: '#dcebf2', terrain2: '#f1f5f9', ground: '#4a5568', celestial: 'clouds_fast', particles: 'dust', label: 'আকাশযাত্রা' },
    stadium: { top: '#0f2342', mid: '#1e3a5f', low: '#3d6b99', terrain1: '#1b314d', terrain2: '#28466b', ground: '#2d7a46', celestial: 'floodlights', particles: 'dust', label: 'খেলার মাঠ' },
    courtroom: { top: '#2b2019', mid: '#4a3525', low: '#6b4e37', terrain1: '#38271b', terrain2: '#4d3626', ground: '#593e2b', celestial: 'window_warm', particles: 'dust', label: 'আদালত' },
    police_station: { top: '#1d2d3a', mid: '#2f4659', low: '#4e677a', terrain1: '#233342', terrain2: '#32485c', ground: '#475569', celestial: 'window_warm', particles: 'dust', label: 'থানা' },
    market: { top: '#3c2a4d', mid: '#7c4d59', low: '#e69f5c', terrain1: '#2b1e36', terrain2: '#402c4d', ground: '#594c48', celestial: 'fairy_lights', particles: 'dust', label: 'বাজার' },
    fire: { top: '#1f0b0e', mid: '#6e1d16', low: '#d9532b', terrain1: '#2e1010', terrain2: '#4a1714', ground: '#291a19', celestial: 'glow_opening', particles: 'embers', label: 'আগুন' },
    jungle: { top: '#0f291e', mid: '#1c4d35', low: '#47825a', terrain1: '#133324', terrain2: '#1f4f38', ground: '#294228', celestial: 'light_rays', particles: 'dust', label: 'গভীর জঙ্গল' },
  };
  const p = Object.assign({}, palettes[theme] || palettes.castle, spec || {});

  // 1. Sky gradient
  const sg = ctx.createLinearGradient(0, 0, 0, gY);
  sg.addColorStop(0, p.top); sg.addColorStop(0.55, p.mid); sg.addColorStop(1, p.low);
  ctx.fillStyle = sg; ctx.fillRect(-100, -100, W + 200, H + 200);

  // 2. Celestial / key lighting layer
  if (p.celestial === 'planet' || theme === 'space') {
    for (let i = 0; i < 65; i++) {
      const sx = ((AF.hash(i * 5.3) * W - panX * 0.08) % W + W) % W;
      const sy = AF.hash(i * 9.7) * H * 0.65;
      const tw = 0.35 + 0.65 * Math.sin(t * 2.5 + i);
      AF.ellipse(ctx, sx, sy, 1.8, 1.8, `rgba(255,255,255,${tw})`, 0);
    }
    // Giant ringed planet
    AF.ellipse(ctx, W * 0.78 - panX * 0.1, H * 0.24, 72, 72, '#3b82f6', 0);
    ctx.save(); ctx.translate(W * 0.78 - panX * 0.1, H * 0.24); ctx.rotate(-0.28);
    ctx.strokeStyle = 'rgba(226,232,240,0.55)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.ellipse(0, 0, 128, 26, 0, 0, window.TAU); ctx.stroke();
    ctx.restore();
  } else if (p.celestial === 'sun_big') {
    const sx = W * 0.76 - panX * 0.1, sy = H * 0.28;
    const h = ctx.createRadialGradient(sx, sy, 14, sx, sy, 210);
    h.addColorStop(0, 'rgba(255,235,160,0.65)'); h.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(sx, sy, 210, 0, window.TAU); ctx.fill();
    AF.ellipse(ctx, sx, sy, 58, 58, '#fff2b0', 0);
  } else if (p.celestial === 'moon') {
    const mx = W * 0.80 - panX * 0.1, my = H * 0.20;
    const h = ctx.createRadialGradient(mx, my, 12, mx, my, 160);
    h.addColorStop(0, 'rgba(220,235,255,0.45)'); h.addColorStop(1, 'rgba(220,235,255,0)');
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(mx, my, 160, 0, window.TAU); ctx.fill();
    AF.ellipse(ctx, mx, my, 42, 42, '#f1f5f9', 0);
  } else if (p.celestial === 'light_rays') {
    for (let r = 0; r < 4; r++) {
      const rx = W * (0.18 + r * 0.22) + Math.sin(t * 0.8 + r) * 24;
      AF.poly(ctx, [[rx - 28, -20], [rx + 36, -20], [rx + 120, H], [rx - 95, H]], 'rgba(180,240,255,0.10)', 0);
    }
  } else if (p.celestial === 'fairy_lights') {
    ctx.strokeStyle = 'rgba(20,16,24,0.6)'; ctx.lineWidth = 2.5;
    AF.line(ctx, [[0, H * 0.14], [W * 0.5, H * 0.22], [W, H * 0.14]], ctx.strokeStyle, 2.5);
    for (let i = 1; i < 12; i++) {
      const fx = (i / 12) * W;
      const fy = H * 0.14 + Math.sin((i / 12) * Math.PI) * H * 0.08;
      const flick = 0.65 + 0.35 * Math.sin(t * 4 + i);
      const col = i % 2 === 0 ? '#fde047' : '#fb7185';
      const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, 28 * flick);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,200,100,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 28 * flick, 0, window.TAU); ctx.fill();
      AF.ellipse(ctx, fx, fy, 5, 5, '#fff', 0);
    }
  } else if (p.celestial === 'floodlights') {
    [0.16, 0.84].forEach(lx => {
      const x = W * lx;
      AF.box(ctx, x - 8, H * 0.12, 16, gY - H * 0.12, 2, '#1e293b', 2, ink);
      AF.poly(ctx, [[x - 24, H * 0.12], [x + 24, H * 0.12], [x + 220, gY], [x - 220, gY]], 'rgba(255,250,220,0.12)', 0);
      AF.box(ctx, x - 26, H * 0.09, 52, 24, 4, '#fff9d6', 2, ink);
    });
  } else if (p.celestial === 'glow_opening') {
    const g = ctx.createRadialGradient(W * 0.5, gY - 120, 18, W * 0.5, gY - 120, 320);
    g.addColorStop(0, theme === 'fire' ? 'rgba(255,140,40,0.65)' : 'rgba(210,160,120,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W * 0.5, gY - 120, 320, 0, window.TAU); ctx.fill();
  }

  // 3. Theme-specific architectural / landscape silhouettes (parallax 0.35–0.5)
  if (theme === 'snow' || theme === 'space' || theme === 'desert') {
    const peaks = [];
    ctx.fillStyle = p.terrain1;
    ctx.beginPath(); ctx.moveTo(-100, gY);
    for (let x = -100; x <= W + 180; x += 140) {
      const peak = theme === 'desert' ? 90 + AF.hash(x) * 45 : 175 + AF.hash(x * 0.7) * 135;
      if (theme === 'desert') {
        ctx.quadraticCurveTo(x + 70, gY - peak, x + 140, gY - 40);
      } else {
        ctx.lineTo(x + 70, gY - peak);
        ctx.lineTo(x + 140, gY - 40);
        peaks.push({ px: x + 70, py: gY - peak });
      }
    }
    ctx.lineTo(W + 180, gY + 30); ctx.lineTo(-100, gY + 30); ctx.closePath(); ctx.fill();
    // Snow caps pinned precisely onto the exact mountain peaks!
    if (theme === 'snow') {
      peaks.forEach(pk => {
        AF.poly(ctx, [[pk.px, pk.py], [pk.px - 28, pk.py + 52], [pk.px + 28, pk.py + 52]], '#f8fafc', 0);
      });
    }
    if (theme === 'space') {
      // Sleek parked spacecraft dome/rocket on far horizon!
      const rx = W * 0.24 - panX * 0.4;
      AF.poly(ctx, [[rx - 36, gY - 24], [rx - 22, gY - 155], [rx, gY - 195], [rx + 22, gY - 155], [rx + 36, gY - 24]], '#cbd5e1', 3, ink);
      AF.ellipse(ctx, rx, gY - 122, 13, 13, '#38bdf8', 2, ink);
      AF.poly(ctx, [[rx - 36, gY - 58], [rx - 62, gY - 18], [rx - 30, gY - 22]], '#dc2626', 2, ink);
      AF.poly(ctx, [[rx + 36, gY - 58], [rx + 62, gY - 18], [rx + 30, gY - 22]], '#dc2626', 2, ink);
    }
  } else if (theme === 'castle') {
    const cx = W * 0.5 - panX * 0.35;
    AF.box(ctx, cx - 220, gY - 230, 440, 220, 4, p.terrain1, 3, ink);
    AF.box(ctx, cx - 250, gY - 310, 82, 300, 3, p.terrain2, 3, ink);
    AF.box(ctx, cx + 168, gY - 310, 82, 300, 3, p.terrain2, 3, ink);
    AF.poly(ctx, [[cx - 260, gY - 310], [cx - 209, gY - 380], [cx - 158, gY - 310]], '#4c1d3d', 2.5, ink);
    AF.poly(ctx, [[cx + 158, gY - 310], [cx + 209, gY - 380], [cx + 260, gY - 310]], '#4c1d3d', 2.5, ink);
    // Warm castle windows & grand arch gate
    AF.box(ctx, cx - 48, gY - 120, 96, 118, 42, '#f59e0b', 3, ink);
    AF.box(ctx, cx - 140, gY - 170, 36, 48, 6, '#fde68a', 2, ink);
    AF.box(ctx, cx + 104, gY - 170, 36, 48, 6, '#fde68a', 2, ink);
  } else if (theme === 'beach') {
    AF.box(ctx, -100, gY - 96, W + 200, 84, 0, p.terrain1, 0);
    // Animated rolling surf waves
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 220 + t * 35) % (W + 240)) - 120;
      AF.line(ctx, [[wx, gY - 26], [wx + 120, gY - 26]], ctx.strokeStyle, 4);
    }
    AF.drawProp(ctx, 'tree', W * 0.14 - panX * 0.45, gY - 14, 1.15, t);
  } else if (theme === 'jungle') {
    for (let i = 0; i < 7; i++) {
      AF.drawProp(ctx, 'tree', ((i * 210 - panX * 0.45) % (W + 240)) - 40, gY - 20, 1.2 + (i % 2) * 0.25, t);
    }
  } else if (theme === 'courtroom' || theme === 'police_station') {
    AF.box(ctx, W * 0.30, H * 0.34, W * 0.40, gY - H * 0.34, 6, '#5c3c24', 3, ink);
    AF.box(ctx, W * 0.38, H * 0.16, W * 0.24, 48, 6, '#1e293b', 2.4, ink);
    ctx.fillStyle = '#fde68a'; ctx.font = `700 22px ${window.FONT_BN}`; ctx.textAlign = 'center';
    ctx.fillText(p.signText || p.label, W * 0.5, H * 0.16 + 32);
  } else if (theme === 'market' || theme === 'wedding') {
    for (let i = 0; i < 3; i++) {
      const sx = W * (0.18 + i * 0.32) - panX * 0.4;
      AF.box(ctx, sx - 90, gY - 140, 180, 128, 4, i % 2 === 0 ? '#7c2d3f' : '#3b526b', 2.6, ink);
      AF.poly(ctx, [[sx - 108, gY - 135], [sx, gY - 185], [sx + 108, gY - 135]], i % 2 === 0 ? '#eab308' : '#e11d48', 2.4, ink);
    }
  } else if (theme === 'airplane') {
    // Soft moving clouds below fuselage aisle
    for (let c = 0; c < 6; c++) {
      const cx = ((c * 260 - t * 110) % (W + 300) + (W + 300)) % (W + 300) - 120;
      AF.ellipse(ctx, cx, gY - 90 - (c % 3) * 40, 95, 28, 'rgba(255,255,255,0.75)', 0);
    }
    AF.box(ctx, -100, H * 0.62, W + 200, H * 0.45, 0, '#334155', 0);
  }

  // 4. Ground plane
  AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, p.ground, 0);

  // 5. Location signboard if supplied and not courtroom/police
  if (p.signText && theme !== 'courtroom' && theme !== 'police_station') {
    const fs = 19;
    ctx.save();
    ctx.font = `700 ${fs}px ${window.FONT_BN}`;
    const sw = Math.min(300, ctx.measureText(p.signText).width + 36);
    AF.box(ctx, W * 0.5 - sw / 2, H * 0.14, sw, 36, 8, 'rgba(12,14,24,0.72)', 2, 'rgba(253,230,138,0.65)');
    ctx.fillStyle = '#fde68a'; ctx.textAlign = 'center';
    ctx.fillText(p.signText, W * 0.5, H * 0.14 + 24);
    ctx.restore();
  }

  // 6. Theme-matched animated foreground particles!
  if (p.particles === 'snow') {
    ctx.fillStyle = 'rgba(248,250,252,0.85)';
    for (let i = 0; i < 65; i++) {
      const fx = ((AF.hash(i * 11.3) * W + Math.sin(t + i) * 28) % W + W) % W;
      const fy = ((AF.hash(i * 4.7) * H + t * (55 + (i % 4) * 18)) % H);
      AF.ellipse(ctx, fx, fy, 2.5 + (i % 3), 2.5 + (i % 3), ctx.fillStyle, 0);
    }
  } else if (p.particles === 'bubbles') {
    ctx.strokeStyle = 'rgba(200,245,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const bx = (AF.hash(i * 7.1) * W + Math.sin(t * 1.4 + i) * 16) % W;
      const by = H - ((AF.hash(i * 3.9) * H + t * (40 + (i % 3) * 22)) % H);
      AF.ellipse(ctx, bx, by, 4 + (i % 5) * 2, 4 + (i % 5) * 2, null, 2, ctx.strokeStyle);
    }
  } else if (p.particles === 'embers' || p.particles === 'petals') {
    const col = p.particles === 'embers' ? 'rgba(255,140,45,0.82)' : 'rgba(251,113,133,0.85)';
    for (let i = 0; i < 32; i++) {
      const px = ((AF.hash(i * 13.1) * W + Math.sin(t * 1.6 + i) * 40) % W + W) % W;
      const py = p.particles === 'embers'
        ? H - ((AF.hash(i * 5.2) * H + t * (65 + (i % 4) * 22)) % H)
        : ((AF.hash(i * 5.2) * H + t * (50 + (i % 3) * 18)) % H);
      AF.ellipse(ctx, px, py, p.particles === 'petals' ? 5 : 2.8, p.particles === 'petals' ? 3 : 2.8, col, 0, 0, t + i);
    }
  }
};
