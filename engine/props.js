// props.js — AniForge Reusable Story-Specific 2D Cartoon Props

AF.drawProp = (ctx, name, x, y, s = 1, t = 0, opts = {}) => {
  const lw = 2.4;
  const ink = opts.ink || window.INK;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  switch (name) {
    case 'desk':
    case 'student_desk': {
      // Legs
      AF.box(ctx, -56, -42, 8, 42, 2, '#5a3a26', lw, ink);
      AF.box(ctx, 48, -42, 8, 42, 2, '#5a3a26', lw, ink);
      // Shelf
      AF.box(ctx, -52, -32, 104, 14, 2, '#7b4f33', lw, ink);
      // Top surface
      AF.poly(ctx, [[-66, -48], [66, -48], [58, -36], [-58, -36]], '#a46e46', lw, ink);
      AF.box(ctx, -66, -42, 132, 9, 2, '#8b5835', lw, ink);
      // Small notebook on desk
      AF.poly(ctx, [[-24, -48], [10, -48], [14, -42], [-20, -42]], '#f7f2e7', 1.5, ink);
      break;
    }
    case 'chair': {
      AF.box(ctx, -20, -28, 6, 28, 1.5, '#5b3c28', lw, ink);
      AF.box(ctx, 14, -28, 6, 28, 1.5, '#5b3c28', lw, ink);
      AF.box(ctx, -24, -34, 48, 8, 2, '#8c5a37', lw, ink);
      AF.box(ctx, -22, -68, 44, 34, 4, '#794d2f', lw, ink);
      break;
    }
    case 'blackboard': {
      AF.box(ctx, -180, -110, 360, 210, 8, '#6e472b', lw * 1.2, ink);
      AF.box(ctx, -166, -96, 332, 182, 3, '#1f4033', lw, ink);
      // Subtle chalk smear
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      AF.box(ctx, -140, -70, 240, 120, 12, ctx.fillStyle, 0);
      // Chalk tray
      AF.box(ctx, -150, 84, 300, 10, 3, '#583721', lw, ink);
      AF.box(ctx, -90, 79, 22, 6, 2, '#f8fafc', 1.2, ink);
      AF.box(ctx, 50, 76, 36, 9, 2, '#d8b48a', 1.2, ink);
      // Chalk diagram lines
      if (opts.text) {
        ctx.fillStyle = 'rgba(244,248,244,0.88)';
        ctx.font = `600 28px ${window.FONT_BN}`;
        ctx.textAlign = 'center';
        ctx.fillText(opts.text, 0, -34);
      } else {
        AF.line(ctx, [[-120, -52], [-20, -52]], 'rgba(255,255,255,0.75)', 3);
        AF.line(ctx, [[-120, -24], [30, -24]], 'rgba(255,255,255,0.65)', 3);
        AF.line(ctx, [[-120, 4], [-10, 4]], 'rgba(255,255,255,0.65)', 3);
        // Little triangle geometry diagram
        AF.poly(ctx, [[56, -48], [122, -48], [122, 18]], null, 2.5, 'rgba(252,211,77,0.82)');
      }
      break;
    }
    case 'table': {
      AF.box(ctx, -95, -52, 10, 52, 2, '#5a3a26', lw, ink);
      AF.box(ctx, 85, -52, 10, 52, 2, '#5a3a26', lw, ink);
      AF.box(ctx, -108, -64, 216, 16, 4, '#8d5b38', lw, ink);
      break;
    }
    case 'sofa': {
      AF.ellipse(ctx, 0, 2, 118, 12, 'rgba(0,0,0,0.2)', 0);
      AF.box(ctx, -110, -82, 220, 62, 18, '#6a4c6e', lw, ink);
      AF.box(ctx, -124, -56, 26, 52, 10, '#553c59', lw, ink);
      AF.box(ctx, 98, -56, 26, 52, 10, '#553c59', lw, ink);
      AF.box(ctx, -98, -38, 196, 30, 8, '#7d5b82', lw, ink);
      // Throw pillows
      AF.box(ctx, -88, -62, 34, 28, 7, '#f2b84b', 2, ink);
      AF.box(ctx, 56, -62, 34, 28, 7, '#e86f51', 2, ink);
      break;
    }
    case 'bed': {
      AF.box(ctx, -125, -76, 18, 76, 5, '#593b29', lw, ink);
      AF.box(ctx, 112, -52, 14, 52, 4, '#593b29', lw, ink);
      AF.box(ctx, -108, -36, 220, 24, 4, '#7a5238', lw, ink);
      // Mattress + blanket
      AF.box(ctx, -104, -52, 212, 22, 6, '#f1ece1', lw, ink);
      AF.box(ctx, -56, -54, 166, 30, 8, '#4f6d9a', lw, ink);
      // Pillow
      AF.ellipse(ctx, -78, -54, 24, 11, '#fffaf0', 2, ink);
      break;
    }
    case 'bag': {
      AF.box(ctx, -20, -40, 40, 42, 10, opts.color || '#e06d53', lw, ink);
      AF.box(ctx, -14, -22, 28, 16, 4, AF.darken(opts.color || '#e06d53', 0.18), 1.8, ink);
      AF.line(ctx, [[-8, -40], [-8, -48], [8, -48], [8, -40]], ink, 3);
      break;
    }
    case 'lantern': {
      const flick = 0.86 + Math.sin(t * 15) * 0.12 + Math.cos(t * 27) * 0.05;
      const g = ctx.createRadialGradient(0, -18, 4, 0, -18, 150 * flick);
      g.addColorStop(0, `rgba(255,215,112,${0.55 * flick})`);
      g.addColorStop(0.45, `rgba(255,140,48,${0.22 * flick})`);
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -18, 150 * flick, 0, window.TAU);
      ctx.fill();
      AF.box(ctx, -14, -36, 28, 34, 5, '#f4bc58', lw, ink);
      AF.box(ctx, -18, -42, 36, 7, 3, '#3c2e28', lw, ink);
      AF.box(ctx, -18, -3, 36, 7, 3, '#3c2e28', lw, ink);
      AF.ellipse(ctx, 0, -18, 5, 9 * flick, '#fff8d4', 0);
      break;
    }
    case 'candle': {
      const flick = 0.88 + Math.sin(t * 19) * 0.14;
      const g = ctx.createRadialGradient(0, -40, 2, 0, -40, 110 * flick);
      g.addColorStop(0, `rgba(255,220,120,${0.55 * flick})`);
      g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -40, 110 * flick, 0, window.TAU);
      ctx.fill();
      AF.box(ctx, -6, -32, 12, 32, 2, '#f5ebd6', 1.8, ink);
      AF.ellipse(ctx, 0, -42, 4.5, 9 * flick, '#ffae42', 0);
      AF.ellipse(ctx, 0, -40, 2.2, 5 * flick, '#fff9d6', 0);
      break;
    }
    case 'lamp': {
      const glow = ctx.createRadialGradient(0, -68, 4, 0, -68, 120);
      glow.addColorStop(0, 'rgba(255,228,150,0.45)');
      glow.addColorStop(1, 'rgba(255,210,120,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -68, 120, 0, window.TAU);
      ctx.fill();
      AF.box(ctx, -18, -6, 36, 8, 3, '#3c3442', 2, ink);
      AF.box(ctx, -4, -56, 8, 50, 2, '#62566e', 1.8, ink);
      AF.poly(ctx, [[-28, -56], [28, -56], [18, -88], [-18, -88]], '#f2c166', lw, ink);
      break;
    }
    case 'door': {
      const open = opts.openAmount || 0;
      AF.box(ctx, -46, -180, 92, 180, 4, '#241a24', lw, ink);
      ctx.save();
      ctx.translate(-42, -174);
      ctx.scale(1 - open * 0.72, 1);
      AF.box(ctx, 0, 0, 84, 174, 3, '#6e452d', lw, ink);
      AF.box(ctx, 12, 18, 60, 58, 3, '#5c3924', 1.8, ink);
      AF.box(ctx, 12, 92, 60, 62, 3, '#5c3924', 1.8, ink);
      AF.ellipse(ctx, 70, 94, 5.5, 5.5, '#e8be5a', 1.6, ink);
      ctx.restore();
      break;
    }
    case 'book': {
      AF.box(ctx, -18, -8, 36, 10, 2, '#2d6a9f', 2, ink);
      AF.box(ctx, -15, -16, 32, 9, 2, '#c84b31', 2, ink);
      break;
    }
    case 'phone': {
      AF.box(ctx, -10, -20, 20, 34, 4, '#1b1d28', 2, ink);
      AF.box(ctx, -7, -16, 14, 24, 2, '#38bdf8', 0);
      break;
    }
    case 'cup': {
      AF.box(ctx, -10, -18, 20, 18, 3, '#f5efe6', 2, ink);
      ctx.beginPath();
      ctx.arc(10, -9, 5, -Math.PI / 2, Math.PI / 2);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Rising steam curl
      const sOff = (t * 28) % 24;
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - sOff / 24)})`;
      ctx.lineWidth = 2;
      AF.line(ctx, [[-3, -22 - sOff], [3, -30 - sOff], [-2, -38 - sOff]], ctx.strokeStyle, 2);
      break;
    }
    case 'bus': {
      // Old vintage Bangladeshi green-cream-red bus with headlights & glowing windows
      const moving = opts.moving !== false;
      const wheelRot = moving ? t * 9 : 0;
      AF.ellipse(ctx, 0, 6, 200, 16, 'rgba(0,0,0,0.38)', 0);
      // Headlight beam
      if (opts.lightsOn !== false) {
        const bg = ctx.createLinearGradient(185, -38, 430, -10);
        bg.addColorStop(0, 'rgba(255,235,160,0.48)');
        bg.addColorStop(1, 'rgba(255,235,160,0)');
        ctx.fillStyle = bg;
        AF.poly(ctx, [[185, -52], [430, -110], [430, 18], [185, -24]], bg, 0);
      }
      // Body shell
      AF.box(ctx, -195, -148, 385, 132, 16, '#2e5948', 3.4, ink);
      // Cream upper stripe & rusty red lower band
      AF.box(ctx, -192, -138, 378, 62, 10, '#c8bfa6', 0);
      AF.box(ctx, -192, -52, 378, 32, 0, '#7a2f2f', 0);
      // Roof rack
      AF.line(ctx, [[-158, -156], [140, -156]], '#1e293b', 4);
      // Windows
      const winCol = opts.lightsOn === false ? '#161b26' : '#f2cf7e';
      for (let i = 0; i < 4; i++) {
        AF.box(ctx, -172 + i * 74, -128, 58, 44, 5, winCol, 2.4, ink);
      }
      // Front door + windshield
      AF.box(ctx, 126, -128, 54, 48, 5, '#4c6d87', 2.4, ink);
      AF.box(ctx, 132, -96, 44, 78, 4, '#21362e', 2.2, ink);
      // Destination sign
      AF.box(ctx, 118, -146, 62, 16, 3, '#1e2433', 1.6, ink);
      ctx.fillStyle = '#fde68a';
      ctx.font = `700 10px ${window.FONT_BN}`;
      ctx.textAlign = 'center';
      ctx.fillText('শেষ বাস', 149, -135);
      // Headlight lamp
      AF.ellipse(ctx, 186, -38, 7, 10, opts.lightsOn === false ? '#475569' : '#fff8c4', 2, ink);
      // Wheels
      [-118, 108].forEach(wx => {
        ctx.save();
        ctx.translate(wx, -10);
        ctx.rotate(wheelRot);
        AF.ellipse(ctx, 0, 0, 29, 29, '#191821', 3, ink);
        AF.ellipse(ctx, 0, 0, 12, 12, '#94a3b8', 2, ink);
        AF.line(ctx, [[-10, 0], [10, 0]], '#334155', 2);
        AF.line(ctx, [[0, -10], [0, 10]], '#334155', 2);
        ctx.restore();
      });
      break;
    }
    case 'headstone': {
      AF.poly(ctx, [[-26, 0], [-24, -58], [0, -76], [24, -58], [26, 0]], '#595c68', lw, '#14131c');
      AF.line(ctx, [[-12, -42], [12, -42]], '#353742', 2.4);
      AF.line(ctx, [[-9, -28], [9, -28]], '#353742', 2.0);
      break;
    }
    case 'old_photo': {
      ctx.save();
      ctx.rotate(-0.04);
      AF.box(ctx, -46, -56, 92, 112, 4, '#e6d7b9', 2.5, '#3b2d1f');
      AF.box(ctx, -38, -48, 76, 82, 2, '#5e4c3a', 1.6, '#3b2d1f');
      // Sepia elder silhouette inside photo
      AF.ellipse(ctx, 0, -24, 13, 15, '#c7ae8b', 0);
      AF.box(ctx, -20, -6, 40, 36, 10, '#c7ae8b', 0);
      ctx.restore();
      break;
    }
    case 'car': {
      const col = opts.color || '#d9534f';
      AF.ellipse(ctx, 0, 2, 105, 11, 'rgba(0,0,0,0.3)', 0);
      AF.poly(ctx, [[-98, -16], [-92, -52], [-44, -58], [-22, -92], [44, -92], [68, -56], [102, -46], [102, -16]], col, lw, ink);
      AF.poly(ctx, [[-36, -56], [-18, -84], [14, -84], [14, -56]], '#a6d8f0', 2, ink);
      AF.poly(ctx, [[22, -56], [22, -84], [42, -84], [58, -56]], '#a6d8f0', 2, ink);
      AF.ellipse(ctx, -58, -14, 21, 21, '#23222b', lw, ink);
      AF.ellipse(ctx, -58, -14, 9, 9, '#cbd5e1', 1.6, ink);
      AF.ellipse(ctx, 56, -14, 21, 21, '#23222b', lw, ink);
      AF.ellipse(ctx, 56, -14, 9, 9, '#cbd5e1', 1.6, ink);
      // Headlight beam
      AF.ellipse(ctx, 98, -32, 6, 8, '#fef08a', 1.4, ink);
      break;
    }
    case 'bench': {
      AF.box(ctx, -78, -26, 8, 26, 2, '#3a2d28', 2, ink);
      AF.box(ctx, 70, -26, 8, 26, 2, '#3a2d28', 2, ink);
      AF.box(ctx, -90, -34, 180, 12, 3, '#8c5a37', lw, ink);
      AF.box(ctx, -86, -68, 172, 16, 3, '#9a653f', lw, ink);
      break;
    }
    case 'clock': {
      AF.ellipse(ctx, 0, 0, 28, 28, '#f6f2e9', lw, ink);
      const minA = (t * 0.25) % window.TAU;
      const hrA = (t * 0.04) % window.TAU;
      AF.line(ctx, [[0, 0], [Math.sin(hrA) * 14, -Math.cos(hrA) * 14]], ink, 3);
      AF.line(ctx, [[0, 0], [Math.sin(minA) * 20, -Math.cos(minA) * 20]], '#b91c1c', 2);
      AF.ellipse(ctx, 0, 0, 3, 3, ink, 0);
      break;
    }
    case 'potted_plant': {
      AF.poly(ctx, [[-18, 0], [18, 0], [22, -30], [-22, -30]], '#b85d3b', lw, ink);
      AF.box(ctx, -25, -36, 50, 8, 3, '#9c4a2b', lw, ink);
      const sw = Math.sin(t * 2) * 3;
      AF.ellipse(ctx, -14 + sw, -52, 12, 22, '#2d7a4f', 2, ink, -0.45);
      AF.ellipse(ctx, 14 + sw, -54, 12, 22, '#35945d', 2, ink, 0.45);
      AF.ellipse(ctx, sw * 0.6, -66, 11, 24, '#3ea86b', 2, ink, 0.05);
      break;
    }
    case 'tree': {
      const sway = Math.sin(t * 1.3 + x * 0.01) * 5;
      AF.box(ctx, -18, -145, 36, 145, 6, '#5c3d2e', lw, ink);
      AF.ellipse(ctx, -38 + sway, -165, 58, 48, '#2b6b43', lw, ink);
      AF.ellipse(ctx, 42 + sway, -160, 54, 46, '#26613c', lw, ink);
      AF.ellipse(ctx, sway, -205, 68, 56, '#398854', lw, ink);
      AF.ellipse(ctx, -14 + sway, -220, 36, 26, '#4da369', 0);
      break;
    }
    case 'dead_tree': {
      AF.poly(ctx, [[-22, 0], [-14, -120], [-72, -195], [-60, -200], [-6, -138], [10, -230], [22, -224], [14, -148], [68, -205], [76, -196], [18, -118], [26, 0]], '#1a1521', lw, '#0b0811');
      break;
    }
    case 'streetlamp': {
      AF.box(ctx, -5, -240, 10, 240, 2, '#2d3142', lw, ink);
      AF.line(ctx, [[0, -236], [36, -244]], '#2d3142', 6);
      const flick = opts.flicker ? (0.78 + Math.sin(t * 21) * 0.2) : 1;
      const g = ctx.createRadialGradient(36, -232, 4, 36, -232, 165 * flick);
      g.addColorStop(0, `rgba(255,224,132,${0.48 * flick})`);
      g.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(36, -232, 165 * flick, 0, window.TAU);
      ctx.fill();
      AF.box(ctx, 22, -242, 28, 12, 4, '#fff4b8', 2, ink);
      break;
    }
    case 'umbrella': {
      AF.line(ctx, [[0, 0], [0, -78]], '#3e2d24', 4);
      ctx.beginPath();
      ctx.arc(0, -68, 48, Math.PI, window.TAU);
      ctx.closePath();
      ctx.fillStyle = opts.color || '#3b82f6';
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.strokeStyle = ink;
      ctx.stroke();
      break;
    }
    case 'computer': {
      AF.box(ctx, -46, -68, 92, 58, 6, '#1f2433', lw, ink);
      AF.box(ctx, -40, -62, 80, 46, 3, '#1e3a5f', 1, ink);
      AF.box(ctx, -32, -52, 42, 5, 2, '#38bdf8', 0);
      AF.box(ctx, -32, -40, 62, 4, 2, '#94a3b8', 0);
      AF.box(ctx, -32, -30, 50, 4, 2, '#34d399', 0);
      AF.box(ctx, -8, -10, 16, 12, 2, '#334155', 1.8, ink);
      AF.box(ctx, -24, 0, 48, 6, 3, '#475569', 1.8, ink);
      break;
    }
    case 'rose': {
      AF.line(ctx, [[0, 0], [4, -46]], '#1f6e3f', 3.5);
      AF.ellipse(ctx, -10, -24, 11, 5, '#2b8a4e', 1.6, ink, -0.5);
      AF.ellipse(ctx, 14, -18, 10, 5, '#2b8a4e', 1.6, ink, 0.5);
      AF.ellipse(ctx, 5, -50, 14, 11, '#c81e45', 2, ink);
      AF.ellipse(ctx, 6, -52, 7, 5.5, '#ff5d7f', 0);
      break;
    }
    case 'letter': {
      AF.box(ctx, -24, -14, 48, 30, 3, '#f6efe0', 2, ink);
      AF.line(ctx, [[-23, -13], [0, 3], [23, -13]], ink, 1.8);
      AF.ellipse(ctx, 0, 2, 5, 5, '#c83e4d', 1, ink);
      break;
    }
    case 'key': {
      AF.ellipse(ctx, -14, 0, 9, 9, '#e9b949', 2, ink);
      AF.ellipse(ctx, -14, 0, 3.5, 3.5, '#1e1b24', 0);
      AF.line(ctx, [[-5, 0], [20, 0]], '#e9b949', 4.5);
      AF.line(ctx, [[12, 0], [12, 8]], '#e9b949', 3.5);
      AF.line(ctx, [[18, 0], [18, 6]], '#e9b949', 3.5);
      break;
    }
    case 'food_plate': {
      AF.ellipse(ctx, 0, 0, 28, 8, '#f1f5f9', 2, ink);
      AF.ellipse(ctx, 0, -4, 18, 7, '#fef3c7', 1.2, ink);
      AF.ellipse(ctx, -6, -6, 6, 4, '#d97706', 0);
      AF.ellipse(ctx, 7, -5, 5, 3.5, '#16a34a', 0);
      break;
    }
    case 'mirror': {
      AF.ellipse(ctx, 0, -40, 32, 46, '#6e4f35', lw, ink);
      AF.ellipse(ctx, 0, -40, 24, 38, '#7ea8be', 1.8, ink);
      AF.line(ctx, [[-12, -58], [10, -24]], 'rgba(255,255,255,0.45)', 5);
      break;
    }
    default: {
      // Friendly mysterious crate fallback if prop name is custom
      AF.box(ctx, -20, -32, 40, 32, 4, '#8c6239', 2, ink);
      AF.line(ctx, [[-16, -28], [16, -4]], '#5e3d21', 2);
      break;
    }
  }
  ctx.restore();
};
