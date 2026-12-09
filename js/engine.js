// Render-engine: verdeelt een ontwerp in kleurvlakken, kleurt die opnieuw in en berekent reliëf uit de poolhoogtes.
import { hex2rgb, rgb2hex, lum } from './color.js';
import { resolveSrc, MATERIALS } from './store.js';

export const SHAPES = [['orig', 'Origineel'], ['rect', 'Rechthoek'], ['vierkant', 'Vierkant'], ['rond', 'Rond'], ['ovaal', 'Ovaal'], ['afg', 'Afgerond'], ['organisch', 'Organisch'], ['kiezel', 'Kiezel']];
export const loadImage = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

function blob(R, off) { return R.map((r, i) => { const a = i / R.length * Math.PI * 2 + off; return [Math.cos(a) * r, Math.sin(a) * r]; }); }
const BL = { organisch: blob([1, .86, 1.04, .9, 1.02, .93, 1.07, .88, .98], .2), kiezel: blob([1.06, .84, .95, 1.1, .9, .97], .5) };
export function shapePath(id, x, y, w, h) {
  const P = new Path2D(), m = Math.min(w, h);
  if (id === 'afg') P.roundRect(x, y, w, h, m * .08);
  else if (id === 'rond' || id === 'ovaal') P.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (BL[id]) {
    const p = BL[id]; let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [u, v] of p) { a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); d = Math.max(d, v); }
    const q = p.map(([u, v]) => [x + (u - a) / (c - a) * w * .96 + w * .02, y + (v - b) / (d - b) * h * .96 + h * .02]), n = q.length;
    P.moveTo(...q[0]);
    for (let i = 0; i < n; i++) { const p0 = q[(i - 1 + n) % n], p1 = q[i], p2 = q[(i + 1) % n], p3 = q[(i + 2) % n]; P.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); }
    P.closePath();
  } else P.rect(x, y, w, h);
  return P;
}

