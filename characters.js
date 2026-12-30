// characters.js — AniForge Articulated 2D Cartoon Skeletal Character Engine
// Supports unique consistent character identities, 2-segment arms/legs,
// natural walk/run/sit/talk/gesture/reaction poses, eye blink, gaze,
// 6-shape viseme lip sync, and story-specific props & accessories.

AF.getBodyMetrics = bodyType => {
  switch (bodyType) {
    case 'child':
      return { scale: 0.72, headRx: 34, headRy: 36, neckH: 8, torsoH: 64, shoulderW: 48, hipW: 40, armLen1: 30, armLen2: 28, legLen1: 36, legLen2: 34 };
    case 'teen':
      return { scale: 0.88, headRx: 31, headRy: 35, neckH: 11, torsoH: 78, shoulderW: 54, hipW: 42, armLen1: 37, armLen2: 35, legLen1: 48, legLen2: 46 };
    case 'adult_female':
      return { scale: 0.96, headRx: 29, headRy: 34, neckH: 13, torsoH: 80, shoulderW: 50, hipW: 50, armLen1: 38, armLen2: 35, legLen1: 50, legLen2: 48 };
    case 'elder':
      return { scale: 0.94, headRx: 31, headRy: 35, neckH: 10, torsoH: 76, shoulderW: 56, hipW: 48, armLen1: 38, armLen2: 35, legLen1: 45, legLen2: 44 };
    case 'stocky':
      return { scale: 1.03, headRx: 33, headRy: 35, neckH: 10, torsoH: 86, shoulderW: 68, hipW: 56, armLen1: 40, armLen2: 38, legLen1: 48, legLen2: 46 };
    case 'slim':
      return { scale: 1.0, headRx: 28, headRy: 34, neckH: 14, torsoH: 84, shoulderW: 48, hipW: 40, armLen1: 42, armLen2: 39, legLen1: 53, legLen2: 51 };
    case 'teacher':
    case 'adult_male':
    default:
      return { scale: 1.02, headRx: 30, headRy: 35, neckH: 12, torsoH: 84, shoulderW: 60, hipW: 46, armLen1: 41, armLen2: 38, legLen1: 50, legLen2: 49 };
  }
};

