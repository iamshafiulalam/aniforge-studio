// backgrounds.js — AniForge 4-Layer Parallax Cartoon Environments
// Each environment renders cleanly in both 16:9 and 9:16 with animated sky,
// lighting by timeOfDay, parallax offsets, and rich story-accurate architecture.

AF.getSkyColors = (timeOfDay = 'day', style = 'CARTOON_2D') => {
  if ((style === 'DARK_HORROR' && timeOfDay !== 'morning' && timeOfDay !== 'day') || timeOfDay === 'horror') {
    return { top: '#0c1020', mid: '#1b2238', low: '#2a2438', sun: '#dce6f7', isNight: true, ground: '#1a1924' };
  }
  switch (timeOfDay) {
    case 'night':
      return { top: '#0e172a', mid: '#1c2b48', low: '#2c3d5e', sun: '#eef2ff', isNight: true, ground: '#1e2736' };
    case 'evening':
    case 'sunset':
      return { top: '#3c3b6e', mid: '#b55f66', low: '#f4a261', sun: '#ffe8a3', isNight: false, ground: '#5c4b41' };
    case 'morning':
      return { top: '#5ca4db', mid: '#9fd3f5', low: '#fce9c8', sun: '#fff4c2', isNight: false, ground: '#6d8f58' };
    case 'storm':
      return { top: '#1e293b', mid: '#334155', low: '#475569', sun: '#94a3b8', isNight: true, ground: '#27303d' };
    case 'day':
    default:
      return { top: '#4a9fe0', mid: '#87c9f5', low: '#daf1ff', sun: '#fff6b8', isNight: false, ground: '#64a352' };
  }
};

AF.drawSky = (ctx, W, H, sky, t, panX = 0) => {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.78);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.58, sky.mid);
  g.addColorStop(1, sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(-100, -100, W + 200, H + 200);

  // Stars if night
  if (sky.isNight) {
    for (let i = 0; i < 48; i++) {
      const sx = ((AF.hash(i * 3.1) * W * 1.4 - panX * 0.08) % (W + 80) + (W + 80)) % (W + 80) - 40;
      const sy = AF.hash(i * 7.3) * H * 0.45;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7));
      AF.ellipse(ctx, sx, sy, 1.8 + AF.hash(i) * 1.6, 1.8 + AF.hash(i) * 1.6, `rgba(244,248,255,${tw})`, 0);
    }
    // Soft glowing full/crescent moon matched smoothly to sky
    const mx = W * 0.78 - panX * 0.1;
    const my = H * 0.18;
    const halo = ctx.createRadialGradient(mx, my, 12, mx, my, 150);
    halo.addColorStop(0, 'rgba(220,235,255,0.42)');
    halo.addColorStop(1, 'rgba(220,235,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(mx, my, 150, 0, window.TAU); ctx.fill();
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(-0.35);
    ctx.beginPath();
    ctx.arc(0, 0, 38, Math.PI * 0.25, Math.PI * 1.75, false);
    ctx.quadraticCurveTo(14, 0, Math.cos(Math.PI * 0.25) * 38, Math.sin(Math.PI * 0.25) * 38);
    ctx.closePath();
    ctx.fillStyle = sky.sun;
    ctx.fill();
    ctx.restore();
  } else {
    // Sun with soft glow
    const sx = W * 0.8 - panX * 0.08;
    const sy = H * 0.19;
    const halo = ctx.createRadialGradient(sx, sy, 18, sx, sy, 175);
    halo.addColorStop(0, 'rgba(255,244,185,0.55)');
    halo.addColorStop(1, 'rgba(255,230,140,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sx, sy, 175, 0, window.TAU); ctx.fill();
    AF.ellipse(ctx, sx, sy, 48, 48, sky.sun, 0);
  }

  // Animated drifting clouds
  const cloudCol = sky.isNight ? 'rgba(65,80,112,0.38)' : 'rgba(255,252,248,0.82)';
  for (let i = 0; i < 6; i++) {
    const speed = 10 + (i % 3) * 6;
    const cw = 90 + AF.hash(i + 20) * 90;
    const cx = ((AF.hash(i * 11) * (W + 300) + t * speed - panX * 0.14) % (W + 340)) - 170;
    const cy = H * (0.12 + AF.hash(i * 5) * 0.24);
    AF.ellipse(ctx, cx, cy, cw * 0.55, 22, cloudCol, 0);
    AF.ellipse(ctx, cx - cw * 0.26, cy + 7, cw * 0.36, 16, cloudCol, 0);
    AF.ellipse(ctx, cx + cw * 0.28, cy + 6, cw * 0.38, 17, cloudCol, 0);
  }

  // Flying birds (day/morning/evening)
  if (!sky.isNight) {
    ctx.strokeStyle = 'rgba(30,34,50,0.65)';
    ctx.lineWidth = 2.2;
    for (let b = 0; b < 4; b++) {
      const bx = ((b * 280 + t * 44) % (W + 220)) - 110;
      const by = H * 0.22 + Math.sin(t * 2 + b * 2) * 14 + b * 16;
      const flap = Math.sin(t * 8 + b * 1.9) * 6;
      AF.line(ctx, [[bx - 10, by - flap], [bx, by], [bx + 10, by - flap]], 'rgba(30,34,50,0.65)', 2.2);
    }
  }
};

// Returns ground Y coordinate for characters so feet always sit accurately on floor/road
AF.getGroundY = (bg, H) => {
  switch (bg) {
    case 'classroom':
    case 'living_room':
    case 'bedroom':
    case 'kitchen':
    case 'office':
    case 'horror_house_int':
    case 'bus_interior':
    case 'train_interior':
    case 'hospital':
    case 'corridor_night':
    case 'tailor_shop':
      return H * 0.80;
    case 'school_road':
    case 'school_gate':
    case 'village_road':
    case 'city_street':
    case 'rainy_street':
    case 'park':
    case 'riverside':
    case 'village_pond':
    case 'horror_house_ext':
    case 'forest_night':
    default:
      return H * 0.82;
  }
};

