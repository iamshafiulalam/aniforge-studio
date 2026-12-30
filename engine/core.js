// core.js — AniForge 2D Procedural Animation Core Primitives
// Supports both 16:9 (landscape) and 9:16 (portrait) resolutions seamlessly.

window.TAU = Math.PI * 2;
window.INK = '#15101e';
window.FONT_BN = '"Kalpurush", "Nirmala UI", "Noto Sans Bengali", sans-serif';
window.FONT_UI = '"Segoe UI", "Nirmala UI", "Kalpurush", sans-serif';

window.AF = window.AF || {};

AF.clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
AF.lerp = (a, b, t) => a + (b - a) * t;
AF.smooth = t => {
  t = AF.clamp(t);
  return t * t * (3 - 2 * t);
};
AF.easeInOut = t => {
  t = AF.clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
AF.easeOut = t => 1 - Math.pow(1 - AF.clamp(t), 3);
AF.easeBack = t => {
  t = AF.clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

// Deterministic hash (0..1)
AF.hash = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

AF.strSeed = s => {
  let h = 2166136261;
  const str = String(s || 'seed');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 100000;
};

AF.hexToRgb = hex => {
  if (!hex || typeof hex !== 'string') return [128, 128, 128];
  if (hex.startsWith('rgb')) {
    const m = hex.match(/\d+/g);
    return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [128, 128, 128];
  }
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

AF.rgba = (hex, a = 1) => {
  const [r, g, b] = AF.hexToRgb(hex);
  return `rgba(${r},${g},${b},${AF.clamp(a)})`;
};

AF.mix = (a, b, t) => {
  const A = AF.hexToRgb(a);
  const B = AF.hexToRgb(b);
  t = AF.clamp(t);
  return `rgb(${Math.round(AF.lerp(A[0], B[0], t))},${Math.round(AF.lerp(A[1], B[1], t))},${Math.round(AF.lerp(A[2], B[2], t))})`;
};

AF.darken = (hex, t = 0.25) => AF.mix(hex, '#090711', t);
AF.lighten = (hex, t = 0.25) => AF.mix(hex, '#fff9f0', t);

// Global active drawing helpers bound to ctx
AF.ctx = null;

AF.roundRectPath = (ctx, x, y, w, h, r) => {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
};

AF.box = (ctx, x, y, w, h, r = 0, fill = null, lw = 0, strokeCol = window.INK) => {
  if (r > 0) AF.roundRectPath(ctx, x, y, w, h, r);
  else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = strokeCol;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
};

AF.ellipse = (ctx, x, y, rx, ry, fill = null, lw = 0, strokeCol = window.INK, rot = 0) => {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.max(0.2, rx), Math.max(0.2, ry), 0, 0, window.TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = strokeCol;
    ctx.stroke();
  }
  ctx.restore();
};

AF.poly = (ctx, pts, fill = null, lw = 0, strokeCol = window.INK) => {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = strokeCol;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
};

AF.line = (ctx, pts, col = window.INK, lw = 3, cap = 'round') => {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.stroke();
};

// Tapered bone/limb capsule from (x1,y1) to (x2,y2) with outline + cel shadow
AF.limb = (ctx, x1, y1, x2, y2, w1, w2, fill, outlineCol = window.INK, outlineW = 2.6) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const r1 = w1 / 2;
  const r2 = w2 / 2;
  const ang = Math.atan2(dy, dx);

  ctx.save();
  ctx.beginPath();
  ctx.arc(x1, y1, r1, ang + Math.PI / 2, ang - Math.PI / 2, false);
  ctx.arc(x2, y2, r2, ang - Math.PI / 2, ang + Math.PI / 2, false);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outlineW > 0) {
    ctx.lineWidth = outlineW;
    ctx.strokeStyle = outlineCol;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
};

// Wrap text nicely for Bangla & English captions/signs
AF.wrapText = (ctx, text, maxW) => {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = cur + ' ' + words[i];
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines;
};

// Check if string contains Bengali Unicode block
AF.hasBengali = s => /[\u0980-\u09FF]/.test(String(s || ''));
