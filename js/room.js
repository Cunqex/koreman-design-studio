// Ruimteweergave: legt het kleed in perspectief op de vloer van een voorbeeldkamer of een eigen foto.
import { hex2rgb, rgb2hex } from './color.js';

export const PRESETS = [{ id: 'studio', name: 'Studio' }, { id: 'woonkamer', name: 'Woonkamer' }, { id: 'slaapkamer', name: 'Slaapkamer' }, { id: 'lounge', name: 'Lounge' }];
const VW = 1600, VH = 1000;
const tone = (hex, f) => { const c = hex2rgb(hex); return rgb2hex(c[0] * f, c[1] * f, c[2] * f); };
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export function camera(W, H, { F, hor, camH }) {
  const cx = W / 2, cy = H / 2, f = F * W, th = Math.atan((cy - hor * H) / f), s = Math.sin(th), c = Math.cos(th);
  return {
    project(X, Y, Z) { const yc = (Y - camH) * c + Z * s, zc = -(Y - camH) * s + Z * c; return [cx + f * X / zc, cy - f * yc / zc, zc]; },
    unproject(sx, sy) { const a = (sx - cx) / f, b = (cy - sy) / f, den = s - b * c; if (den <= 1e-4) return null; const Z = camH * (c + b * s) / den, zc = camH * s + Z * c; return [a * zc, Z]; },
  };
}
function homo(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3; let g = 0, h = 0;
  if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) { const den = dx1 * dy2 - dx2 * dy1; g = (sx * dy2 - dx2 * sy) / den; h = (dx1 * sy - sx * dy1) / den; }
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
  return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
}
function tri(c, img, s0, s1, s2, d0, d1, d2) {
  const mx = (d0[0] + d1[0] + d2[0]) / 3, my = (d0[1] + d1[1] + d2[1]) / 3, ex = p => { const dx = p[0] - mx, dy = p[1] - my, l = Math.hypot(dx, dy) || 1; return [p[0] + dx / l * 1.3, p[1] + dy / l * 1.3]; };
  const den = s0[0] * (s2[1] - s1[1]) - s1[0] * s2[1] + s2[0] * s1[1] + (s1[0] - s2[0]) * s0[1]; if (Math.abs(den) < 1e-9) return;
  c.save(); c.beginPath(); c.moveTo(...ex(d0)); c.lineTo(...ex(d1)); c.lineTo(...ex(d2)); c.closePath(); c.clip();
  const m11 = -(s0[1] * (d2[0] - d1[0]) - s1[1] * d2[0] + s2[1] * d1[0] + (s1[1] - s2[1]) * d0[0]) / den, m12 = (s1[1] * d2[1] + s0[1] * (d1[1] - d2[1]) - s2[1] * d1[1] + (s2[1] - s1[1]) * d0[1]) / den,
    m21 = (s0[0] * (d2[0] - d1[0]) - s1[0] * d2[0] + s2[0] * d1[0] + (s1[0] - s2[0]) * d0[0]) / den, m22 = -(s1[0] * d2[1] + s0[0] * (d1[1] - d2[1]) - s2[0] * d1[1] + (s2[0] - s1[0]) * d0[1]) / den,
    dx = (s0[0] * (s2[1] * d1[0] - s1[1] * d2[0]) + s0[1] * (s1[0] * d2[0] - s2[0] * d1[0]) + (s2[0] * s1[1] - s1[0] * s2[1]) * d0[0]) / den,
    dy = (s0[0] * (s2[1] * d1[1] - s1[1] * d2[1]) + s0[1] * (s1[0] * d2[1] - s2[0] * d1[1]) + (s2[0] * s1[1] - s1[0] * s2[1]) * d0[1]) / den;
  c.transform(m11, m12, m21, m22, dx, dy); c.drawImage(img, 0, 0); c.restore();
}