AF.drawBackground = (ctx, bg, W, H, t, opts = {}) => {
  const { timeOfDay = 'day', style = 'CARTOON_2D', panX = 0, labelText = '' } = opts;
  const sky = AF.getSkyColors(timeOfDay, style);
  const gY = AF.getGroundY(bg, H);
  const ink = window.INK;

  switch (bg) {
    case 'train_station': {
      AF.drawSky(ctx, W, H, sky, t, panX);
      // Station canopy roof & pillars
      AF.box(ctx, -100, H * 0.14, W + 200, 26, 4, '#24303e', 3, ink);
      AF.poly(ctx, [[-100, H * 0.14], [W + 100, H * 0.14], [W + 60, H * 0.06], [-60, H * 0.06]], '#1a232f', 2, ink);
      [0.14, 0.50, 0.86].forEach(px => {
        const x = W * px - panX * 0.45;
        AF.box(ctx, x - 9, H * 0.16, 18, gY - H * 0.16 - 30, 2, '#334155', 2.4, ink);
      });
      // Hanging warm sodium station lamps with volumetric glow cone
      [0.28, 0.72].forEach(lx => {
        const x = W * lx - panX * 0.45;
        const flick = sky.isNight ? (0.85 + Math.sin(t * 13 + lx * 5) * 0.12) : 0.4;
        AF.poly(ctx, [[x - 18, H * 0.22], [x + 18, H * 0.22], [x + 145, gY + 10], [x - 145, gY + 10]], `rgba(255,214,120,${0.18 * flick})`, 0);
        AF.line(ctx, [[x, H * 0.16], [x, H * 0.22]], '#0f172a', 3);
        AF.box(ctx, x - 18, H * 0.21, 36, 10, 4, '#fef08a', 2, ink);
      });
      // Station name board + hanging clock
      AF.box(ctx, W * 0.36 - panX * 0.42, H * 0.28, 220, 44, 6, '#e2b84b', 3, ink);
      ctx.fillStyle = '#14171f'; ctx.font = `700 22px ${window.FONT_BN}`; ctx.textAlign = 'center';
      ctx.fillText(labelText || 'রেলস্টেশন', W * 0.36 + 110 - panX * 0.42, H * 0.28 + 30);
      AF.drawProp(ctx, 'clock', W * 0.76 - panX * 0.42, H * 0.30, 0.85, t);
      // Platform edge + railway tracks below
      AF.box(ctx, -100, gY - 26, W + 200, 44, 0, sky.isNight ? '#353945' : '#828894', 2, ink);
      AF.box(ctx, -100, gY + 14, W + 200, 8, 0, '#eab308', 0);
      AF.box(ctx, -100, gY + 22, W + 200, H - gY + 120, 0, '#1e2028', 0);
      AF.line(ctx, [[-100, gY + 52], [W + 100, gY + 52]], '#64748b', 5);
      AF.line(ctx, [[-100, gY + 74], [W + 100, gY + 74]], '#64748b', 5);
      AF.drawProp(ctx, 'bench', W * 0.22 - panX * 0.5, gY - 18, 1.0, t);
      break;
    }

    case 'tea_stall': {
      AF.drawSky(ctx, W, H, sky, t, panX);
      AF.drawProp(ctx, 'tree', W * 0.12 - panX * 0.45, gY - 34, 1.15, t);
      AF.drawProp(ctx, 'tree', W * 0.88 - panX * 0.45, gY - 30, 1.02, t);
      // Cozy Bengali tin-roof tea stall ("চায়ের দোকান")
      const sx = W * 0.48 - panX * 0.42;
      AF.box(ctx, sx - 170, gY - 195, 340, 165, 4, sky.isNight ? '#3d2c22' : '#9c6e4b', 3, ink);
      AF.poly(ctx, [[sx - 205, gY - 190], [sx, gY - 240], [sx + 205, gY - 190]], '#5c3c2e', 3, ink);
      // Warm glowing tungsten bulb inside stall
      const bg = ctx.createRadialGradient(sx, gY - 155, 8, sx, gY - 155, 220);
      bg.addColorStop(0, 'rgba(255,212,110,0.52)');
      bg.addColorStop(1, 'rgba(255,155,55,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(sx, gY - 155, 220, 0, window.TAU); ctx.fill();
      AF.ellipse(ctx, sx, gY - 165, 10, 12, '#fff7c2', 2, ink);
      // Wooden counter + steaming kettle & cups
      AF.box(ctx, sx - 165, gY - 92, 330, 62, 4, '#6b452c', 3, ink);
      AF.drawProp(ctx, 'cup', sx - 55, gY - 92, 0.95, t);
      AF.drawProp(ctx, 'cup', sx + 45, gY - 92, 0.95, t);
      // Signboard
      AF.box(ctx, sx - 90, gY - 222, 180, 32, 5, '#1e3a5f', 2.4, ink);
      ctx.fillStyle = '#fde68a'; ctx.font = `700 18px ${window.FONT_BN}`; ctx.textAlign = 'center';
      ctx.fillText(labelText || 'চায়ের দোকান', sx, gY - 200);
      // Wooden tea bench + ground
      AF.box(ctx, -100, gY - 32, W + 200, H - gY + 140, 0, sky.isNight ? '#241e1c' : '#8a6d4e', 0);
      AF.drawProp(ctx, 'bench', W * 0.50 - panX * 0.5, gY - 6, 1.25, t);
      break;
    }

    case 'hospital': {
      const lightsOut = Boolean(opts.lightsOut);
      const wg = ctx.createLinearGradient(0, 0, 0, gY);
      wg.addColorStop(0, lightsOut ? '#0d131a' : '#d8e6ea');
      wg.addColorStop(1, lightsOut ? '#141d26' : '#bcd2d8');
      ctx.fillStyle = wg; ctx.fillRect(-100, -100, W + 200, gY + 120);
      AF.box(ctx, -100, gY - H * 0.22, W + 200, H * 0.22, 0, lightsOut ? '#0f1c20' : '#6ca39e', 0);
      AF.box(ctx, -100, gY - 24, W + 200, H - gY + 140, 0, lightsOut ? '#10151c' : '#aebdc4', 0);
      // Tube light ceiling glow (flickers eerie green-white in horror!)
      const lf = lightsOut ? 0.15 : (opts.style === 'DARK_HORROR' ? (0.65 + Math.sin(t * 21) * 0.22) : 0.95);
      AF.box(ctx, W * 0.34, H * 0.08, W * 0.32, 10, 4, `rgba(218,248,255,${lf})`, 2, ink);
      // Red cross sign & door
      AF.box(ctx, W * 0.14 - panX * 0.35, H * 0.22, 68, 68, 8, '#f8fafc', 3, ink);
      AF.box(ctx, W * 0.14 + 24 - panX * 0.35, H * 0.22 + 12, 20, 44, 2, '#dc2626', 0);
      AF.box(ctx, W * 0.14 + 12 - panX * 0.35, H * 0.22 + 24, 44, 20, 2, '#dc2626', 0);
      AF.drawProp(ctx, 'bed', W * 0.72 - panX * 0.45, gY - 10, 1.05, t);
      AF.drawProp(ctx, 'clock', W * 0.50 - panX * 0.35, H * 0.22, 0.9, t);
      break;
    }

    case 'corridor_night': {
      // One-point perspective moody horror corridor with doors & moonlight window at far end
      const wg = ctx.createLinearGradient(0, 0, 0, H);
      wg.addColorStop(0, '#0d101b'); wg.addColorStop(0.55, '#1d2233'); wg.addColorStop(1, '#12131d');
      ctx.fillStyle = wg; ctx.fillRect(-100, -100, W + 200, H + 200);
      // Side perspective walls
      AF.poly(ctx, [[0, 0], [W * 0.26, H * 0.18], [W * 0.26, H * 0.72], [0, H]], '#181c2b', 3, ink);
      AF.poly(ctx, [[W, 0], [W * 0.74, H * 0.18], [W * 0.74, H * 0.72], [W, H]], '#161a28', 3, ink);
      // Far arched doorway / glowing blue window
      AF.box(ctx, W * 0.42, H * 0.24, W * 0.16, H * 0.44, 8, '#2b3f5e', 4, '#0c0e17');
      AF.poly(ctx, [[W * 0.42, H * 0.24], [W * 0.58, H * 0.24], [W * 0.74, H], [W * 0.26, H]], 'rgba(155,195,255,0.10)', 0);
      // Side flickering wall bulb
      const f = 0.75 + Math.sin(t * 15) * 0.18;
      const g = ctx.createRadialGradient(W * 0.5, H * 0.16, 4, W * 0.5, H * 0.16, 210 * f);
      g.addColorStop(0, `rgba(255,215,120,${0.4 * f})`); g.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.16, 210 * f, 0, window.TAU); ctx.fill();
      AF.ellipse(ctx, W * 0.5, H * 0.16, 11, 8, '#fff2b0', 2, ink);
      // Floor
      AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, '#18141c', 0);
      break;
    }

    case 'mosque_night': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      const mx = W * 0.5 - panX * 0.35;
      // Stylized dome + minarets silhouette with soft red/amber arch glow
      AF.box(ctx, mx - 240, gY - 210, 480, 195, 4, '#1b1d2e', 3, '#0a0b14');
      ctx.beginPath(); ctx.arc(mx, gY - 210, 92, Math.PI, window.TAU); ctx.fillStyle = '#23263b'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#0a0b14'; ctx.stroke();
      // Minarets
      [-235, 200].forEach(ox => {
        AF.box(ctx, mx + ox, gY - 310, 35, 295, 3, '#1e2033', 3, '#0a0b14');
        AF.poly(ctx, [[mx + ox - 5, gY - 310], [mx + ox + 17.5, gY - 350], [mx + ox + 40, gY - 310]], '#282b42', 2.5, '#0a0b14');
      });
      // Center warm glowing arch entrance
      const ag = ctx.createRadialGradient(mx, gY - 70, 12, mx, gY - 70, 150);
      ag.addColorStop(0, 'rgba(255,140,95,0.42)'); ag.addColorStop(1, 'rgba(255,100,70,0)');
      ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(mx, gY - 70, 150, 0, window.TAU); ctx.fill();
      ctx.fillStyle = '#3a1f28';
      ctx.beginPath(); ctx.arc(mx, gY - 82, 46, Math.PI, window.TAU); ctx.lineTo(mx + 46, gY - 14); ctx.lineTo(mx - 46, gY - 14); ctx.closePath(); ctx.fill();
      AF.box(ctx, -100, gY - 16, W + 200, H - gY + 130, 0, '#141721', 0);
      break;
    }

    case 'tailor_shop': {
      const wg = ctx.createLinearGradient(0, 0, 0, gY);
      wg.addColorStop(0, '#3e332c'); wg.addColorStop(1, '#2d2520');
      ctx.fillStyle = wg; ctx.fillRect(-100, -100, W + 200, gY + 120);
      // Fabric shelves with colorful bolts
      const cols = ['#8c3b3b', '#3b6e8c', '#4b7a52', '#a8843b', '#6d4c7a'];
      for (let s = 0; s < 2; s++) {
        AF.box(ctx, W * (0.08 + s * 0.62), H * 0.20, 220, 210, 4, '#241b16', 3, ink);
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            AF.box(ctx, W * (0.08 + s * 0.62) + 16 + c * 48, H * 0.20 + 18 + r * 62, 38, 44, 3, cols[(r + c + s) % cols.length], 2, ink);
          }
        }
      }
      AF.box(ctx, -100, gY - 24, W + 200, H - gY + 140, 0, '#4a382c', 0);
      AF.drawProp(ctx, 'table', W * 0.50, gY - 10, 1.25, t);
      // Overhead hanging lamp cone
      const lg = ctx.createRadialGradient(W * 0.5, H * 0.14, 6, W * 0.5, H * 0.14, 260);
      lg.addColorStop(0, 'rgba(255,220,130,0.45)'); lg.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.14, 260, 0, window.TAU); ctx.fill();
      break;
    }

    case 'bridge_night': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      // Distant dark river reflection
      AF.box(ctx, -100, gY - 60, W + 200, H - gY + 180, 0, '#102136', 0);
      // Bridge arch deck + iron railings
      AF.box(ctx, -100, gY - 28, W + 200, 32, 0, '#2c303d', 3, ink);
      for (let i = -2; i < 16; i++) {
        AF.box(ctx, i * 95 - panX * 0.6, gY - 104, 10, 78, 2, '#1d222e', 2, ink);
      }
      AF.line(ctx, [[-100, gY - 98], [W + 100, gY - 98]], '#334155', 7);
      AF.drawProp(ctx, 'streetlamp', W * 0.22 - panX * 0.55, gY - 24, 1.0, t, { flicker: true });
      AF.drawProp(ctx, 'streetlamp', W * 0.78 - panX * 0.55, gY - 24, 1.0, t);
      break;
    }

    case 'bus_stop_night': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      // Distant tree silhouettes & lonely village edge
      ctx.fillStyle = '#0e1522';
      ctx.beginPath(); ctx.moveTo(-100, gY - 30);
      for (let x = -100; x <= W + 160; x += 80) {
        ctx.arc(x, gY - 40 - AF.hash(x * 0.7) * 35, 54, Math.PI, window.TAU);
      }
      ctx.lineTo(W + 160, gY + 20); ctx.lineTo(-100, gY + 20); ctx.closePath(); ctx.fill();
      // Bus shelter shed
      const sx = W * 0.22 - panX * 0.45;
      AF.box(ctx, sx - 110, gY - 195, 220, 16, 4, '#293548', 3, ink);
      AF.box(ctx, sx - 96, gY - 180, 12, 162, 2, '#1e293b', 2, ink);
      AF.box(ctx, sx + 84, gY - 180, 12, 162, 2, '#1e293b', 2, ink);
      AF.box(ctx, sx - 86, gY - 148, 172, 118, 3, 'rgba(30,41,59,0.55)', 2, '#0f172a');
      // Bus stop signboard
      AF.box(ctx, sx - 58, gY - 222, 116, 26, 4, '#1e3a5f', 2, ink);
      ctx.fillStyle = '#fde68a'; ctx.font = `700 15px ${window.FONT_BN}`; ctx.textAlign = 'center';
      ctx.fillText('বাস স্টপ', sx, gY - 204);
      // Flickering streetlamp
      AF.drawProp(ctx, 'streetlamp', W * 0.78 - panX * 0.55, gY - 22, 1.05, t, { flicker: true });
      // Empty road
      AF.box(ctx, -100, gY - 20, W + 200, H - gY + 140, 0, '#1e222d', 0);
      for (let i = -1; i < 12; i++) {
        AF.box(ctx, i * 150 - panX * 0.9, gY + 34, 72, 8, 3, 'rgba(226,232,240,0.45)', 0);
      }
      break;
    }

    case 'bus_exterior': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      ctx.fillStyle = '#111623';
      ctx.beginPath(); ctx.moveTo(-100, gY - 30);
      for (let x = -100; x <= W + 160; x += 90) {
        ctx.arc(x, gY - 42 - AF.hash(x * 0.5) * 40, 62, Math.PI, window.TAU);
      }
      ctx.lineTo(W + 160, gY + 20); ctx.lineTo(-100, gY + 20); ctx.closePath(); ctx.fill();
      AF.drawProp(ctx, 'dead_tree', W * 0.12 - panX * 0.4, gY - 22, 1.15, t);
      AF.drawProp(ctx, 'streetlamp', W * 0.85 - panX * 0.5, gY - 24, 1.0, t, { flicker: true });
      AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, '#1b1f29', 0);
      for (let i = -1; i < 12; i++) {
        const dx = ((i * 150 - (opts.busMoving ? t * 180 : 0)) % (W + 280) + (W + 280)) % (W + 280) - 100;
        AF.box(ctx, dx, gY + 38, 68, 8, 3, 'rgba(226,232,240,0.42)', 0);
      }
      break;
    }

    case 'bus_interior': {
      // Dark vintage Bangladeshi bus cabin with streaking night windows!
      const lightsOut = Boolean(opts.lightsOut);
      const cabinTop = lightsOut ? '#07080d' : '#1b2421';
      const cabinBot = lightsOut ? '#0c0d14' : '#2d3b34';
      const cg = ctx.createLinearGradient(0, 0, 0, gY);
      cg.addColorStop(0, cabinTop); cg.addColorStop(1, cabinBot);
      ctx.fillStyle = cg; ctx.fillRect(-100, -100, W + 200, H + 200);

      // Overhead steel handrail & dim flickering ceiling bulbs
      AF.line(ctx, [[-80, H * 0.12], [W + 80, H * 0.12]], lightsOut ? '#141720' : '#64748b', 6);
      if (!lightsOut) {
        const flick = 0.8 + Math.sin(t * 14) * 0.12;
        [0.24, 0.50, 0.76].forEach(fx => {
          const lx = W * fx;
          const g = ctx.createRadialGradient(lx, H * 0.08, 4, lx, H * 0.08, 175 * flick);
          g.addColorStop(0, `rgba(255,220,130,${0.42 * flick})`);
          g.addColorStop(1, 'rgba(255,190,90,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(lx, H * 0.08, 175 * flick, 0, window.TAU); ctx.fill();
          AF.ellipse(ctx, lx, H * 0.08, 18, 7, '#fff3b0', 1.8, ink);
        });
      }

      // Row of bus side windows looking out into moving dark night!
      const scroll = opts.busMoving === false ? 0 : t * 240;
      for (let i = 0; i < 4; i++) {
        const wx = W * 0.06 + i * W * 0.23;
        const wy = H * 0.20;
        const ww = W * 0.19;
        const wh = H * 0.30;
        AF.box(ctx, wx, wy, ww, wh, 10, '#0a1020', 5, '#13171d');
        ctx.save();
        AF.roundRectPath(ctx, wx + 3, wy + 3, ww - 6, wh - 6, 8);
        ctx.clip();
        // Stars & streaking night trees/streetlamps outside window
        for (let tr = 0; tr < 3; tr++) {
          const tx = wx + ww - ((scroll + tr * 130 + i * 70) % (ww + 180));
          AF.box(ctx, tx, wy + wh * 0.35, 16, wh * 0.7, 0, '#05070e', 0);
          if ((tr + i) % 2 === 0) {
            const lg = ctx.createRadialGradient(tx, wy + wh * 0.32, 2, tx, wy + wh * 0.32, 34);
            lg.addColorStop(0, 'rgba(255,215,120,0.45)');
            lg.addColorStop(1, 'rgba(255,215,120,0)');
            ctx.fillStyle = lg;
            ctx.beginPath(); ctx.arc(tx, wy + wh * 0.32, 34, 0, window.TAU); ctx.fill();
          }
        }
        ctx.restore();
        // Window frame bar
        AF.line(ctx, [[wx + ww * 0.5, wy], [wx + ww * 0.5, wy + wh]], '#1e242c', 3);
      }

      // Lower steel panel & aisle floor
      AF.box(ctx, -100, H * 0.52, W + 200, H * 0.28, 0, lightsOut ? '#0d0f14' : '#3d2424', 0);
      AF.box(ctx, -100, gY - 24, W + 200, H - gY + 140, 0, lightsOut ? '#090a0e' : '#262326', 0);

      // Background row of green-brown worn vinyl bus seats (seats align with sitting characters!)
      [0.34, 0.54, 0.74].forEach(sx => {
        const px = W * sx;
        AF.box(ctx, px - 58, gY - 122, 116, 86, 12, lightsOut ? '#141918' : '#2d4d3e', 3, ink);
        AF.box(ctx, px - 60, gY - 46, 120, 22, 8, lightsOut ? '#101413' : '#233d31', 2.6, ink);
        AF.box(ctx, px - 48, gY - 24, 10, 26, 2, '#18181f', 0);
        AF.box(ctx, px + 38, gY - 24, 10, 26, 2, '#18181f', 0);
      });
      break;
    }

    case 'graveyard_night': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      AF.drawProp(ctx, 'dead_tree', W * 0.14 - panX * 0.4, gY - 18, 1.32, t);
      AF.drawProp(ctx, 'dead_tree', W * 0.88 - panX * 0.4, gY - 16, 1.24, t);
      // Old broken iron fence & weathered headstones
      for (let i = -9; i <= 9; i++) {
        AF.box(ctx, W * 0.5 + i * 52 - panX * 0.5, gY - 96, 6, 82, 1, '#100c18', 0);
      }
      AF.drawProp(ctx, 'headstone', W * 0.22 - panX * 0.55, gY - 12, 1.05, t);
      AF.drawProp(ctx, 'headstone', W * 0.36 - panX * 0.55, gY - 16, 0.92, t);
      AF.drawProp(ctx, 'headstone', W * 0.68 - panX * 0.55, gY - 14, 1.08, t);
      AF.drawProp(ctx, 'headstone', W * 0.80 - panX * 0.55, gY - 10, 0.95, t);
      AF.box(ctx, -100, gY - 18, W + 200, H - gY + 130, 0, '#14171d', 0);
      break;
    }

    case 'classroom': {
      // Interior wall
      const wg = ctx.createLinearGradient(0, 0, 0, gY);
      wg.addColorStop(0, '#e8e0cf');
      wg.addColorStop(1, '#d5c7ad');
      ctx.fillStyle = wg;
      ctx.fillRect(-100, -100, W + 200, gY + 110);
      // Lower wainscot dado
      AF.box(ctx, -100, gY - H * 0.24, W + 200, H * 0.25, 0, '#7c9a8b', 0);
      AF.box(ctx, -100, gY - H * 0.24, W + 200, 7, 0, '#5a7568', 0);
      // Tiled floor
      AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, '#c2b093', 0);
      ctx.strokeStyle = 'rgba(70,56,42,0.18)';
      ctx.lineWidth = 2;
      for (let i = -2; i < 16; i++) {
        const fx = i * (W / 10) - panX * 0.6;
        AF.line(ctx, [[fx, gY - 22], [fx - 120, H + 40]], ctx.strokeStyle, 2);
      }
      // Left tall classroom windows with sky + sunlight shafts
      const winX = W * 0.08 - panX * 0.35;
      AF.box(ctx, winX, H * 0.14, 150, H * 0.38, 6, sky.mid, 5, '#6e472b');
      AF.line(ctx, [[winX + 75, H * 0.14], [winX + 75, H * 0.52]], '#6e472b', 4);
      AF.line(ctx, [[winX, H * 0.33], [winX + 150, H * 0.33]], '#6e472b', 4);
      // Warm diagonal light shaft
      ctx.save();
      AF.poly(ctx, [[winX, H * 0.14], [winX + 150, H * 0.14], [winX + 360, gY + 40], [winX + 120, gY + 40]], 'rgba(255,244,195,0.16)', 0);
      ctx.restore();
      // Center Blackboard
      AF.drawProp(ctx, 'blackboard', W * 0.52 - panX * 0.45, H * 0.36, Math.min(W, H) / 680 * 1.15, t, { text: labelText || '' });
      // Wall Clock
      AF.drawProp(ctx, 'clock', W * 0.85 - panX * 0.4, H * 0.16, 0.95, t);
      // Spinning ceiling fan
      const fx = W * 0.5 - panX * 0.3;
      AF.line(ctx, [[fx, -10], [fx, 44]], '#3e4252', 6);
      const bladeW = 92 * Math.cos(t * 7.5);
      AF.box(ctx, fx - Math.abs(bladeW), 44, Math.abs(bladeW) * 2, 7, 3, '#64748b', 2, ink);
      AF.ellipse(ctx, fx, 48, 16, 9, '#475569', 2, ink);
      break;
    }

    case 'school_gate':
    case 'school_road': {
      AF.drawSky(ctx, W, H, sky, t, panX);
      // Distant hills
      ctx.fillStyle = sky.isNight ? '#1c2b36' : '#659e6d';
      ctx.beginPath();
      ctx.moveTo(-100, gY);
      for (let x = -100; x <= W + 180; x += 120) {
        ctx.quadraticCurveTo(x + 60, gY - 120 - AF.hash(x) * 60, x + 120, gY - 50);
      }
      ctx.lineTo(W + 180, gY + 60); ctx.lineTo(-100, gY + 60); ctx.closePath(); ctx.fill();

      // School building in middle ground (parallax 0.45) — offset aside when gate arch is center
      const bx = (bg === 'school_gate' ? W * 0.10 : W * 0.62) - panX * 0.42;
      const by = gY - 220;
      AF.box(ctx, bx, by, 340, 210, 6, '#e8dcc8', 3, ink);
      AF.poly(ctx, [[bx - 16, by], [bx + 356, by], [bx + 320, by - 46], [bx + 20, by - 46]], '#b5523b', 3, ink);
      // Windows
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          AF.box(ctx, bx + 28 + c * 76, by + 34 + r * 72, 46, 48, 4, sky.isNight ? '#f6d475' : '#8ac6e8', 2.4, ink);
        }
      }
      // School signboard
      AF.box(ctx, bx + 92, by - 32, 156, 30, 5, '#1e3a5f', 2.4, ink);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 18px ${window.FONT_BN}`;
      ctx.textAlign = 'center';
      ctx.fillText(labelText || 'SCHOOL', bx + 170, by - 11);

      // Gate arch if school_gate
      if (bg === 'school_gate') {
        const gx = W * 0.5 - panX * 0.55;
        AF.box(ctx, gx - 160, gY - 190, 28, 190, 3, '#a64d37', 3, ink);
        AF.box(ctx, gx + 132, gY - 190, 28, 190, 3, '#a64d37', 3, ink);
        ctx.beginPath();
        ctx.arc(gx, gY - 180, 146, Math.PI, window.TAU);
        ctx.lineWidth = 14; ctx.strokeStyle = '#1e293b'; ctx.stroke();
      }

      // Trees
      AF.drawProp(ctx, 'tree', W * 0.14 - panX * 0.5, gY - 38, 1.05, t);
      AF.drawProp(ctx, 'tree', W * 0.90 - panX * 0.5, gY - 40, 0.96, t);

      // Grass shoulder + paved road
      AF.box(ctx, -100, gY - 46, W + 200, 48, 0, sky.isNight ? '#1b3324' : '#5e9e4c', 0);
      AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, '#646770', 0);
      // Road dashed markings
      for (let i = -2; i < 14; i++) {
        const dx = ((i * 150 - panX * 1.0) % (W + 300) + (W + 300)) % (W + 300) - 100;
        AF.box(ctx, dx, gY + 26, 76, 10, 4, '#f1f5f9', 0);
      }
      break;
    }

    case 'village_road':
    case 'village_pond': {
      AF.drawSky(ctx, W, H, sky, t, panX);
      // Distant tree line
      ctx.fillStyle = sky.isNight ? '#122126' : '#3a6e43';
      ctx.beginPath(); ctx.moveTo(-100, gY - 50);
      for (let x = -100; x <= W + 160; x += 70) {
        ctx.arc(x, gY - 55 - AF.hash(x) * 28, 52, Math.PI, window.TAU);
      }
      ctx.lineTo(W + 160, gY + 20); ctx.lineTo(-100, gY + 20); ctx.closePath(); ctx.fill();

      // Traditional village huts (tin roof + mud/bamboo walls)
      const hutX = W * 0.24 - panX * 0.4;
      AF.box(ctx, hutX, gY - 155, 220, 118, 4, sky.isNight ? '#423833' : '#d2b48c', 2.8, ink);
      AF.poly(ctx, [[hutX - 24, gY - 150], [hutX + 110, gY - 216], [hutX + 244, gY - 150]], sky.isNight ? '#334155' : '#8c4b39', 3, ink);
      AF.box(ctx, hutX + 86, gY - 115, 48, 78, 3, '#4a3224', 2.4, ink);
      AF.box(ctx, hutX + 24, gY - 122, 38, 36, 3, sky.isNight ? '#f8d46d' : '#709cb8', 2.2, ink);

      // Palms / trees
      AF.drawProp(ctx, 'tree', W * 0.80 - panX * 0.5, gY - 40, 1.15, t);
      AF.drawProp(ctx, 'tree', W * 0.08 - panX * 0.5, gY - 40, 0.9, t);

      if (bg === 'village_pond') {
        AF.box(ctx, -100, gY - 38, W + 200, 38, 0, sky.isNight ? '#1b3828' : '#4f8f47', 0);
        AF.box(ctx, -100, gY - 4, W + 200, H - gY + 120, 0, sky.isNight ? '#17384d' : '#3a86b5', 0);
        // Animated water ripples
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2.4;
        for (let r = 0; r < 10; r++) {
          const rx = ((r * 165 + t * 24) % (W + 180)) - 90;
          const ry = gY + 18 + (r % 4) * 24;
          AF.line(ctx, [[rx, ry], [rx + 56, ry]], ctx.strokeStyle, 2.4);
        }
      } else {
        AF.box(ctx, -100, gY - 48, W + 200, 50, 0, sky.isNight ? '#1b3828' : '#5f9e4c', 0);
        AF.box(ctx, -100, gY - 16, W + 200, H - gY + 130, 0, '#9c7852', 0);
      }
      break;
    }

    case 'horror_house_ext': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      // Twisted dead trees framing sides
      AF.drawProp(ctx, 'dead_tree', W * 0.10 - panX * 0.45, gY - 16, 1.35, t);
      AF.drawProp(ctx, 'dead_tree', W * 0.92 - panX * 0.45, gY - 12, 1.25, t);
      // Old haunted mansion / zamindar bari
      const mx = W * 0.50 - panX * 0.35;
      const my = gY - 300;
      AF.box(ctx, mx - 190, my + 40, 380, 260, 4, '#241f31', 3.5, '#0b0811');
      AF.poly(ctx, [[mx - 220, my + 46], [mx, my - 46], [mx + 220, my + 46]], '#1a1524', 3.5, '#0b0811');
      // Broken tower spire
      AF.box(ctx, mx + 95, my - 70, 74, 120, 3, '#211c2c', 3, '#0b0811');
      AF.poly(ctx, [[mx + 82, my - 68], [mx + 132, my - 138], [mx + 184, my - 68]], '#16111f', 3, '#0b0811');
      // Flickering eerie upstairs window
      const wf = Math.sin(t * 11) > 0.35 ? 0.9 : 0.4;
      AF.box(ctx, mx - 130, my + 82, 54, 72, 4, `rgba(255,190,90,${0.65 * wf})`, 3, '#0b0811');
      AF.box(ctx, mx + 76, my + 82, 54, 72, 4, '#141220', 3, '#0b0811');
      AF.box(ctx, mx - 40, my + 165, 80, 134, 8, '#140f1c', 3.5, '#0b0811');
      // Broken fence silhouette
      for (let i = -8; i <= 8; i++) {
        const fx = mx + i * 44;
        AF.box(ctx, fx, gY - 82, 6, 72, 1, '#120d1a', 0);
      }
      AF.box(ctx, -100, gY - 18, W + 200, H - gY + 130, 0, '#191624', 0);
      break;
    }

    case 'horror_house_int': {
      // Dark cracked interior hall
      const hg = ctx.createLinearGradient(0, 0, 0, gY);
      hg.addColorStop(0, '#120f1c');
      hg.addColorStop(1, '#252035');
      ctx.fillStyle = hg;
      ctx.fillRect(-100, -100, W + 200, H + 200);
      // Tall arched moonlight window
      const wx = W * 0.5 - panX * 0.35;
      ctx.fillStyle = '#293856';
      ctx.beginPath(); ctx.arc(wx, H * 0.28, 72, Math.PI, window.TAU); ctx.lineTo(wx + 72, H * 0.62); ctx.lineTo(wx - 72, H * 0.62); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = '#110d17'; ctx.stroke();
      // Moonlight shaft onto wooden floorboards
      AF.poly(ctx, [[wx - 72, H * 0.28], [wx + 72, H * 0.28], [wx + 240, H], [wx - 220, H]], 'rgba(170,200,255,0.10)', 0);
      // Subtle creeping silhouette crossing far doorway
      const ghostX = wx + Math.sin(t * 0.7) * 55;
      ctx.fillStyle = 'rgba(5,3,10,0.42)';
      AF.ellipse(ctx, ghostX, H * 0.44, 18, 22, ctx.fillStyle, 0);
      AF.box(ctx, ghostX - 24, H * 0.47, 48, 92, 16, ctx.fillStyle, 0);
      // Peeling wooden floor
      AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, '#1d1620', 0);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < 6; i++) {
        AF.line(ctx, [[-100, gY + i * 28], [W + 100, gY + i * 28]], ctx.strokeStyle, 2);
      }
      // Swinging dusty chandelier
      const sw = Math.sin(t * 1.4) * 0.08;
      ctx.save(); ctx.translate(W * 0.5 - panX * 0.25, 0); ctx.rotate(sw);
      AF.line(ctx, [[0, 0], [0, 95]], '#0d0914', 4);
      AF.line(ctx, [[-55, 110], [55, 110]], '#2f2738', 5);
      AF.ellipse(ctx, -50, 98, 5, 8, 'rgba(255,190,90,0.65)', 0);
      AF.ellipse(ctx, 50, 98, 5, 8, 'rgba(255,190,90,0.65)', 0);
      ctx.restore();
      break;
    }

    case 'forest_night': {
      AF.drawSky(ctx, W, H, AF.getSkyColors('horror', 'DARK_HORROR'), t, panX);
      for (let i = 0; i < 9; i++) {
        const tx = ((i * 185 - panX * 0.35) % (W + 240)) - 60;
        const tw = 34 + (i % 3) * 18;
        AF.box(ctx, tx, 0, tw, gY + 10, 0, i % 2 === 0 ? '#111622' : '#182130', 0);
      }
      for (let i = 0; i < 5; i++) {
        const tx = ((i * 290 - panX * 0.65) % (W + 260)) - 80;
        AF.box(ctx, tx, -10, 48, gY + 25, 0, '#0a0d16', 0);
      }
      AF.box(ctx, -100, gY - 22, W + 200, H - gY + 140, 0, '#121a21', 0);
      break;
    }

    case 'city_street':
    case 'rainy_street': {
      const citySky = bg === 'rainy_street' ? AF.getSkyColors('storm') : sky;
      AF.drawSky(ctx, W, H, citySky, t, panX);
      // City skyline parallax 0.25
      for (let i = 0; i < 12; i++) {
        const bw = 75 + AF.hash(i + 5) * 65;
        const bh = 180 + AF.hash(i * 3) * 210;
        const bx = ((i * 125 - panX * 0.28) % (W + 220)) - 80;
        AF.box(ctx, bx, gY - 60 - bh, bw, bh + 60, 2, citySky.isNight ? '#1b2638' : '#73859c', 0);
        // Lit windows
        for (let wy = gY - 40 - bh + 20; wy < gY - 78; wy += 28) {
          for (let wx = bx + 12; wx < bx + bw - 18; wx += 22) {
            if (AF.hash(wx * 0.1 + wy) > 0.45) {
              AF.box(ctx, wx, wy, 10, 14, 1, citySky.isNight ? '#fde68a' : '#dbeafe', 0);
            }
          }
        }
      }
      // Sidewalk & asphalt road
      AF.box(ctx, -100, gY - 58, W + 200, 46, 0, '#94a3b8', 2, ink);
      AF.box(ctx, -100, gY - 16, W + 200, H - gY + 140, 0, bg === 'rainy_street' ? '#252b36' : '#3e4552', 0);
      AF.drawProp(ctx, 'streetlamp', W * 0.2 - panX * 0.65, gY - 22, 1.0, t, { flicker: bg === 'rainy_street' });
      AF.drawProp(ctx, 'streetlamp', W * 0.82 - panX * 0.65, gY - 22, 1.0, t);
      break;
    }

    case 'living_room':
    case 'bedroom':
    case 'kitchen':
    case 'office': {
      const palettes = {
        living_room: { wall1: '#f0e2cc', wall2: '#dec9aa', dado: '#b48a6b', floor: '#7d563c' },
        bedroom: { wall1: '#d9d5e8', wall2: '#c5bdd9', dado: '#8f84ab', floor: '#6d5344' },
        kitchen: { wall1: '#e6f0ed', wall2: '#cde0da', dado: '#789e92', floor: '#9c8b78' },
        office: { wall1: '#dce5f0', wall2: '#c2d0e0', dado: '#64748b', floor: '#475569' }
      }[bg];
      const wg = ctx.createLinearGradient(0, 0, 0, gY);
      wg.addColorStop(0, palettes.wall1); wg.addColorStop(1, palettes.wall2);
      ctx.fillStyle = wg; ctx.fillRect(-100, -100, W + 200, gY + 110);
      AF.box(ctx, -100, gY - H * 0.22, W + 200, H * 0.22, 0, palettes.dado, 0);
      AF.box(ctx, -100, gY - 24, W + 200, H - gY + 140, 0, palettes.floor, 0);
      // Window with sky view + curtains
      const wx = W * 0.5 - panX * 0.35;
      AF.box(ctx, wx - 105, H * 0.14, 210, H * 0.32, 6, sky.mid, 5, '#594234');
      AF.line(ctx, [[wx, H * 0.14], [wx, H * 0.46]], '#594234', 4);
      if (bg === 'living_room') {
        AF.drawProp(ctx, 'sofa', W * 0.5 - panX * 0.55, gY - 12, 1.05, t);
        AF.drawProp(ctx, 'lamp', W * 0.18 - panX * 0.5, gY - 18, 1.0, t);
        AF.drawProp(ctx, 'potted_plant', W * 0.84 - panX * 0.55, gY - 12, 1.1, t);
      } else if (bg === 'bedroom') {
        AF.drawProp(ctx, 'bed', W * 0.38 - panX * 0.55, gY - 10, 1.1, t);
        AF.drawProp(ctx, 'clock', W * 0.82 - panX * 0.4, H * 0.22, 0.9, t);
      } else if (bg === 'office') {
        AF.drawProp(ctx, 'table', W * 0.5 - panX * 0.5, gY - 10, 1.1, t);
        AF.drawProp(ctx, 'computer', W * 0.5 - panX * 0.5, gY - 72, 1.05, t);
      } else if (bg === 'kitchen') {
        AF.box(ctx, W * 0.12 - panX * 0.45, gY - 130, 320, 110, 4, '#5e7e74', 2.6, ink);
        AF.drawProp(ctx, 'cup', W * 0.26 - panX * 0.45, gY - 130, 1.05, t);
      }
      break;
    }

    case 'park':
    case 'riverside':
    default: {
      AF.drawSky(ctx, W, H, sky, t, panX);
      ctx.fillStyle = sky.isNight ? '#1a362a' : '#579c59';
      ctx.beginPath(); ctx.moveTo(-100, gY);
      ctx.quadraticCurveTo(W * 0.28, gY - 110, W * 0.62, gY - 30);
      ctx.quadraticCurveTo(W * 0.86, gY - 105, W + 120, gY - 15);
      ctx.lineTo(W + 120, gY + 60); ctx.lineTo(-100, gY + 60); ctx.closePath(); ctx.fill();
      AF.drawProp(ctx, 'tree', W * 0.16 - panX * 0.45, gY - 26, 1.08, t);
      AF.drawProp(ctx, 'tree', W * 0.84 - panX * 0.45, gY - 30, 0.96, t);
      if (bg === 'riverside') {
        AF.box(ctx, -100, gY - 26, W + 200, H - gY + 140, 0, sky.isNight ? '#193b54' : '#3a88bd', 0);
        // Gentle boat silhouette
        const bob = Math.sin(t * 2.0) * 4;
        const bx = W * 0.64 + Math.sin(t * 0.4) * 28;
        AF.poly(ctx, [[bx - 56, gY + 8 + bob], [bx + 56, gY + 8 + bob], [bx + 38, gY + 26 + bob], [bx - 38, gY + 26 + bob]], '#5c3b28', 2.4, ink);
      } else {
        AF.box(ctx, -100, gY - 34, W + 200, H - gY + 150, 0, sky.isNight ? '#183324' : '#6cb056', 0);
        AF.box(ctx, -100, gY - 6, W + 200, 64, 0, '#d9c6a3', 0);
        AF.drawProp(ctx, 'bench', W * 0.5 - panX * 0.5, gY - 10, 1.15, t);
      }
      break;
    }
  }
};