// Compute skeletal pose angles & offsets from action name + local time t
AF.computePose = (action, t, seed, isSpeaking, speakEnergy, facing = 1) => {
  const phase = t * 1.1 + seed * 0.13;
  const breath = Math.sin(phase * 1.9);
  const p = {
    bodyX: 0,
    bodyY: breath * 2.0,
    torsoTilt: breath * 0.015,
    headTilt: breath * 0.025,
    headX: 0,
    headY: 0,
    // Arm angles (radians relative to straight down = 0; positive = forward toward facing side)
    la1: -0.14, la2: 0.18,
    ra1: 0.14, ra2: 0.22,
    // Leg angles (relative to straight down = 0)
    ll1: -0.04, ll2: 0.02,
    rl1: 0.04, rl2: 0.02,
    hipDrop: 0,
    squashX: 1,
    squashY: 1,
    handPropSide: 'none',
    sitMode: false
  };

  switch (action) {
    case 'walk':
    case 'walk_slow': {
      const freq = action === 'walk_slow' ? 4.4 : 6.4;
      const w = t * freq + seed;
      const s = Math.sin(w);
      const c = Math.cos(w);
      p.bodyY = Math.abs(c) * -8.5 + 3.0;
      p.torsoTilt = 0.09 + c * 0.025;
      p.headTilt = -0.04 + Math.sin(w * 0.5) * 0.03;
      p.ll1 = s * 0.56;
      p.ll2 = Math.max(0, -c) * 0.55 + 0.05;
      p.rl1 = -s * 0.56;
      p.rl2 = Math.max(0, c) * 0.55 + 0.05;
      p.la1 = -s * 0.46;
      p.la2 = 0.35 + Math.max(0, -s) * 0.22;
      p.ra1 = s * 0.46;
      p.ra2 = 0.35 + Math.max(0, s) * 0.22;
      break;
    }
    case 'run': {
      const w = t * 11.2 + seed;
      const s = Math.sin(w);
      const c = Math.cos(w);
      p.bodyY = Math.abs(c) * -15 + 2;
      p.torsoTilt = 0.22 + c * 0.04;
      p.headTilt = -0.10;
      p.ll1 = s * 0.88;
      p.ll2 = Math.max(0, -c) * 0.95 + 0.2;
      p.rl1 = -s * 0.88;
      p.rl2 = Math.max(0, c) * 0.95 + 0.2;
      p.la1 = -s * 0.78;
      p.la2 = 1.05;
      p.ra1 = s * 0.78;
      p.ra2 = 1.05;
      break;
    }
    case 'sit':
    case 'sit_talk': {
      p.sitMode = true;
      p.hipDrop = 34;
      p.bodyY = breath * 1.4;
      p.torsoTilt = action === 'sit_talk' ? 0.04 + Math.sin(t * 2.2) * 0.03 : 0.02;
      p.ll1 = 1.45;
      p.ll2 = -1.42;
      p.rl1 = 1.38;
      p.rl2 = -1.36;
      p.la1 = 0.22;
      p.la2 = 0.68;
      p.ra1 = 0.26;
      p.ra2 = 0.74;
      if (action === 'sit_talk' && isSpeaking) {
        p.ra1 = 0.45 + Math.sin(t * 4.5 + seed) * 0.28;
        p.ra2 = 0.85 + Math.cos(t * 5.2) * 0.22;
      }
      break;
    }
    case 'wave': {
      p.bodyY = breath * 2.4;
      p.torsoTilt = -0.04 + Math.sin(t * 3.0) * 0.02;
      p.headTilt = 0.06 + Math.sin(t * 2.2) * 0.04;
      p.la1 = -0.18;
      p.la2 = 0.22;
      p.ra1 = 2.18 + Math.sin(t * 8.2) * 0.28;
      p.ra2 = 0.45 + Math.cos(t * 8.2) * 0.30;
      break;
    }
    case 'point':
    case 'teach': {
      p.torsoTilt = 0.06 + Math.sin(t * 2.4) * 0.02;
      p.headTilt = Math.sin(t * 1.8 + seed) * 0.04;
      p.ra1 = 1.32 + Math.sin(t * 2.8) * 0.14;
      p.ra2 = 0.18 + Math.cos(t * 3.0) * 0.08;
      p.la1 = 0.18 + Math.sin(t * 2.1) * 0.16;
      p.la2 = 0.65;
      p.handPropSide = action === 'teach' ? 'right' : 'none';
      break;
    }
    case 'write_board': {
      p.torsoTilt = 0.04;
      p.headTilt = -0.06;
      p.ra1 = 1.65 + Math.sin(t * 5.5) * 0.22;
      p.ra2 = 0.32 + Math.cos(t * 7.8) * 0.18;
      p.la1 = -0.12;
      p.la2 = 0.25;
      break;
    }
    case 'scared':
    case 'recoil': {
      const shiver = Math.sin(t * 28 + seed) * 2.0;
      p.bodyX = shiver;
      p.bodyY = -4 + Math.abs(Math.sin(t * 14)) * 2.2;
      p.torsoTilt = -0.16;
      p.headTilt = -0.08;
      p.la1 = 0.68 + Math.sin(t * 6) * 0.05;
      p.la2 = 1.38;
      p.ra1 = 0.78 + Math.cos(t * 7) * 0.05;
      p.ra2 = 1.42;
      p.ll1 = -0.18; p.ll2 = 0.18;
      p.rl1 = 0.12; p.rl2 = 0.12;
      break;
    }
    case 'surprise': {
      p.bodyY = -7 + Math.sin(t * 4) * 1.8;
      p.torsoTilt = -0.12;
      p.la1 = 1.15; p.la2 = 0.9;
      p.ra1 = 1.25; p.ra2 = 0.85;
      p.squashX = 0.96; p.squashY = 1.04;
      break;
    }
    case 'hold_lantern':
    case 'hold_object': {
      p.torsoTilt = 0.04;
      p.ra1 = 0.85 + Math.sin(t * 1.8) * 0.04;
      p.ra2 = 0.78 + Math.cos(t * 1.8) * 0.04;
      p.la1 = -0.14; p.la2 = 0.24;
      p.handPropSide = 'right';
      break;
    }
    case 'reach':
    case 'pickup': {
      const cyc = 0.5 + 0.5 * Math.sin(t * 2.4 + seed);
      p.torsoTilt = action === 'pickup' ? 0.35 * cyc : 0.16;
      p.hipDrop = action === 'pickup' ? 18 * cyc : 0;
      p.ra1 = 1.18 + cyc * 0.22;
      p.ra2 = 0.14;
      p.la1 = -0.18; p.la2 = 0.28;
      break;
    }
    case 'look_around': {
      const scan = Math.sin(t * 1.7 + seed);
      p.headTilt = scan * 0.14;
      p.torsoTilt = scan * 0.05;
      p.la1 = -0.12; p.la2 = 0.25;
      p.ra1 = 0.20 + Math.abs(scan) * 0.22; p.ra2 = 0.65;
      break;
    }
    case 'think': {
      p.headTilt = 0.11 + Math.sin(t * 1.4) * 0.03;
      p.torsoTilt = 0.02;
      p.ra1 = 0.42; p.ra2 = 1.85;
      p.la1 = 0.22; p.la2 = 0.72;
      break;
    }
    case 'nod': {
      p.headTilt = 0.16 * Math.sin(t * 5.6 + seed);
      p.la1 = -0.12; p.la2 = 0.24;
      p.ra1 = 0.16; p.ra2 = 0.28;
      break;
    }
    case 'talk':
    case 'gesture': {
      const g = Math.sin(t * 3.8 + seed);
      const g2 = Math.cos(t * 4.6 + seed * 0.7);
      p.torsoTilt = 0.03 + g * 0.03;
      p.headTilt = g2 * 0.06;
      p.la1 = -0.05 + g2 * 0.28;
      p.la2 = 0.58 + Math.abs(g) * 0.35;
      p.ra1 = 0.48 + g * 0.42;
      p.ra2 = 0.72 + Math.abs(g2) * 0.38;
      break;
    }
    case 'hug': {
      p.torsoTilt = 0.12;
      p.la1 = 0.85; p.la2 = 0.75;
      p.ra1 = 0.92; p.ra2 = 0.72;
      break;
    }
    case 'unconscious':
    case 'lying': {
      p.hipDrop = 82;
      p.torsoTilt = 1.48;
      p.headTilt = 0.25;
      p.la1 = 0.45; p.la2 = 0.15;
      p.ra1 = 0.65; p.ra2 = 0.12;
      p.ll1 = 1.45; p.ll2 = 0.08;
      p.rl1 = 1.52; p.rl2 = 0.05;
      break;
    }
    case 'phone_call':
    case 'hold_phone': {
      p.torsoTilt = 0.04;
      p.headTilt = -0.06;
      p.ra1 = 0.72 + Math.sin(t * 16) * 0.03; // subtle trembling hand
      p.ra2 = 1.68;
      p.la1 = -0.10; p.la2 = 0.26;
      p.handPropSide = 'right';
      break;
    }
    case 'hold_photo': {
      p.torsoTilt = 0.12;
      p.headTilt = 0.18;
      p.ra1 = 0.85; p.ra2 = 0.78;
      p.la1 = 0.72; p.la2 = 0.70;
      p.handPropSide = 'right';
      break;
    }
    case 'sad': {
      p.torsoTilt = 0.14;
      p.headTilt = 0.18;
      p.bodyY = 4 + breath * 1.2;
      p.la1 = -0.06; p.la2 = 0.14;
      p.ra1 = 0.06; p.ra2 = 0.16;
      break;
    }
    case 'idle':
    default: {
      // Gentle living micro-animation
      const sway = Math.sin(t * 1.25 + seed);
      p.torsoTilt = sway * 0.02;
      p.headTilt = Math.sin(t * 0.9 + seed * 2) * 0.04;
      p.la1 = -0.14 + sway * 0.04;
      p.ra1 = 0.14 - sway * 0.04;
      p.la2 = 0.20;
      p.ra2 = 0.24;
      break;
    }
  }

  // Subtle conversational boost + voice-energy head bob when actually speaking!
  if (isSpeaking) {
    const e = Math.min(1, speakEnergy * 1.55);
    p.headY -= e * 2.6;
    p.headTilt += Math.sin(t * 6.4 + seed) * 0.055 * e;
    p.bodyY -= e * 1.2;
    if (action === 'idle') {
      p.ra1 += 0.34 * e + Math.sin(t * 6.0 + seed) * 0.24 * e;
      p.ra2 += 0.58 * e;
      p.la1 += 0.14 * e;
      p.la2 += 0.30 * e;
    }
  }

  return p;
};

