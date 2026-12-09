// Kleurhulpfuncties en het voorbeeld-garenpalet
export const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
export const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const lum = c => (c[0] * .299 + c[1] * .587 + c[2] * .114) / 255;
export const validHex = h => /^#[0-9a-f]{6}$/i.test(h || '');

export function hsl2hex(h, S, L) {
  S /= 100; L /= 100;
  const k = n => (n + h / 30) % 12, a = S * Math.min(L, 1 - L);
  const f = n => L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return rgb2hex(f(0) * 255, f(8) * 255, f(4) * 255);
}
export function rgb2lab([r, g, b]) {
  const f = v => { v /= 255; return v > .04045 ? Math.pow((v + .055) / 1.055, 2.4) : v / 12.92; };
  r = f(r); g = f(g); b = f(b);
  let x = (r * .4124 + g * .3576 + b * .1805) / .95047, y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  const t = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  x = t(x); y = t(y); z = t(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function deltaE(h1, h2) {
  const a = rgb2lab(hex2rgb(h1)), b = rgb2lab(hex2rgb(h2));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
export function nearest(lib, hex, n = 8, skipExact = false) {
  const L = rgb2lab(hex2rgb(hex));
  return lib.map(c => { const l = rgb2lab(hex2rgb(c.hex)); return { c, d: Math.hypot(L[0] - l[0], L[1] - l[1], L[2] - l[2]) }; })
    .filter(x => !skipExact || x.d > .5).sort((a, b) => a.d - b.d).slice(0, n).map(x => x.c);
}

// Voorbeeldpalet: 15 families × 12 tinten. Codes zijn fictief (K-101 …) tot het echte garenpalet is ingevoerd.
const FAM = [['Wit', 40, 8, 97, 80], ['Zand', 36, 28, 92, 45], ['Oker', 40, 58, 88, 32], ['Bruin', 24, 30, 82, 16], ['Terracotta', 14, 48, 84, 24],
  ['Rood', 356, 50, 84, 18], ['Roze', 345, 34, 92, 42], ['Paars', 285, 24, 88, 18], ['Blauw', 218, 32, 90, 14], ['Petrol', 192, 36, 88, 16],
  ['Groen', 145, 26, 88, 14], ['Olijf', 72, 30, 86, 18], ['Salie', 110, 16, 90, 32], ['Grijs', 30, 3, 95, 30], ['Antraciet', 220, 6, 46, 7]];
export function defaultLibrary() {
  const out = [];
  FAM.forEach(([fam, h, s, l1, l2], fi) => {
    for (let i = 0; i < 12; i++) {
      const L = l1 + (l2 - l1) * i / 11, sat = s * (.55 + .45 * Math.sin(Math.PI * (i + 1) / 13));
      out.push({ code: `K-${fi + 1}${String(i + 1).padStart(2, '0')}`, name: `${fam} ${i + 1}`, hex: hsl2hex(h, sat, L), family: fam });
    }
  });
  return out;
}

// Kleurstellingen: van licht naar donker; worden op helderheid aan de vlakken gekoppeld
export const COLORWAYS = [
  { name: 'Zand', cols: ['#efe8dc', '#d9c9b0', '#b79f80', '#8a7258', '#5b4a3a'] },
  { name: 'Steen', cols: ['#ecebe7', '#cfcdc6', '#a3a09a', '#6f6d69', '#3b3a38'] },
  { name: 'Nacht', cols: ['#d8dde6', '#9aa7bd', '#5d6f8e', '#34435f', '#1a2233'] },
  { name: 'Bos', cols: ['#e6e8dc', '#b9c2a6', '#869476', '#56664d', '#2e3a2c'] },
  { name: 'Terra', cols: ['#f1e3d6', '#e0b99a', '#c98862', '#9c5a3c', '#5e3222'] },
  { name: 'Petrol', cols: ['#e1ebea', '#a9c7c6', '#6a9b9c', '#3a6b70', '#1d3f45'] },
  { name: 'Roos', cols: ['#f4e7e4', '#e2c1bc', '#c79690', '#9a6862', '#5e3d3a'] },
  { name: 'Goud', cols: ['#f3ecd9', '#e0cd98', '#c4a659', '#8f7636', '#51421f'] },
];