/* ---------- Getekende voorbeeldkamers ---------- */
const ROOMS = {
  studio: { wall: null, floor: '#2a2724' },
  woonkamer: { wall: '#e9e4dc', floor: '#b08d68', plank: 18, side: '#ddd7cd', ceil: '#f4f1ec' },
  slaapkamer: { wall: '#d9d4cc', floor: '#cdb89c', plank: 22, side: '#cfc9c0', ceil: '#efece6' },
  lounge: { wall: '#3a3d3f', floor: '#8b8984', tile: 120, side: '#2f3234', ceil: '#4a4d4f' },
};
const PCAM = { F: .75, hor: .3, camH: 140 };
function drawPreset(c, id, part) {
  const R = ROOMS[id], cam = camera(VW, VH, PCAM), P = (x, y, z) => cam.project(x, y, z);
  const poly = (pts, fill) => { c.beginPath(); pts.forEach((p, i) => { const q = P(...p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); c.closePath(); c.fillStyle = fill; c.fill(); };
  const box = (x0, x1, y0, y1, z0, z1, col) => {
    if (x0 > 0) poly([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], tone(col, .8));
    if (x1 < 0) poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], tone(col, .86));
    if (y1 < PCAM.camH) poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], tone(col, 1.08));
    poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], col);
  };
  const shadow = (x0, x1, z0, z1, a = .28) => { c.save(); c.filter = 'blur(14px)'; poly([[x0 - 6, 0, z0 - 10], [x1 + 6, 0, z0 - 10], [x1 + 6, 0, z1], [x0 - 6, 0, z1]], `rgba(0,0,0,${a})`); c.restore(); };
  const HW = 300, D = 700, Hh = 270, Zn = 150;
  if (part === 'back') {
    if (id === 'studio') { const g = c.createRadialGradient(VW * .5, VH * .62, 60, VW * .5, VH * .62, VW * .7); g.addColorStop(0, '#3a3531'); g.addColorStop(.6, '#201d1a'); g.addColorStop(1, '#141210'); c.fillStyle = g; c.fillRect(0, 0, VW, VH); return; }
    c.fillStyle = R.ceil; c.fillRect(0, 0, VW, VH);
    poly([[-HW, 0, D], [HW, 0, D], [HW, Hh, D], [-HW, Hh, D]], R.wall);
    poly([[-HW, 0, Zn], [-HW, 0, D], [-HW, Hh, D], [-HW, Hh, Zn]], R.side); poly([[HW, 0, Zn], [HW, 0, D], [HW, Hh, D], [HW, Hh, Zn]], tone(R.side, .93));
    poly([[-HW, 0, Zn], [HW, 0, Zn], [HW, 0, D], [-HW, 0, D]], R.floor);
    if (R.plank) for (let x = -HW, i = 0; x < HW; x += R.plank, i++) { poly([[x, 0, Zn], [x + R.plank, 0, Zn], [x + R.plank, 0, D], [x, 0, D]], tone(R.floor, .9 + hash(i) * .2)); const seg = 120 + hash(i + 50) * 160; for (let z = Zn + hash(i + 9) * seg; z < D; z += seg) poly([[x, 0, z], [x + R.plank, 0, z], [x + R.plank, 0, z + 1.2], [x, 0, z + 1.2]], 'rgba(0,0,0,.18)'); }
    if (R.tile) { for (let x = -HW; x <= HW; x += R.tile) poly([[x, 0, Zn], [x + 1, 0, Zn], [x + 1, 0, D], [x, 0, D]], 'rgba(0,0,0,.16)'); for (let z = D; z > Zn; z -= R.tile) poly([[-HW, 0, z], [HW, 0, z], [HW, 0, z - 1.2], [-HW, 0, z - 1.2]], 'rgba(0,0,0,.16)'); }
    // licht dat over de vloer valt
    const a = P(0, 0, D), g = c.createLinearGradient(0, a[1], 0, VH); g.addColorStop(0, 'rgba(0,0,0,.22)'); g.addColorStop(.35, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(255,255,255,.06)'); c.fillStyle = g; c.fillRect(0, a[1], VW, VH - a[1]);
    box(-HW, HW, 0, 9, D - 2, D, id === 'lounge' ? '#25282a' : '#f6f4f0');
    return;
  }
  // meubels (worden over het kleed getekend)
  if (id === 'woonkamer') {
    poly([[-75, 125, D - 1], [75, 125, D - 1], [75, 225, D - 1], [-75, 225, D - 1]], '#2c2926'); poly([[-70, 130, D - 1.5], [70, 130, D - 1.5], [70, 220, D - 1.5], [-70, 220, D - 1.5]], '#efe9df');
    poly([[-40, 150, D - 2], [10, 150, D - 2], [10, 205, D - 2], [-40, 205, D - 2]], '#c9a98a'); poly([[-5, 140, D - 2.5], [45, 140, D - 2.5], [45, 185, D - 2.5], [-5, 185, D - 2.5]], 'rgba(96,110,104,.85)');
    shadow(-135, 135, 560, 665);
    box(-130, 130, 40, 88, 642, 668, '#8f8778'); box(-130, 130, 10, 42, 560, 665, '#9a9282');
    box(-106, -2, 42, 54, 563, 642, '#a69e8e'); box(2, 106, 42, 54, 563, 642, '#a69e8e');
    box(-130, -108, 10, 62, 560, 665, '#938b7b'); box(108, 130, 10, 62, 560, 665, '#938b7b');
    box(-90, -45, 54, 84, 630, 642, '#c7b9a3'); box(50, 92, 54, 82, 630, 642, '#6d7a72');
    shadow(165, 210, 592, 640, .22); box(168, 207, 46, 50, 595, 637, '#3b2f26'); box(184, 190, 0, 46, 613, 619, '#3b2f26');
    box(186, 188, 50, 95, 615, 617, '#b89b5e'); box(172, 202, 95, 122, 602, 632, '#f1ebdd');
    shadow(-235, -195, 600, 640, .22); box(-232, -196, 0, 42, 602, 638, '#d8d2c8');
    const p = P(-214, 105, 620), r = 1200 * 46 / p[2]; c.fillStyle = '#5c6b52'; [[0, 0, 1], [-.7, .3, .7], [.7, .2, .75], [-.2, -.8, .8], [.45, -.6, .6]].forEach(([dx, dy, s]) => { c.beginPath(); c.ellipse(p[0] + dx * r, p[1] + dy * r, r * s * .55, r * s, dx * .8, 0, 7); c.fill(); });
  } else if (id === 'slaapkamer') {
    box(-105, 105, 0, 125, 690, 698, '#8a7d6c');
    shadow(-95, 95, 478, 692); box(-92, 92, 8, 26, 482, 690, '#6f6355'); box(-90, 90, 26, 56, 480, 690, '#f2efe9');
    box(-80, -8, 56, 70, 640, 686, '#ffffff'); box(8, 80, 56, 70, 640, 686, '#ffffff');
    box(-92, 92, 54, 62, 478, 625, '#b9b0a2'); box(-92, 92, 62, 65, 600, 628, '#e9e4db');
    [-1, 1].forEach(s => { const x0 = s < 0 ? -158 : 112, x1 = x0 + 46; shadow(x0, x1, 648, 696, .2); box(x0, x1, 0, 46, 650, 694, '#7b6a58'); box(x0 + 19, x0 + 27, 46, 70, 668, 676, '#c9b27a'); box(x0 + 9, x0 + 37, 70, 92, 658, 686, '#f3eee2'); });
    poly([[150, 120, D - 1], [230, 120, D - 1], [230, 215, D - 1], [150, 215, D - 1]], '#f3f0ea'); poly([[156, 126, D - 1.5], [224, 126, D - 1.5], [224, 209, D - 1.5], [156, 209, D - 1.5]], '#b7c0b4');
  } else if (id === 'lounge') {
    const p = P(0, 165, D - 1), r = 1200 * 52 / p[2]; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fillStyle = '#b9955a'; c.fill(); c.beginPath(); c.arc(p[0], p[1], r * .93, 0, 7); c.fillStyle = '#6c7376'; c.fill();
    shadow(-90, 90, 655, 698, .3); box(-90, 90, 74, 80, 658, 696, '#1c1a18'); box(-86, -80, 0, 74, 662, 692, '#b9955a'); box(80, 86, 0, 74, 662, 692, '#b9955a');
    [-1, 1].forEach(s => { const x0 = s < 0 ? -245 : 160, x1 = x0 + 85, bx0 = s < 0 ? x0 : x1 - 18; shadow(x0, x1, 395, 485, .32); box(x0, x1, 38, 82, 468, 486, '#7a5a44'); box(x0, x1, 12, 40, 398, 486, '#8a6850'); box(bx0, bx0 + 18, 12, 62, 398, 486, '#7f5f49'); });
  }
}
export function presetThumb(id, w = 240) {
  const c = document.createElement('canvas'); c.width = w; c.height = w * VH / VW; const x = c.getContext('2d'); x.scale(w / VW, w / VW); drawPreset(x, id, 'back'); drawPreset(x, id, 'front'); return c.toDataURL('image/jpeg', .8);
}