// Draw expressive eyebrows, blinking eyes, gaze, nose, and viseme-driven mouth
AF.drawFace = (ctx, m, char, opts) => {
  const { t, seed, expression = 'neutral', isSpeaking = false, speakEnergy = 0, viseme = 'rest', lookX = 0, lookY = 0, outlineCol = window.INK } = opts;
  const skin = char.skinColor || '#d7a47b';
  const skinShadow = AF.darken(skin, 0.16);
  const hairCol = char.hairColor || '#1c1824';
  const eyeY = -4;
  const eyeSep = m.headRx * 0.36;
  const lw = 2.4;

  // Periodic natural blink (every ~3.2 to 5.4s per character)
  const blinkCycle = 3.4 + (seed % 21) * 0.1;
  const blinkPhase = (t + (seed % 17) * 0.37) % blinkCycle;
  const isBlink = blinkPhase > blinkCycle - 0.14;

  // Cheek subtle warmth
  ctx.fillStyle = AF.rgba('#e56b6f', expression === 'happy' ? 0.26 : 0.14);
  AF.ellipse(ctx, -eyeSep - 3, 6, 6, 3.2, ctx.fillStyle, 0);
  AF.ellipse(ctx, eyeSep + 3, 6, 6, 3.2, ctx.fillStyle, 0);

  // Expressive cartoon sweat drop when scared / shocked / worried (signature horror storytelling cue!)
  if (expression === 'scared' || expression === 'worried') {
    const dropY = -14 + ((t * 14 + seed) % 10);
    ctx.save();
    ctx.translate(m.headRx - 6, dropY);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.quadraticCurveTo(6, 2, 0, 7);
    ctx.quadraticCurveTo(-6, 2, 0, -7);
    ctx.closePath();
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
    ctx.restore();
  }

  // Ears
  AF.ellipse(ctx, -m.headRx + 1, 2, 5.5, 8, skinShadow, lw * 0.85, outlineCol);

  // Nose (friendly cartoon wedge/curve)
  ctx.beginPath();
  ctx.moveTo(4, -2);
  ctx.quadraticCurveTo(9, 4, 3, 7);
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Eyes (two front-3/4 cartoon eyes)
  const eyePositions = [-eyeSep * 0.65, eyeSep * 0.95];
  const eyeW = expression === 'scared' || expression === 'surprised' ? 6.5 : 5.6;
  const eyeH = expression === 'scared' || expression === 'surprised' ? 8.2 : (expression === 'happy' ? 5.6 : 6.4);

  eyePositions.forEach((ex, idx) => {
    const scaleX = idx === 0 ? 0.92 : 1.0;
    if (isBlink) {
      AF.line(ctx, [[ex - 6 * scaleX, eyeY + 1], [ex, eyeY + 2.5], [ex + 6 * scaleX, eyeY + 1]], outlineCol, 2.5);
    } else if (expression === 'happy' && !isSpeaking && Math.sin(t * 2 + seed) > 0.3) {
      ctx.beginPath();
      ctx.arc(ex, eyeY + 2, 5.5 * scaleX, Math.PI * 1.1, Math.PI * 1.9);
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    } else {
      AF.ellipse(ctx, ex, eyeY, eyeW * scaleX, eyeH, '#fffdf9', 2.0, outlineCol);
      const px = ex + AF.clamp(lookX, -1, 1) * 2.2;
      const py = eyeY + AF.clamp(lookY, -1, 1) * 1.8;
      const pr = (expression === 'scared' || expression === 'surprised') ? 2.2 : 3.3;
      // Soft dark-brown iris + crisp black pupil + double specular catchlight (studio cartoon warmth!)
      AF.ellipse(ctx, px, py, pr * 1.15 * scaleX, pr * 1.2, '#3a2c2b', 0);
      AF.ellipse(ctx, px, py, pr * 0.72 * scaleX, pr * 0.78, '#120f18', 0);
      AF.ellipse(ctx, px + 1.2, py - 1.5, 1.25, 1.25, '#ffffff', 0);
      AF.ellipse(ctx, px - 1.1, py + 1.3, 0.65, 0.65, 'rgba(255,255,255,0.65)', 0);
      // Soft upper eyelid crease for expressive depth
      ctx.beginPath();
      ctx.arc(ex, eyeY - 0.5, eyeW * scaleX * 0.95, Math.PI * 1.18, Math.PI * 1.82);
      ctx.strokeStyle = AF.rgba('#14111d', 0.45);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  });

  // Expressive Eyebrows
  let bL = [[-eyeSep * 0.65 - 7, eyeY - 12], [-eyeSep * 0.65 + 6, eyeY - 11]];
  let bR = [[eyeSep * 0.95 - 6, eyeY - 11], [eyeSep * 0.95 + 7, eyeY - 12]];
  switch (expression) {
    case 'angry':
      bL = [[-eyeSep * 0.65 - 7, eyeY - 14], [-eyeSep * 0.65 + 6, eyeY - 8]];
      bR = [[eyeSep * 0.95 - 6, eyeY - 8], [eyeSep * 0.95 + 7, eyeY - 14]];
      break;
    case 'sad':
    case 'worried':
      bL = [[-eyeSep * 0.65 - 7, eyeY - 9], [-eyeSep * 0.65 + 6, eyeY - 14]];
      bR = [[eyeSep * 0.95 - 6, eyeY - 14], [eyeSep * 0.95 + 7, eyeY - 9]];
      break;
    case 'scared':
    case 'surprised':
      bL = [[-eyeSep * 0.65 - 7, eyeY - 16], [-eyeSep * 0.65 + 6, eyeY - 18]];
      bR = [[eyeSep * 0.95 - 6, eyeY - 18], [eyeSep * 0.95 + 7, eyeY - 16]];
      break;
    case 'curious':
    case 'thoughtful':
      bL = [[-eyeSep * 0.65 - 7, eyeY - 11], [-eyeSep * 0.65 + 6, eyeY - 11]];
      bR = [[eyeSep * 0.95 - 6, eyeY - 15], [eyeSep * 0.95 + 7, eyeY - 13]];
      break;
    case 'happy':
      bL = [[-eyeSep * 0.65 - 7, eyeY - 13], [-eyeSep * 0.65 + 6, eyeY - 15]];
      bR = [[eyeSep * 0.95 - 6, eyeY - 15], [eyeSep * 0.95 + 7, eyeY - 13]];
      break;
  }
  AF.line(ctx, bL, hairCol, 3.1);
  AF.line(ctx, bR, hairCol, 3.1);

  // Glasses accessory
  if (char.accessories && char.accessories.includes('glasses')) {
    ctx.strokeStyle = char.accentColor || '#2e2b38';
    ctx.lineWidth = 2.2;
    AF.ellipse(ctx, eyePositions[0], eyeY, 9.2, 8.2, null, 2.2, '#22212b');
    AF.ellipse(ctx, eyePositions[1], eyeY, 9.8, 8.2, null, 2.2, '#22212b');
    AF.line(ctx, [[eyePositions[0] + 9, eyeY], [eyePositions[1] - 9, eyeY]], '#22212b', 2.0);
    AF.line(ctx, [[eyePositions[0] - 9, eyeY - 1], [-m.headRx + 2, eyeY - 2]], '#22212b', 1.8);
  }

  // Facial hair for elders / adult males if specified
  if (char.accessories && char.accessories.includes('mustache')) {
    AF.poly(ctx, [[-4, 13], [4, 11], [12, 13], [14, 16], [4, 15], [-6, 16]], hairCol, 1.0, outlineCol);
  }
  if (char.accessories && char.accessories.includes('beard')) {
    ctx.beginPath();
    ctx.moveTo(-m.headRx * 0.55, 14);
    ctx.quadraticCurveTo(2, 39, m.headRx * 0.68, 12);
    ctx.lineTo(m.headRx * 0.45, 22);
    ctx.quadraticCurveTo(2, 30, -m.headRx * 0.35, 22);
    ctx.closePath();
    ctx.fillStyle = hairCol;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
  }

  // Mouth (Viseme lip-flap synced ONLY when isSpeaking!)
  const mx = 3;
  const my = 18;
  let activeViseme = 'rest';
  if (isSpeaking && speakEnergy > 0.08) {
    if (viseme && viseme !== 'rest') activeViseme = viseme;
    else if (speakEnergy > 0.62) activeViseme = 'open_lg';
    else if (speakEnergy > 0.38) activeViseme = 'open_md';
    else if (speakEnergy > 0.2) activeViseme = 'wide';
    else activeViseme = 'open_sm';
  }

  if (activeViseme !== 'rest') {
    const dims = {
      open_sm: { rx: 6.5, ry: 3.4 },
      open_md: { rx: 8.5, ry: 6.2 },
      open_lg: { rx: 9.5, ry: 9.2 },
      wide: { rx: 11.2, ry: 4.4 },
      round: { rx: 5.5, ry: 7.4 }
    }[activeViseme] || { rx: 7.5, ry: 5.2 };
    AF.ellipse(ctx, mx, my, dims.rx, dims.ry, '#4a1822', 2.0, outlineCol);
    // Tongue + subtle teeth
    if (dims.ry > 4.2) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(mx, my, dims.rx - 1, dims.ry - 1, 0, 0, window.TAU);
      ctx.clip();
      AF.box(ctx, mx - dims.rx, my - dims.ry, dims.rx * 2, dims.ry * 0.55, 0, '#fff9f2', 0);
      AF.ellipse(ctx, mx, my + dims.ry * 0.75, dims.rx * 0.72, dims.ry * 0.55, '#d95367', 0);
      ctx.restore();
    }
  } else {
    // Emotional resting mouth
    ctx.beginPath();
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    if (expression === 'happy') {
      ctx.moveTo(mx - 9, my - 2);
      ctx.quadraticCurveTo(mx, my + 7, mx + 9, my - 2);
      ctx.stroke();
    } else if (expression === 'sad' || expression === 'worried') {
      ctx.moveTo(mx - 8, my + 3);
      ctx.quadraticCurveTo(mx, my - 4, mx + 8, my + 3);
      ctx.stroke();
    } else if (expression === 'scared' || expression === 'surprised') {
      AF.ellipse(ctx, mx, my + 1, 6.2, 7.6, '#431621', 2.1, outlineCol);
    } else if (expression === 'angry') {
      ctx.moveTo(mx - 8, my + 2);
      ctx.quadraticCurveTo(mx, my - 2, mx + 8, my + 2);
      ctx.stroke();
    } else {
      ctx.moveTo(mx - 7, my);
      ctx.quadraticCurveTo(mx + 1, my + 2.5, mx + 8, my - 1);
      ctx.stroke();
    }
  }
};

