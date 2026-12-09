// Kleine UI-hulpjes
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const eur = v => '€ ' + Math.round(v).toLocaleString('nl-NL');
export const nl = (v, d = 1) => v.toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });

let toastT;
export function toast(msg) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}
export function modal(html, { wide } = {}) {
  const d = document.createElement('dialog'); d.className = 'modal' + (wide ? ' wide' : ''); d.innerHTML = html; document.body.append(d);
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.showModal(); return d;
}
export function confirmBox(text, ok = 'Verwijderen') {
  return new Promise(res => { const d = modal(`<div class="mbody"><p>${esc(text)}</p><div class="acts"><button class="btn ghost" data-close>Annuleren</button><button class="btn" id="okb">${esc(ok)}</button></div></div>`); let r = false; $('#okb', d).onclick = () => { r = true; d.close(); }; d.addEventListener('close', () => res(r)); });
}
// Leest een afbeelding in en verkleint die zodat hij in de browseropslag past
export function fileToDataUrl(file, maxPx = 1600, type) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => { const s = Math.min(1, maxPx / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * s); c.height = Math.round(i.height * s); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const png = type ? type === 'image/png' : /png|svg|webp/.test(file.type); res(c.toDataURL(png ? 'image/png' : 'image/jpeg', .9)); };
    i.onerror = () => rej(new Error('Dit bestand kan niet als afbeelding worden gelezen.')); i.src = u;
  });
}
export function download(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); }
export const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