export class RoomView {
  constructor(canvas, onChange) {
    this.cv = canvas; this.cx = canvas.getContext('2d'); this.onChange = onChange || (() => { });
    this.wp = document.createElement('canvas'); this.wx = this.wp.getContext('2d');
    this.mask = document.createElement('canvas'); this.mx = this.mask.getContext('2d');
    this.scene = { type: 'preset', id: 'woonkamer' }; this.rug = { x: 0, z: 400, rot: 0 };
    this.photo = { hor: .35, scale: 1, F: .8 }; this.free = null; this.onEnd = () => { }; this.shade = .12; this.tool = 'move'; this.brush = 40; this.handles = true; this.hasMask = false;
    this._bind();
  }
  setPreset(id) { this.free = null; this.wantFree = false; this.scene = { type: 'preset', id }; this.rug = { x: 0, z: 400, rot: 0 }; }
  setPhoto(img, id) { this.free = null; this.wantFree = true; this.scene = { type: 'photo', img, id }; this.rug = { x: 0, z: 330, rot: 0 }; this.photo = { hor: .35, scale: 1, F: .8 }; const s = 1024 / Math.max(img.width, img.height); this.mask.width = Math.round(img.width * s); this.mask.height = Math.round(img.height * s); this.hasMask = false; this.tool = 'move'; }
  loadMask(img) { this.mx.clearRect(0, 0, this.mask.width, this.mask.height); this.mx.drawImage(img, 0, 0, this.mask.width, this.mask.height); this.hasMask = true; }
  // alpha: Uint8-array (255 = staat vóór het kleed) van w × h pixels
  setMask(alpha, w, h) {
    const t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d'), d = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) d.data[i * 4 + 3] = alpha[i];
    x.putImageData(d, 0, 0); const m = this.mx; m.clearRect(0, 0, this.mask.width, this.mask.height); m.save(); m.filter = 'blur(1.2px)'; m.drawImage(t, 0, 0, this.mask.width, this.mask.height); m.restore(); this.hasMask = true;
  }
  clearMask() { this.mx.clearRect(0, 0, this.mask.width, this.mask.height); this.hasMask = false; }
  rect() { const W = this.cv.width, H = this.cv.height, p = this.scene.type === 'photo', iw = p ? this.scene.img.width : VW, ih = p ? this.scene.img.height : VH, r = Math.min(W / iw, H / ih); return { x: (W - iw * r) / 2, y: (H - ih * r) / 2, w: iw * r, h: ih * r, r }; }
  cam() { const R = this.rect(); return this.scene.type === 'photo' ? camera(R.w, R.h, { F: this.photo.F, hor: this.photo.hor, camH: 150 / this.photo.scale }) : camera(R.w, R.h, PCAM); }
  // Vrije plaatsing: vier hoekpunten (relatief t.o.v. de foto) in plaats van de berekende camera
  toFree() { if (!this.free && this.dim) { const R = this.rect(); this.free = this.quad(...this.dim).map(p => [(p[0] - R.x) / R.w, (p[1] - R.y) / R.h]); } }
  scaleFree(f) { if (!this.free) return; const cx = this.free.reduce((a, p) => a + p[0], 0) / 4, cy = this.free.reduce((a, p) => a + p[1], 0) / 4; this.free = this.free.map(p => [cx + (p[0] - cx) * f, cy + (p[1] - cy) * f]); }
  turnFree() { if (this.free) this.free = [this.free[3], this.free[0], this.free[1], this.free[2]]; }
  zoom(f) { if (this.free) this.scaleFree(f); else if (this.scene.type === 'photo') this.photo.scale = Math.max(.2, Math.min(4, this.photo.scale * f)); }
  quad(Wcm, Hcm, extra = 0) {
    if (this.free && this.scene.type === 'photo') { const R = this.rect(); return this.free.map(p => [R.x + p[0] * R.w, R.y + p[1] * R.h, 100]); }
    const cam = this.cam(), R = this.rect(), { x, z, rot } = this.rug, c = Math.cos(rot), s = Math.sin(rot), hw = Wcm / 2 + extra, hh = Hcm / 2 + extra;
    return [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].map(([lx, lz]) => { const p = cam.project(x + lx * c - lz * s, 0, z + lx * s + lz * c); return [R.x + p[0], R.y + p[1], p[2]]; });
  }
  draw(rug, Wcm, Hcm) {
    this.dim = [Wcm, Hcm]; const { cv, cx, wp, wx } = this, W = cv.width, H = cv.height, R = this.rect(), photo = this.scene.type === 'photo';
    // houd het kleed vóór de camera
    if (photo && this.wantFree && !this.free) { const bw = Math.max(.3, Math.min(.8, .5 * Math.sqrt(Wcm / Hcm))), tw = bw * .72; this.free = [[.5 - tw / 2, .64], [.5 + tw / 2, .64], [.5 + bw / 2, .9], [.5 - bw / 2, .9]]; }
    this.wantFree = false;
    const reach = Math.hypot(Wcm, Hcm) / 2; if (!this.free && this.rug.z - reach < 40) this.rug.z = reach + 40;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#141210'; cx.fillRect(0, 0, W, H);
    cx.save(); cx.beginPath(); cx.rect(R.x, R.y, R.w, R.h); cx.clip();
    if (photo) cx.drawImage(this.scene.img, R.x, R.y, R.w, R.h);
    else { cx.save(); cx.translate(R.x, R.y); cx.scale(R.r, R.r); drawPreset(cx, this.scene.id, 'back'); cx.restore(); }
    const Q = this.quad(Wcm, Hcm), f = homo(Q), N = 22, sw = rug.width, sh = rug.height;
    if (wp.width !== W || wp.height !== H) { wp.width = W; wp.height = H; } else wx.clearRect(0, 0, W, H);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const u0 = i / N, u1 = (i + 1) / N, v0 = j / N, v1 = (j + 1) / N, a = f(u0, v0), b = f(u1, v0), c2 = f(u1, v1), d = f(u0, v1);
      tri(wx, rug, [u0 * sw, v0 * sh], [u1 * sw, v0 * sh], [u1 * sw, v1 * sh], a, b, c2); tri(wx, rug, [u0 * sw, v0 * sh], [u1 * sw, v1 * sh], [u0 * sw, v1 * sh], a, c2, d);
    }
    if (photo) {
      if (this.shade > 0) {
        // schaduwen uit de foto vallen over het kleed
        const t = this._tmp || (this._tmp = document.createElement('canvas')); t.width = W; t.height = H; t.getContext('2d').drawImage(wp, 0, 0);
        wx.save(); wx.globalCompositeOperation = 'multiply'; wx.globalAlpha = this.shade; wx.filter = 'grayscale(1) brightness(1.25)'; wx.drawImage(this.scene.img, R.x, R.y, R.w, R.h); wx.restore();
        wx.save(); wx.globalCompositeOperation = 'destination-in'; wx.drawImage(t, 0, 0); wx.restore();
      }
      if (this.hasMask) { wx.save(); wx.globalCompositeOperation = 'destination-out'; wx.drawImage(this.mask, R.x, R.y, R.w, R.h); wx.restore(); }
    } else if (this.scene.id !== 'studio') { wx.save(); wx.globalCompositeOperation = 'source-atop'; wx.fillStyle = 'rgba(40,30,20,.08)'; wx.fillRect(0, 0, W, H); wx.restore(); }
    const k = R.w / 1600;
    cx.save(); cx.shadowColor = 'rgba(0,0,0,.45)'; cx.shadowBlur = 16 * k; cx.shadowOffsetY = 4 * k; cx.drawImage(wp, 0, 0); cx.restore();
    if (!photo) { cx.save(); cx.translate(R.x, R.y); cx.scale(R.r, R.r); drawPreset(cx, this.scene.id, 'front'); cx.restore(); }
    cx.restore();
    if (this.handles && this.tool === 'move') {
      const h = this.rotHandle(); cx.save(); cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.lineWidth = 1.5; cx.setLineDash([6, 5]); cx.beginPath(); Q.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.closePath(); cx.stroke(); cx.setLineDash([]);
      if (photo) { const d = Math.min(devicePixelRatio || 1, 2); Q.forEach(p => { cx.beginPath(); cx.arc(p[0], p[1], 9 * d, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.lineWidth = 2.5 * d; cx.strokeStyle = '#161412'; cx.stroke(); }); }
      if (h) { cx.beginPath(); cx.arc(h[0], h[1], 13, 0, 7); cx.fillStyle = '#fff'; cx.fill(); cx.strokeStyle = '#161412'; cx.lineWidth = 2; cx.beginPath(); cx.arc(h[0], h[1], 6, .6, 5.6); cx.stroke(); }
      cx.restore();
    }
    if (photo && this.tool !== 'move' && this.hasMask) { cx.save(); cx.globalAlpha = .35; cx.drawImage(this._tint(), R.x, R.y, R.w, R.h); cx.restore(); }
  }
  _tint() { const t = this._tc || (this._tc = document.createElement('canvas')); t.width = this.mask.width; t.height = this.mask.height; const x = t.getContext('2d'); x.drawImage(this.mask, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ff5a3c'; x.fillRect(0, 0, t.width, t.height); return t; }
  rotHandle() { if (!this.dim || this.free) return null; const cam = this.cam(), R = this.rect(), { x, z, rot } = this.rug, lz = -(this.dim[1] / 2 + 28), p = cam.project(x - lz * Math.sin(rot), 0, z + lz * Math.cos(rot)); return p[2] > 5 ? [R.x + p[0], R.y + p[1]] : null; }
  _pt(e) { const r = this.cv.getBoundingClientRect(), k = this.cv.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; }
  _floor(x, y) { const R = this.rect(); return this.cam().unproject(x - R.x, y - R.y); }
  _paint(x, y) { const R = this.rect(), s = this.mask.width / R.w, m = this.mx; m.save(); m.globalCompositeOperation = this.tool === 'erase' ? 'destination-out' : 'source-over'; m.fillStyle = '#000'; m.beginPath(); m.arc((x - R.x) * s, (y - R.y) * s, this.brush * s * (this.cv.width / this.cv.getBoundingClientRect().width), 0, 7); m.fill(); m.restore(); this.hasMask = true; }
  _bind() {
    const cv = this.cv; let drag = null;
    cv.addEventListener('pointerdown', e => {
      const [x, y] = this._pt(e);
      if (this.scene.type === 'photo' && this.tool !== 'move') { drag = { t: 'paint' }; this._paint(x, y); cv.setPointerCapture(e.pointerId); this.onChange(); return; }
      const h = this.rotHandle(), k = cv.width / cv.getBoundingClientRect().width, R = this.rect();
      const ci = this.scene.type === 'photo' && this.dim ? this.quad(...this.dim).findIndex(q => Math.hypot(q[0] - x, q[1] - y) < 26 * k) : -1;
      if (ci >= 0) { this.toFree(); drag = { t: 'corner', i: ci }; }
      else if (this.free) drag = { t: 'fmove', x, y, q: this.free.map(q => [...q]) };
      else if (h && Math.hypot(h[0] - x, h[1] - y) < 24 * k) drag = { t: 'rot' };
      else { const p = this._floor(x, y); if (!p) return; drag = { t: 'move', dx: this.rug.x - p[0], dz: this.rug.z - p[1] }; }
      cv.setPointerCapture(e.pointerId); e.preventDefault();
    });
    cv.addEventListener('pointermove', e => {
      if (!drag) return; const [x, y] = this._pt(e);
      if (drag.t === 'paint') this._paint(x, y);
      else if (drag.t === 'corner') { const R = this.rect(); this.free[drag.i] = [(x - R.x) / R.w, (y - R.y) / R.h]; }
      else if (drag.t === 'fmove') { const R = this.rect(), dx = (x - drag.x) / R.w, dy = (y - drag.y) / R.h; this.free = drag.q.map(q => [q[0] + dx, q[1] + dy]); }
      else { const p = this._floor(x, y); if (!p) return; if (drag.t === 'move') { this.rug.x = p[0] + drag.dx; this.rug.z = Math.min(2500, p[1] + drag.dz); } else this.rug.rot = Math.atan2(p[0] - this.rug.x, -(p[1] - this.rug.z)); }
      this.onChange();
    });
    const end = () => { if (drag) this.onEnd(); drag = null; };
    cv.addEventListener('wheel', e => { if (this.scene.type !== 'photo') return; e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.06 : 1 / 1.06); this.onChange(); clearTimeout(this._wt); this._wt = setTimeout(() => this.onEnd(), 400); }, { passive: false }); cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }
  snapshot(rug, Wcm, Hcm) { const h = this.handles, t = this.tool; this.handles = false; this.tool = 'move'; this.draw(rug, Wcm, Hcm); const R = this.rect(), c = document.createElement('canvas'); c.width = Math.round(R.w); c.height = Math.round(R.h); c.getContext('2d').drawImage(this.cv, -Math.round(R.x), -Math.round(R.y)); this.handles = h; this.tool = t; this.draw(rug, Wcm, Hcm); return c; }
}