// Draw hairstyle back layer & front layer for distinct character silhouettes
AF.drawHairBack = (ctx, m, char, t, seed, outlineCol = window.INK) => {
  const hair = char.hairColor || '#1e1929';
  const style = char.hairStyle || 'short_part';
  const sway = Math.sin(t * 2.2 + seed) * 3.0;
  const rx = m.headRx;
  const ry = m.headRy;

  if (style === 'hijab') {
    ctx.beginPath();
    ctx.moveTo(-rx - 9, -ry * 0.1);
    ctx.quadraticCurveTo(-rx - 14, ry * 1.15, -rx * 0.5, ry * 1.38);
    ctx.lineTo(rx * 0.65, ry * 1.32);
    ctx.quadraticCurveTo(rx + 6, ry * 0.2, rx * 0.4, -ry - 10);
    ctx.quadraticCurveTo(-rx - 10, -ry - 8, -rx - 9, -ry * 0.1);
    ctx.closePath();
    ctx.fillStyle = char.accentColor || '#6d4c91';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
    return;
  }

  if (style === 'long_wavy') {
    ctx.beginPath();
    ctx.moveTo(-rx - 4, -ry * 0.4);
    ctx.quadraticCurveTo(-rx - 12 + sway * 0.6, ry * 0.85, -rx - 8 + sway, ry * 1.85);
    ctx.lineTo(-rx * 0.1 + sway * 0.5, ry * 1.7);
    ctx.lineTo(rx * 0.45, ry * 0.7);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
  } else if (style === 'ponytail') {
    ctx.beginPath();
    ctx.moveTo(-rx + 2, -ry * 0.35);
    ctx.quadraticCurveTo(-rx - 22, -ry * 0.1 + sway, -rx - 18 + sway, ry * 0.95);
    ctx.quadraticCurveTo(-rx - 6 + sway, ry * 0.6, -rx + 2, ry * 0.1);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
    // Hair tie ribbon
    AF.ellipse(ctx, -rx - 1, -ry * 0.25, 5.5, 5.5, char.accentColor || '#e76f51', 2, outlineCol);
  } else if (style === 'bun') {
    AF.ellipse(ctx, -rx * 0.75, -ry * 0.62, 15, 14, hair, 2.5, outlineCol);
    AF.ellipse(ctx, -rx * 0.55, -ry * 0.5, 4, 9, char.accentColor || '#f2b84b', 1.6, outlineCol, -0.5);
  } else if (style === 'braid') {
    for (let i = 0; i < 4; i++) {
      AF.ellipse(ctx, -rx - 4 + sway * (i * 0.25), 6 + i * 15, 8 - i * 0.6, 9, hair, 2.2, outlineCol);
    }
    AF.ellipse(ctx, -rx - 4 + sway, 66, 6, 4.5, char.accentColor || '#e85d75', 1.6, outlineCol);
  }
};