function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(W, H, sc, seed) {
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const fy = y / sc, iy = Math.floor(fy); let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < W; x++) {
      const fx = x / sc, ix = Math.floor(fx); let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
      const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
      o[y * W + x] = a + (b - a) * tx + (c - a + (a - b + d - c) * tx) * ty;
    }
  }
  return o;
}
function boxBlur(src, dst, tmp, w, h, r) {
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += src[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { dst[y * w + x] = s / n; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
}

export class RugEngine {
  constructor() {
    this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d');
    this.base = document.createElement('canvas'); this.bctx = this.base.getContext('2d', { willReadFrequently: true });
    this.design = null; this.key = '';
  }
  async load(design) {
    if (this.design && this.design.id === design.id && this.design.vorm === design.vorm) { this.design = design; return; }
    const [vorm, tex] = await Promise.all([resolveSrc(design.vorm).then(loadImage), resolveSrc(design.tex).then(loadImage)]);
    if (!vorm || !tex) throw new Error('Afbeelding van het ontwerp kon niet geladen worden.');
    this.vorm = vorm; this.tex = tex; this.design = design; this.key = '';
    const m = document.createElement('canvas'); m.width = tex.width * 2; m.height = tex.height * 2; const c = m.getContext('2d');
    [[1, 1, 0, 0], [-1, 1, 2, 0], [1, -1, 0, 2], [-1, -1, 2, 2]].forEach(([sx, sy, a, b]) => { c.setTransform(sx, 0, 0, sy, a * tex.width, b * tex.height); c.drawImage(tex, 0, 0); });
    this.mir = m;
  }
  // Bouwt de basis voor vorm + maat en analyseert de kleurvlakken. Alleen opnieuw nodig bij ander ontwerp, vorm of maat.
  build(shape, Wcm, Hcm, maxPx = 1000) {
    const d = this.design, key = [d.id, shape, Wcm, Hcm, maxPx, d.zones.map(z => z.hex).join()].join('|');
    if (key === this.key) return false; this.key = key;
    const ppc = maxPx / Math.max(Wcm, Hcm), w = Math.max(8, Math.round(Wcm * ppc)), h = Math.max(8, Math.round(Hcm * ppc)), N = w * h;
    this.w = w; this.h = h; this.ppc = ppc;
    const b = this.base, c = this.bctx; b.width = w; b.height = h; this.canvas.width = w; this.canvas.height = h;
    c.clearRect(0, 0, w, h); c.save();
    if (shape === 'orig') c.drawImage(this.vorm, 0, 0, w, h);
    else {
      c.clip(shapePath(shape, 0, 0, w, h)); const t = this.tex;
      if (d.fit === 'tile' && d.texCm) { const s = d.texCm[0] * ppc / t.width, p = c.createPattern(this.mir, 'repeat'); p.setTransform(new DOMMatrix().translate(w / 2 - t.width * s / 2, h / 2 - t.height * s / 2).scale(s)); c.fillStyle = p; c.fillRect(0, 0, w, h); }
      else if (d.fit === 'stretch') c.drawImage(t, 0, 0, w, h);
      else { const r = Math.max(w / t.width, h / t.height); c.drawImage(t, w / 2 - t.width * r / 2, h / 2 - t.height * r / 2, t.width * r, t.height * r); }
    }
    c.restore();
    const px = c.getImageData(0, 0, w, h).data, K = d.zones.length, O = d.zones.map(z => hex2rgb(z.hex)), soft = d.soft || 300;
    const wt = new Uint8Array(K * N), res = new Int16Array(3 * N), alpha = new Uint8Array(N), top = new Uint8Array(N), edge = new Uint8Array(N), area = new Float64Array(K), dist = new Float32Array(K), ww = new Float32Array(K);
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      const a = px[j + 3]; alpha[i] = a; if (!a) continue;
      const r = px[j], g = px[j + 1], bl = px[j + 2]; let mn = 1e9;
      for (let k = 0; k < K; k++) { const o = O[k], x = r - o[0], y = g - o[1], z = bl - o[2]; dist[k] = x * x + y * y + z * z; if (dist[k] < mn) mn = dist[k]; }
      let ws = 0; for (let k = 0; k < K; k++) { ww[k] = Math.exp(-(dist[k] - mn) / soft); ws += ww[k]; }
      let br = 0, bg = 0, bb = 0, mx = 0, mk = 0;
      for (let k = 0; k < K; k++) { const q = ww[k] / ws; wt[k * N + i] = Math.round(q * 255); br += q * O[k][0]; bg += q * O[k][1]; bb += q * O[k][2]; area[k] += q * a; if (q > mx) { mx = q; mk = k; } }
      res[i * 3] = r - br; res[i * 3 + 1] = g - bg; res[i * 3 + 2] = bl - bb; top[i] = mk; edge[i] = Math.min(255, (1 - mx) * 510);
    }
    const tot = area.reduce((a, b) => a + b, 0) || 1;
    Object.assign(this, { N, K, wt, res, alpha, top, edge, areas: Array.from(area, a => a / tot), coverage: tot / 255 / N });
    const nk = w + 'x' + h; if (nk !== this.nk) { this.nk = nk; this.n1 = vnoise(w, h, 1.3, 1); this.n3 = vnoise(w, h, Math.max(30, w / 7), 4); this.hm = new Float32Array(N); this.hb = new Float32Array(N); this.hw = new Float32Array(N); this.tmp = new Float32Array(N); }
    return true;
  }
  // cfg: { zones:[{hex,pile,struct,mat}], carve:{on,depth}, light:{angle,relief} }
  render(cfg) {
    const { w, h, N, K, wt, res, alpha, edge, n1, n3, hm, hb, hw, tmp, ppc } = this, d = this.design;
    const out = this.ctx.createImageData(w, h), o = out.data;
    const Z = cfg.zones.map((z, k) => {
      const O = hex2rgb(d.zones[k].hex), T = hex2rgb(z.hex), chg = z.hex.toLowerCase() !== d.zones[k].hex.toLowerCase();
      return { T, chg: chg ? 1 : 0, S: chg ? Math.max(.5, Math.min(1.6, (lum(T) + .15) / (lum(O) + .15))) : 1, H: z.pile, sheen: (MATERIALS[z.mat] || MATERIALS.wol).sheen, loop: z.struct === 'loop' ? 1 : 0 };
    });
    const relief = cfg.light.relief, carve = cfg.carve.on ? cfg.carve.depth : 0;
    const flatH = Z.every(z => z.H === Z[0].H) && !carve;
    if (relief > 0) {
      for (let i = 0; i < N; i++) { if (!alpha[i]) { hm[i] = 0; continue; } let s = 0; for (let k = 0; k < K; k++) { const q = wt[k * N + i]; if (q) s += q * Z[k].H; } hm[i] = (s / 255 - carve * edge[i] / 255) * alpha[i] / 255; }
      boxBlur(hm, hb, tmp, w, h, Math.max(1, Math.round(ppc * .3))); boxBlur(hb, hw, tmp, w, h, Math.max(2, Math.round(ppc * 1.6)));
    }
    const ang = cfg.light.angle * Math.PI / 180, lx = Math.cos(ang), ly = Math.sin(ang), slopeK = ppc / 10 * .5 * .95 * relief;
    const fz = d.flat ? 1 : .3, period = Math.max(2, Math.round(ppc * .45));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, a = alpha[i]; if (!a) continue;
      let tr = 0, tg = 0, tb = 0, s = 0, cg = 0, sh = 0, lp = 0;
      for (let k = 0; k < K; k++) { const q = wt[k * N + i]; if (!q) continue; const z = Z[k]; tr += q * z.T[0]; tg += q * z.T[1]; tb += q * z.T[2]; s += q * z.S; cg += q * z.chg; sh += q * z.sheen; lp += q * z.loop; }
      tr /= 255; tg /= 255; tb /= 255; s /= 255; cg /= 255; sh /= 255; lp /= 255;
      const r0 = res[i * 3], r1 = res[i * 3 + 1], r2 = res[i * 3 + 2], rl = r0 * .299 + r1 * .587 + r2 * .114, m = .75 * cg;
      let k = 1;
      if (relief > 0) {
        const xm = x > 0 ? i - 1 : i, xp = x < w - 1 ? i + 1 : i, ym = y > 0 ? i - w : i, yp = y < h - 1 ? i + w : i;
        let sd = -((hb[xp] - hb[xm]) * lx + (hb[yp] - hb[ym]) * ly) * slopeK; sd = sd > .45 ? .45 : sd < -.45 ? -.45 : sd;
        let ao = (hw[i] - hb[i]) * .045 * relief; ao = ao > .3 ? .3 : ao < -.08 ? -.08 : ao;
        k = (1 + sd) * (1 - ao);
      }
      const fuzz = (.07 - .035 * lp) * fz; k *= 1 + fuzz * (n1[i] - .5) * 2;
      if (lp > .01) k *= 1 - .05 * lp * (.5 + .5 * Math.sin(y * 6.283 / period));
      const cl = n3[i] - .5, hl = sh * (.05 + .16 * (cl + .5));
      k *= 1 + sh * cl * .32;
      const con = 1 + sh * .12;
      let v;
      v = (tr + (r0 * (1 - m) + rl * m) * s) / 255; v = ((v - .5) * con + .5) * k; v = 1 - (1 - v) * (1 - hl * (.35 + .65 * v)); o[i * 4] = v * 255;
      v = (tg + (r1 * (1 - m) + rl * m) * s) / 255; v = ((v - .5) * con + .5) * k; v = 1 - (1 - v) * (1 - hl * (.35 + .65 * v)); o[i * 4 + 1] = v * 255;
      v = (tb + (r2 * (1 - m) + rl * m) * s) / 255; v = ((v - .5) * con + .5) * k; v = 1 - (1 - v) * (1 - hl * (.35 + .65 * v)); o[i * 4 + 2] = v * 255;
      o[i * 4 + 3] = a;
    }
    this.ctx.putImageData(out, 0, 0); this.flatH = flatH;
    return this.canvas;
  }
  // u,v in 0..1 → index van het kleurvlak, of -1 buiten het kleed
  pick(u, v) { const x = Math.floor(u * this.w), y = Math.floor(v * this.h); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1; const i = y * this.w + x; return this.alpha[i] > 40 ? this.top[i] : -1; }
  areaM2(Wcm, Hcm) { return Wcm * Hcm / 1e4 * this.coverage; }
}