AF.drawHairFront = (ctx, m, char, t, seed, outlineCol = window.INK) => {
  const hair = char.hairColor || '#1e1929';
  const hi = AF.lighten(hair, 0.22);
  const style = char.hairStyle || 'short_part';
  const rx = m.headRx;
  const ry = m.headRy;

  if (style === 'hijab') {
    // Inner neat hijab wrap arch
    ctx.beginPath();
    ctx.arc(0, -6, rx + 4, Math.PI * 0.85, Math.PI * 2.02);
    ctx.lineTo(rx - 2, -ry * 0.35);
    ctx.quadraticCurveTo(-4, -ry * 0.72, -rx + 2, -ry * 0.1);
    ctx.closePath();
    ctx.fillStyle = char.accentColor || '#6d4c91';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  if (style === 'spiky') {
    ctx.moveTo(-rx - 1, -2);
    ctx.quadraticCurveTo(-rx - 4, -ry * 0.9, -rx * 0.45, -ry - 10);
    ctx.lineTo(-rx * 0.2, -ry - 2);
    ctx.lineTo(rx * 0.08, -ry - 13);
    ctx.lineTo(rx * 0.3, -ry - 2);
    ctx.lineTo(rx * 0.72, -ry - 8);
    ctx.lineTo(rx * 0.9, -ry * 0.45);
    ctx.quadraticCurveTo(rx * 0.25, -ry * 0.72, -rx * 0.55, -ry * 0.38);
    ctx.closePath();
  } else if (style === 'curly') {
    ctx.arc(-rx * 0.55, -ry * 0.45, 16, 0, window.TAU);
    ctx.arc(-rx * 0.12, -ry * 0.78, 17, 0, window.TAU);
    ctx.arc(rx * 0.42, -ry * 0.72, 15, 0, window.TAU);
    ctx.arc(rx * 0.78, -ry * 0.42, 13, 0, window.TAU);
    ctx.arc(-rx * 0.78, -2, 12, 0, window.TAU);
  } else if (style === 'balding') {
    ctx.arc(-rx * 0.72, -6, 11, Math.PI * 0.5, Math.PI * 1.65);
    ctx.quadraticCurveTo(-rx * 0.4, -ry * 0.28, -rx * 0.65, 8);
    ctx.closePath();
  } else if (style === 'bob' || style === 'long_wavy') {
    ctx.moveTo(-rx - 3, 18);
    ctx.quadraticCurveTo(-rx - 7, -ry * 0.85, 0, -ry - 5);
    ctx.quadraticCurveTo(rx + 4, -ry * 0.85, rx + 2, -ry * 0.38);
    ctx.quadraticCurveTo(rx * 0.25, -ry * 0.74, -rx * 0.42, -ry * 0.12);
    ctx.quadraticCurveTo(-rx * 0.68, 12, -rx - 3, 18);
    ctx.closePath();
  } else if (style === 'tousled') {
    ctx.moveTo(-rx - 2, 2);
    ctx.quadraticCurveTo(-rx - 6, -ry - 6, 0, -ry - 6);
    ctx.quadraticCurveTo(rx + 8, -ry - 2, rx + 5, -ry * 0.32);
    ctx.lineTo(rx * 0.25, -ry * 0.58);
    ctx.lineTo(rx * 0.05, -ry * 0.42);
    ctx.lineTo(-rx * 0.25, -ry * 0.62);
    ctx.quadraticCurveTo(-rx * 0.75, -ry * 0.25, -rx - 2, 2);
    ctx.closePath();
  } else {
    // Classic clean parted hair
    ctx.moveTo(-rx - 1, 2);
    ctx.quadraticCurveTo(-rx - 5, -ry - 4, 2, -ry - 5);
    ctx.quadraticCurveTo(rx + 3, -ry - 2, rx + 2, -ry * 0.44);
    ctx.quadraticCurveTo(rx * 0.2, -ry * 0.76, -rx * 0.45, -ry * 0.28);
    ctx.quadraticCurveTo(-rx * 0.72, -ry * 0.12, -rx - 1, 2);
    ctx.closePath();
  }
  ctx.fillStyle = hair;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = outlineCol;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle cartoon hair highlight arc
  if (style !== 'balding') {
    ctx.beginPath();
    ctx.arc(0, -ry * 0.35, rx * 0.68, Math.PI * 1.18, Math.PI * 1.62);
    ctx.strokeStyle = hi;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Cap accessory
  if (style === 'cap' || (char.accessories && char.accessories.includes('hat'))) {
    const hatCol = char.accentColor || '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -ry * 0.48, rx + 3, Math.PI, window.TAU);
    ctx.closePath();
    ctx.fillStyle = hatCol;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
    // Visor
    AF.poly(ctx, [[0, -ry * 0.48], [rx + 18, -ry * 0.42], [rx + 14, -ry * 0.30], [-6, -ry * 0.36]], AF.darken(hatCol, 0.2), 2.3, outlineCol);
  }
};

// Draw a tiny hand-held prop if the character carries one
AF.drawHandProp = (ctx, propName, t, outlineCol = window.INK) => {
  if (!propName) return;
  if (propName === 'lantern') {
    const sway = Math.sin(t * 3.1) * 0.08;
    ctx.save();
    ctx.rotate(sway);
    AF.line(ctx, [[0, 0], [0, 12]], outlineCol, 2.5);
    const flicker = 0.85 + Math.sin(t * 17) * 0.12 + Math.cos(t * 29) * 0.06;
    const g = ctx.createRadialGradient(0, 26, 2, 0, 26, 125 * flicker);
    g.addColorStop(0, `rgba(255,214,110,${0.62 * flicker})`);
    g.addColorStop(0.35, `rgba(255,152,60,${0.28 * flicker})`);
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 26, 125 * flicker, 0, window.TAU);
    ctx.fill();
    AF.box(ctx, -11, 13, 22, 26, 4, '#f5c05b', 2.4, outlineCol);
    AF.box(ctx, -13, 10, 26, 5, 2, '#3a2d27', 2.0, outlineCol);
    AF.box(ctx, -13, 38, 26, 5, 2, '#3a2d27', 2.0, outlineCol);
    AF.ellipse(ctx, 0, 27, 4.5, 7 * flicker, '#fff8d4', 0);
    ctx.restore();
  } else if (propName === 'book') {
    ctx.save();
    ctx.rotate(-0.3);
    AF.box(ctx, -12, -16, 24, 30, 3, '#3b6ea5', 2.2, outlineCol);
    AF.box(ctx, -9, -13, 18, 24, 1, '#f4efe1', 1.2, outlineCol);
    ctx.restore();
  } else if (propName === 'phone' || propName === 'phone_ringing') {
    if (propName === 'phone_ringing') {
      const pulse = (t * 2.5) % 1;
      ctx.strokeStyle = `rgba(56,189,248,${1 - pulse})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, -2, 16 + pulse * 26, 0, window.TAU); ctx.stroke();
      const g = ctx.createRadialGradient(0, -2, 2, 0, -2, 46);
      g.addColorStop(0, 'rgba(56,189,248,0.45)');
      g.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -2, 46, 0, window.TAU); ctx.fill();
    }
    AF.box(ctx, -7, -14, 14, 24, 3, '#1f2333', 2.0, outlineCol);
    AF.box(ctx, -5, -11, 10, 17, 1.5, propName === 'phone_ringing' ? '#7dd3fc' : '#60c7ff', 0);
  } else if (propName === 'old_photo') {
    ctx.save();
    ctx.rotate(-0.12);
    AF.box(ctx, -16, -22, 32, 38, 2, '#e8dab8', 1.8, outlineCol);
    AF.box(ctx, -12, -18, 24, 26, 1, '#6b5642', 1, outlineCol);
    AF.ellipse(ctx, 0, -9, 5, 5.5, '#d1b993', 0);
    AF.box(ctx, -7, -3, 14, 11, 3, '#d1b993', 0);
    ctx.restore();
  } else if (propName === 'pointer') {
    AF.line(ctx, [[0, 0], [58, -14]], '#8c5d33', 4.5);
    AF.line(ctx, [[0, 0], [58, -14]], '#d8b48a', 1.8);
  } else if (propName === 'umbrella') {
    ctx.save();
    ctx.translate(6, -12);
    AF.line(ctx, [[0, 14], [0, -118]], '#3e2d24', 4.0);
    ctx.beginPath();
    ctx.arc(0, -104, 56, Math.PI, window.TAU);
    ctx.closePath();
    ctx.fillStyle = '#334e68';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = outlineCol;
    ctx.stroke();
    ctx.restore();
  } else if (propName === 'rose') {
    AF.line(ctx, [[0, 4], [4, -26]], '#1e6e3f', 3.0);
    AF.ellipse(ctx, 4, -28, 8, 6.5, '#d62849', 1.8, outlineCol);
    AF.ellipse(ctx, 5, -29, 4, 3, '#ff6b85', 0);
  } else if (propName === 'cup') {
    AF.box(ctx, -7, -9, 14, 15, 2.5, '#f2ede4', 2.0, outlineCol);
    ctx.beginPath();
    ctx.arc(7, -2, 4, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }
};

// Main articulated character renderer
AF.drawCharacter = (ctx, char, state) => {
  const {
    x = 0,
    y = 0,
    scale = 1,
    facing = 1,
    t = 0,
    action = 'idle',
    expression = 'neutral',
    isSpeaking = false,
    speakEnergy = 0,
    viseme = 'rest',
    lookX = 0,
    lookY = 0,
    handProp = null,
    silhouette = false
  } = state;

  const seed = AF.strSeed(char.id || char.name || 'char');
  const m = AF.getBodyMetrics(char.bodyType);
  const s = m.scale * scale;
  const pose = AF.computePose(action, t, seed, isSpeaking, speakEnergy, facing);
  const outlineCol = silhouette ? '#06050b' : window.INK;
  const lw = 2.6;

  const skin = silhouette ? '#0c0914' : (char.skinColor || '#d7a47b');
  const outfit = silhouette ? '#0c0914' : (char.outfitColor || '#4f6d9a');
  const pants = silhouette ? '#08060f' : (char.pantsColor || '#262b3a');
  const shoes = silhouette ? '#06050b' : (char.shoeColor || '#1e1a24');
  const accent = silhouette ? '#0f0c18' : (char.accentColor || '#f2b84b');

  // Compute ankle height so character stands grounded at y
  const legTotal = m.legLen1 + m.legLen2 + 8;

  ctx.save();
  ctx.translate(x + pose.bodyX * s, y);

  // Soft ground contact shadow
  if (!pose.sitMode) {
    AF.ellipse(ctx, 0, 2, 34 * s, 9.5 * s, 'rgba(0,0,0,0.28)', 0);
  }

  ctx.scale(facing * s * pose.squashX, s * pose.squashY);

  const hipY = -legTotal + pose.hipDrop + pose.bodyY;

  // Back leg helper
  const drawLeg = (hipOffX, a1, a2, fillCol) => {
    const lx = hipOffX;
    const ly = hipY;
    const kx = lx + Math.sin(a1) * m.legLen1;
    const ky = ly + Math.cos(a1) * m.legLen1;
    const fx = kx + Math.sin(a1 + a2) * m.legLen2;
    const fy = ky + Math.cos(a1 + a2) * m.legLen2;
    AF.limb(ctx, lx, ly, kx, ky, 19, 15, fillCol, outlineCol, lw);
    AF.limb(ctx, kx, ky, fx, fy, 15, 12, fillCol, outlineCol, lw);
    // Shoe
    ctx.save();
    ctx.translate(fx + 5, fy + 2);
    ctx.rotate((a1 + a2) * 0.25);
    AF.ellipse(ctx, 2, 0, 14, 7.5, shoes, lw, outlineCol);
    if (!silhouette) {
      AF.box(ctx, -10, 4, 24, 3.5, 1.5, '#eae4d8', 0);
    }
    ctx.restore();
  };

  const drawArm = (shX, shY, a1, a2, sleeveCol, showHandProp = false) => {
    const ex = shX + Math.sin(a1) * m.armLen1;
    const ey = shY + Math.cos(a1) * m.armLen1;
    const hx = ex + Math.sin(a1 + a2) * m.armLen2;
    const hy = ey + Math.cos(a1 + a2) * m.armLen2;
    AF.limb(ctx, shX, shY, ex, ey, 16, 13, sleeveCol, outlineCol, lw);
    AF.limb(ctx, ex, ey, hx, hy, 12.5, 10.5, skin, outlineCol, lw * 0.9);
    // Hand
    AF.ellipse(ctx, hx, hy, 7.5, 6.8, skin, lw * 0.85, outlineCol);
    if (showHandProp && handProp && !silhouette) {
      ctx.save();
      ctx.translate(hx, hy);
      AF.drawHandProp(ctx, handProp, t, outlineCol);
      ctx.restore();
    }
  };

  // Back leg
  drawLeg(-9, pose.ll1, pose.ll2, AF.darken(pants, 0.22));
  // Front leg
  drawLeg(9, pose.rl1, pose.rl2, pants);

  // Torso group pivoted at hips
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(pose.torsoTilt);

  // Optional school backpack behind torso
  if (char.accessories && char.accessories.includes('school_bag')) {
    const bagCol = char.bagColor || accent;
    AF.box(ctx, -m.shoulderW * 0.56 - 24, -m.torsoH + 6, 30, m.torsoH * 0.72, 10, silhouette ? '#0a0812' : bagCol, lw, outlineCol);
    if (!silhouette) {
      AF.box(ctx, -m.shoulderW * 0.56 - 20, -m.torsoH + 28, 22, 18, 5, AF.darken(bagCol, 0.2), 1.8, outlineCol);
    }
  }

  // Back arm
  drawArm(-m.shoulderW * 0.42, -m.torsoH + 14, pose.la1, pose.la2, AF.darken(outfit, 0.16), false);

  // Torso shape by outfit archetype
  const outfitStyle = char.outfitStyle || 'casual_tee';
  const tw = m.shoulderW;
  const hw = m.hipW;
  if (outfitStyle === 'saree' || outfitStyle === 'dress' || outfitStyle === 'salwar') {
    AF.poly(ctx, [
      [-tw * 0.48, -m.torsoH],
      [tw * 0.48, -m.torsoH],
      [hw * 0.72, outfitStyle === 'salwar' ? 22 : 42],
      [-hw * 0.74, outfitStyle === 'salwar' ? 22 : 42]
    ], outfit, lw, outlineCol);
    if (!silhouette && outfitStyle === 'saree') {
      // Diagonal pallu sash
      AF.poly(ctx, [[-tw * 0.48, -m.torsoH], [-tw * 0.12, -m.torsoH], [hw * 0.55, 18], [hw * 0.25, 22]], accent, 1.8, outlineCol);
    }
    if (!silhouette && outfitStyle === 'dress') {
      AF.box(ctx, -hw * 0.46, -m.torsoH * 0.32, hw * 0.92, 8, 3, accent, 1.5, outlineCol);
    }
  } else {
    // Clean rounded jacket / shirt / uniform / hoodie
    AF.poly(ctx, [
      [-tw * 0.5, -m.torsoH + 4],
      [-tw * 0.22, -m.torsoH],
      [tw * 0.22, -m.torsoH],
      [tw * 0.5, -m.torsoH + 4],
      [hw * 0.54, 4],
      [-hw * 0.54, 4]
    ], outfit, lw, outlineCol);

    if (!silhouette) {
      // Soft two-tone cel shade (left shadow + right soft rim highlight)
      ctx.save();
      AF.box(ctx, -hw * 0.5, -m.torsoH + 4, hw * 0.28, m.torsoH, 0, AF.rgba('#000000', 0.12), 0);
      AF.box(ctx, hw * 0.24, -m.torsoH + 6, hw * 0.20, m.torsoH - 6, 4, AF.rgba('#fff9eb', 0.10), 0);
      ctx.restore();

      if (outfitStyle === 'school_uniform') {
        // Collar + tie
        AF.poly(ctx, [[-11, -m.torsoH], [0, -m.torsoH + 14], [11, -m.torsoH]], '#f8fafc', 1.8, outlineCol);
        AF.poly(ctx, [[-3.5, -m.torsoH + 10], [3.5, -m.torsoH + 10], [6, -m.torsoH + 38], [0, -m.torsoH + 46], [-6, -m.torsoH + 38]], accent, 1.5, outlineCol);
      } else if (outfitStyle === 'shirt_tie') {
        AF.poly(ctx, [[-12, -m.torsoH], [0, -m.torsoH + 16], [12, -m.torsoH]], '#eef2ff', 1.8, outlineCol);
        AF.poly(ctx, [[-3.5, -m.torsoH + 10], [3.5, -m.torsoH + 10], [6, -m.torsoH + 42], [0, -m.torsoH + 50], [-6, -m.torsoH + 42]], accent, 1.5, outlineCol);
      } else if (outfitStyle === 'kurta') {
        AF.line(ctx, [[0, -m.torsoH], [0, -m.torsoH + 34]], AF.darken(outfit, 0.35), 2.4);
        for (let b = 0; b < 3; b++) {
          AF.ellipse(ctx, 0, -m.torsoH + 12 + b * 9, 2.2, 2.2, accent, 0);
        }
      } else if (outfitStyle === 'hoodie') {
        ctx.beginPath();
        ctx.arc(0, -m.torsoH + 2, 18, 0, Math.PI);
        ctx.fillStyle = AF.darken(outfit, 0.14);
        ctx.fill();
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = outlineCol;
        ctx.stroke();
        AF.line(ctx, [[-5, -m.torsoH + 12], [-6, -m.torsoH + 32]], '#e2e8f0', 2.0);
        AF.line(ctx, [[5, -m.torsoH + 12], [6, -m.torsoH + 32]], '#e2e8f0', 2.0);
      } else if (outfitStyle === 'jacket' || outfitStyle === 'raincoat') {
        AF.line(ctx, [[0, -m.torsoH], [0, 3]], outlineCol, 2.4);
        AF.poly(ctx, [[-tw * 0.16, -m.torsoH], [0, -m.torsoH + 22], [tw * 0.16, -m.torsoH]], accent, 1.8, outlineCol);
      }
      // Backpack front shoulder strap
      if (char.accessories && char.accessories.includes('school_bag')) {
        AF.line(ctx, [[-tw * 0.28, -m.torsoH + 2], [-tw * 0.22, -m.torsoH + 46]], AF.darken(char.bagColor || accent, 0.25), 7.5);
        AF.line(ctx, [[tw * 0.25, -m.torsoH + 2], [tw * 0.22, -m.torsoH + 46]], AF.darken(char.bagColor || accent, 0.25), 7.5);
      }
    }
  }

  // Scarf accessory around neck
  if (char.accessories && char.accessories.includes('scarf') && !silhouette) {
    const sc = accent;
    const sway = Math.sin(t * 2.5 + seed) * 5;
    AF.box(ctx, -18, -m.torsoH - 6, 36, 13, 6, sc, 2.1, outlineCol);
    AF.poly(ctx, [[-10, -m.torsoH + 6], [-2, -m.torsoH + 6], [-6 + sway, -m.torsoH + 38], [-16 + sway, -m.torsoH + 36]], sc, 2.0, outlineCol);
  }

  // Neck
  AF.box(ctx, -7, -m.torsoH - m.neckH, 14, m.neckH + 6, 4, skin, lw * 0.85, outlineCol);

  // Head group
  ctx.save();
  ctx.translate(pose.headX, -m.torsoH - m.neckH - m.headRy * 0.84 + pose.headY);
  ctx.rotate(pose.headTilt);

  // Hair back layer (ponytail / bun / long wavy / hijab)
  if (!silhouette) {
    AF.drawHairBack(ctx, m, char, t, seed, outlineCol);
  }

  // Head oval
  AF.ellipse(ctx, 0, 0, m.headRx, m.headRy, skin, lw, outlineCol);

  // Subtle cel chin shadow on left side + soft moonlight/key rim light on right!
  if (!silhouette) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, m.headRx - 1, m.headRy - 1, 0, 0, window.TAU);
    ctx.clip();
    AF.ellipse(ctx, -m.headRx * 0.82, 8, m.headRx * 0.65, m.headRy * 1.1, AF.rgba('#000000', 0.12), 0);
    AF.ellipse(ctx, m.headRx * 0.86, -6, m.headRx * 0.36, m.headRy * 0.9, AF.rgba('#fff6dc', 0.14), 0);
    ctx.restore();
  }

  // Face features (hidden in pure silhouette mode — except eerie glowing eyes for horror ghosts!)
  if (!silhouette) {
    AF.drawFace(ctx, m, char, { t, seed, expression, isSpeaking, speakEnergy, viseme, lookX, lookY, outlineCol });
  } else if (char.ghostEyes) {
    // Eerie glowing white eyes on shadow/ghost silhouette
    const ey = -4;
    const sep = m.headRx * 0.34;
    const glow = ctx.createRadialGradient(sep * 0.2, ey, 2, sep * 0.2, ey, 28);
    glow.addColorStop(0, 'rgba(235,245,255,0.45)');
    glow.addColorStop(1, 'rgba(235,245,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sep * 0.2, ey, 28, 0, window.TAU); ctx.fill();
    AF.ellipse(ctx, -sep * 0.55, ey, 4.5, 5.2, '#f8fafc', 0);
    AF.ellipse(ctx, sep * 0.85, ey, 4.5, 5.2, '#f8fafc', 0);
  }

  // Hair front layer
  if (!silhouette) {
    AF.drawHairFront(ctx, m, char, t, seed, outlineCol);
  } else {
    AF.ellipse(ctx, -2, -m.headRy * 0.25, m.headRx * 1.02, m.headRy * 0.72, '#0c0914', 0);
  }
  ctx.restore(); // end head

  // Front arm (carries hand prop like lantern, book, phone, pointer, umbrella)
  drawArm(m.shoulderW * 0.42, -m.torsoH + 14, pose.ra1, pose.ra2, outfit, true);

  ctx.restore(); // end torso
  ctx.restore(); // end character
};