// Haalt de k dominante kleuren uit een afbeelding (k-means) — voor het invoeren van nieuwe ontwerpen
export function extractColors(image, k) {
  const c = document.createElement('canvas'), s = Math.min(1, 160 / Math.max(image.width, image.height)); c.width = Math.max(1, Math.round(image.width * s)); c.height = Math.max(1, Math.round(image.height * s));
  const x = c.getContext('2d'); x.drawImage(image, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data, pts = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) pts.push([d[i], d[i + 1], d[i + 2]]);
  if (!pts.length) return ['#cccccc'];
  // start: verst-van-elkaar punten
  const cen = [pts[Math.floor(pts.length / 2)]];
  while (cen.length < k) { let best = null, bd = -1; for (let i = 0; i < pts.length; i += 3) { const p = pts[i]; let m = 1e9; for (const q of cen) m = Math.min(m, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2); if (m > bd) { bd = m; best = p; } } cen.push(best); }
  let cnt = [];
  for (let it = 0; it < 12; it++) {
    const sum = cen.map(() => [0, 0, 0, 0]);
    for (const p of pts) { let bi = 0, bd = 1e9; for (let j = 0; j < cen.length; j++) { const q = cen[j], dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < bd) { bd = dd; bi = j; } } const t = sum[bi]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++; }
    sum.forEach((t, j) => { if (t[3]) cen[j] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]]; }); cnt = sum.map(t => t[3]);
  }
  return cen.map((q, j) => ({ hex: rgb2hex(...q), n: cnt[j] })).filter(q => q.n > 0).sort((a, b) => b.n - a.n).map(q => q.hex);
}
