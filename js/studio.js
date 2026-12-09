// De studio: kleuren, pool en materiaal, vorm en maat, ruimteweergave en overzicht
import { RugEngine, SHAPES, shapePath, loadImage } from './engine.js';
import { RoomView, PRESETS, presetThumb } from './room.js';
import { settings, library, MATERIALS, favs, saved, rooms, auth, resolveSrc, img as imgStore } from './store.js';
import { nearest, validHex, COLORWAYS, hex2rgb, lum } from './color.js';
import { $, $$, esc, eur, nl, toast, modal, fileToDataUrl, download, slug, confirmBox } from './ui.js';

const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
const SIZES = [[170, 240], [200, 300], [250, 350], [300, 400]];
const TABS = [['kleur', 'Kleuren'], ['pool', 'Pool & materiaal'], ['vorm', 'Vorm & maat'], ['ruimte', 'Ruimte'], ['overzicht', 'Overzicht']];
let thumbs = null, segP = null;

export async function mountStudio(root, design, code) {
  const S = settings.get(), lib = library.get(), eng = new RugEngine(), user = auth.current();
  const defZones = () => design.zones.map(z => ({ hex: z.hex, code: '', cname: 'Origineel', pile: 12, struct: 'cut', mat: 'wol' }));
  const cfg = { shape: 'orig', W: design.cm[0], H: design.cm[1], zones: defZones(), carve: { on: false, depth: 3 }, light: { angle: 225, relief: 1 } };
  if (code) try {
    const c = dec(code); if (c.z.length === design.zones.length) { Object.assign(cfg, { shape: c.s, W: c.W, H: c.H, carve: { on: !!c.cv[0], depth: c.cv[1] } }); cfg.zones = c.z.map(([hex, pile, struct, mat, cd, cn]) => ({ hex, pile, struct, mat, code: cd || '', cname: cn || 'Eigen kleur' })); }
  } catch { toast('De gedeelde link kon niet worden gelezen. Het origineel wordt getoond.'); }
  const st = { zone: 0, view: 'top', tab: 'kleur', undo: [], redo: [], zoom: 1, pan: [0, 0], fam: '', q: '', compare: false, sliding: false };
  const code_ = () => enc({ s: cfg.shape, W: cfg.W, H: cfg.H, cv: [cfg.carve.on ? 1 : 0, cfg.carve.depth], z: cfg.zones.map(z => [z.hex, z.pile, z.struct, z.mat, z.code, z.cname]) });

  root.innerHTML = `<div class="studio">
    <section class="stage" id="stage">
      <div class="sbar"><a class="pill" href="#/collectie">← Collectie</a>
        <div class="seg dark" role="group" aria-label="Weergave"><button data-view="top" aria-pressed="true">Bovenaanzicht</button><button data-view="room" aria-pressed="false">In de ruimte</button></div>
        <div class="tools"><button class="pill" id="undo" title="Ongedaan maken (Ctrl+Z)" aria-label="Ongedaan maken">↶</button><button class="pill" id="redo" title="Opnieuw" aria-label="Opnieuw">↷</button>
          <button class="pill" id="cmp" title="Houd ingedrukt om het origineel te zien">Origineel</button><button class="pill" id="zreset" hidden>100%</button><button class="pill" id="full" title="Volledig scherm" aria-label="Volledig scherm">⤢</button></div></div>
      <div class="cwrap" id="cwrap"><canvas id="top" aria-label="Bovenaanzicht van het tapijt"></canvas><canvas id="room" hidden aria-label="Tapijt in de ruimte"></canvas>
        <div class="busy" id="busy">Ontwerp laden…</div><div class="drop" id="drop">Laat de foto hier los</div></div>
      <p class="hint" id="hint"></p>
    </section>
    <aside class="panel">
      <div class="ptitle"><div><h1>${esc(design.name)}</h1><p id="sub"></p></div><button class="heart" id="fav" aria-label="Favoriet">♥</button></div>
      <nav class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-tab="${k}">${n}</button>`).join('')}</nav>
      <div class="tbody" id="tbody"></div>
      <div class="quote"><div id="pricebox"></div><div class="qbtn"><button class="btn ghost" id="save">Opslaan</button><button class="btn" id="quote">Offerte aanvragen</button></div></div>
    </aside></div>`;
  const top = $('#top'), tcx = top.getContext('2d'), roomCv = $('#room'), wrap = $('#cwrap');
  const room = new RoomView(roomCv, () => draw());
  room.onEnd = () => { saveCam(); if (room.tool !== 'move') saveMask(); else if (st.tab === 'ruimte') tab(); };
  let box = null, raf = 0, needRender = true, alive = true;

  /* ---------- renderen ---------- */
  function size() { const r = wrap.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); for (const c of [top, roomCv]) { c.width = Math.max(100, Math.round(r.width * d)); c.height = Math.max(100, Math.round(r.height * d)); } return d; }
  function drawTop() {
    const W = top.width, H = top.height, d = Math.min(devicePixelRatio || 1, 2), pad = Math.min(90 * d, W * .12), fit = Math.min((W - 2 * pad) / eng.w, (H - 2 * pad) / eng.h), s = fit * st.zoom, rw = eng.w * s, rh = eng.h * s;
    const x = W / 2 - rw / 2 + st.pan[0], y = H / 2 - rh / 2 + st.pan[1]; box = { x, y, w: rw, h: rh };
    tcx.clearRect(0, 0, W, H); tcx.imageSmoothingQuality = 'high';
    tcx.save(); tcx.shadowColor = 'rgba(0,0,0,.55)'; tcx.shadowBlur = 40 * d; tcx.shadowOffsetY = 16 * d; tcx.drawImage(eng.canvas, x, y, rw, rh); tcx.restore();
    if (st.zoom === 1) {
      tcx.save(); tcx.strokeStyle = 'rgba(235,228,218,.3)'; tcx.lineWidth = d; tcx.font = `300 ${13 * d}px Jost,sans-serif`; tcx.textAlign = 'center'; tcx.textBaseline = 'middle';
      const ty = y - 26 * d, tx = x + rw + 26 * d, lab = (t, X, Y) => { const w = tcx.measureText(t).width + 14 * d; tcx.fillStyle = '#1f1c19'; tcx.fillRect(X - w / 2, Y - 10 * d, w, 20 * d); tcx.fillStyle = '#c9bfb2'; tcx.fillText(t, X, Y); };
      tcx.beginPath(); tcx.moveTo(x, ty); tcx.lineTo(x + rw, ty); tcx.moveTo(x, ty - 5 * d); tcx.lineTo(x, ty + 5 * d); tcx.moveTo(x + rw, ty - 5 * d); tcx.lineTo(x + rw, ty + 5 * d);
      tcx.moveTo(tx, y); tcx.lineTo(tx, y + rh); tcx.moveTo(tx - 5 * d, y); tcx.lineTo(tx + 5 * d, y); tcx.moveTo(tx - 5 * d, y + rh); tcx.lineTo(tx + 5 * d, y + rh); tcx.stroke();
      lab(cfg.W + ' cm', x + rw / 2, ty); tcx.translate(tx, y + rh / 2); tcx.rotate(-Math.PI / 2); lab(cfg.H + ' cm', 0, 0); tcx.restore();
    }
  }
  function draw() { if (!eng.w) return; st.view === 'top' ? drawTop() : room.draw(eng.canvas, cfg.W, cfg.H); }
  function frame() {
    raf = 0; if (!alive || !eng.design) return;
    if (needRender) { needRender = false; const built = eng.build(cfg.shape, cfg.W, cfg.H); eng.render(st.compare ? { ...cfg, zones: defZones().map((z, i) => ({ ...z, pile: cfg.zones[i].pile })) } : cfg); if (built) info(); }
    draw();
  }
  const refresh = (render = true) => { if (render) needRender = true; if (!raf) raf = requestAnimationFrame(frame); };

  /* ---------- wijzigen met undo ---------- */
  const snap = () => JSON.stringify(cfg);
  const push = () => { st.undo.push(snap()); if (st.undo.length > 60) st.undo.shift(); st.redo = []; };
  const restore = s => { const o = JSON.parse(s); Object.assign(cfg, o); st.zone = Math.min(st.zone, cfg.zones.length - 1); };
  function change(fn, { keep } = {}) { if (!keep) push(); fn(); refresh(); info(); tab(); }
  const slideStart = () => { if (!st.sliding) { push(); st.sliding = true; } };
  const setColor = (hex, c) => change(() => { cfg.zones[st.zone] = { ...cfg.zones[st.zone], hex: hex.toLowerCase(), code: c ? c.code : '', cname: c ? c.name : 'Eigen kleur' }; });

  /* ---------- prijs en samenvatting ---------- */
  const area = () => eng.areaM2(cfg.W, cfg.H);
  function price() {
    const m2 = Math.max(S.minM2, area()); let pm = 0;
    cfg.zones.forEach((z, k) => { pm += (eng.areas[k] || 0) * (S.prices[z.mat] || 0) * (1 + S.pilePerMm * (z.pile - S.pileBase)) * (z.struct === 'loop' ? S.loopFactor : 1); });
    const sh = cfg.shape === 'orig' && design.rect ? 0 : (S.shapeSurcharge[cfg.shape] || 0);
    return Math.round((pm * m2 * (1 + sh) + (cfg.carve.on ? S.carvePerM2 * m2 : 0)) / 5) * 5;
  }
  const shapeName = () => SHAPES.find(s => s[0] === cfg.shape)[1];
  const changed = () => cfg.zones.some((z, i) => z.hex !== design.zones[i].hex.toLowerCase());
  function info() {
    if (!eng.areas) return;
    $('#sub').textContent = `${design.collection} · ${cfg.W} × ${cfg.H} cm · ${nl(area())} m²`;
    $('#pricebox').innerHTML = S.showPrice ? `<span class="qlab">Prijsindicatie${S.pricesAreDemo ? ' <em>voorbeeldprijzen</em>' : ''}</span><b>${eur(price())}</b><span class="qsub">excl. btw · levertijd ${esc(S.leadTime)}</span>` : `<span class="qlab">Prijs op aanvraag</span><span class="qsub">levertijd ${esc(S.leadTime)}</span>`;
    $('#undo').disabled = !st.undo.length; $('#redo').disabled = !st.redo.length; $('#fav').setAttribute('aria-pressed', favs.get().includes(design.id));
    $('#zreset').hidden = st.zoom === 1; $('#zreset').textContent = Math.round(st.zoom * 100) + '% ×';
    $('#hint').textContent = st.view === 'top' ? 'Klik op een kleurvlak in het kleed om het te kiezen · scroll om in te zoomen' : room.scene.type === 'photo' && room.tool !== 'move' ? 'Kleur de meubels in die vóór het kleed moeten staan' : room.scene.type === 'photo' ? 'Sleep de hoekpunten naar de vloer · sleep het kleed om te verschuiven · scroll voor grootte' : 'Sleep het kleed over de vloer · draai met de ronde greep';
  }
  const zoneLabel = (z, i) => z.code ? `${z.code} · ${z.cname}` : z.cname === 'Origineel' ? 'Origineel' : z.hex.toUpperCase();

  /* ---------- tabbladen ---------- */
  const zoneRow = (z, i) => `<button class="zone" data-zone="${i}" aria-pressed="${i === st.zone}"><i style="background:${z.hex}"></i><span><b>${esc(design.zones[i].name)}</b><em>${esc(zoneLabel(z, i))}</em></span><small>${Math.round((eng.areas?.[i] || 0) * 100)}%</small></button>`;
  const sw = (c, cur) => `<button class="sw" data-code="${esc(c.code)}" style="background:${c.hex}" title="${esc(c.code + ' · ' + c.name)}" aria-label="${esc(c.code + ' ' + c.name)}" aria-pressed="${c.hex.toLowerCase() === cur}"></button>`;
  const T = {
    kleur() {
      const z = cfg.zones[st.zone], fams = [...new Set(lib.map(c => c.family))], q = st.q.toLowerCase();
      const list = lib.filter(c => (!st.fam || c.family === st.fam) && (!q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)));
      return `<div class="sect"><h2>Kleurvlakken <button class="link" id="resetc" ${changed() ? '' : 'hidden'}>Terug naar origineel</button></h2><div class="zones">${cfg.zones.map(zoneRow).join('')}</div></div>
      <div class="sect"><h2>Kleurstellingen</h2><div class="ways">${COLORWAYS.map((w, i) => `<button data-way="${i}" title="${w.name}"><i style="background:linear-gradient(90deg,${w.cols.map((c, j) => `${c} ${j * 20}% ${j * 20 + 20}%`).join(',')})"></i>${w.name}</button>`).join('')}<button data-way="rnd"><i class="rnd">?</i>Verras me</button></div></div>
      <div class="sect"><h2>Kleur voor ‘${esc(design.zones[st.zone].name)}’</h2>
        <div class="simi"><span>Vergelijkbaar</span>${nearest(lib, z.hex, 8).map(c => sw(c, z.hex)).join('')}</div>
        <div class="filter"><input type="search" id="cq" placeholder="Zoek op code of naam" value="${esc(st.q)}" aria-label="Zoek kleur"><select id="cfam" aria-label="Kleurfamilie"><option value="">Alle families</option>${fams.map(f => `<option ${f === st.fam ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></div>
        <div class="pal" id="pal">${list.map(c => sw(c, z.hex)).join('') || '<p class="mute">Geen kleuren gevonden.</p>'}</div>
        <div class="own"><label>Eigen kleur <input type="color" id="own" value="${z.hex}"></label><input id="ownhex" value="${z.hex.toUpperCase()}" maxlength="7" aria-label="Hex-code" spellcheck="false"><button class="link" id="snap">Dichtstbijzijnde garenkleur</button></div>
        ${library.isDefault() ? '<p class="note">Het kleurenpalet is een voorbeeld. Het echte garenpalet voert de admin in onder Beheer.</p>' : ''}</div>`;
    },
    pool() {
      const mats = Object.entries(MATERIALS), same = k => cfg.zones.every(z => z[k] === cfg.zones[0][k]);
      return `<div class="sect"><h2>Alle vlakken tegelijk</h2><div class="allrow"><label>Poolhoogte<select id="allpile"><option value="">${same('pile') ? '' : 'Verschillend'}</option>${Array.from({ length: S.pileMax - S.pileMin + 1 }, (_, i) => S.pileMin + i).map(v => `<option ${same('pile') && cfg.zones[0].pile === v ? 'selected' : ''} value="${v}">${v} mm</option>`).join('')}</select></label>
        <label>Materiaal<select id="allmat"><option value="">${same('mat') ? '' : 'Verschillend'}</option>${mats.map(([k, m]) => `<option value="${k}" ${same('mat') && cfg.zones[0].mat === k ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label></div></div>
      <div class="sect"><h2>Per kleurvlak</h2>${cfg.zones.map((z, i) => `<div class="zcard ${i === st.zone ? 'on' : ''}" data-zc="${i}"><div class="zh"><i style="background:${z.hex}"></i><b>${esc(design.zones[i].name)}</b><output id="po${i}">${z.pile} mm</output></div>
        <input type="range" min="${S.pileMin}" max="${S.pileMax}" step="1" value="${z.pile}" data-pile="${i}" aria-label="Poolhoogte ${esc(design.zones[i].name)}">
        <div class="zr"><div class="seg sm"><button data-struct="${i}|cut" aria-pressed="${z.struct === 'cut'}">Gesneden pool</button><button data-struct="${i}|loop" aria-pressed="${z.struct === 'loop'}">Luspool</button></div>
        <select data-mat="${i}" aria-label="Materiaal ${esc(design.zones[i].name)}">${mats.map(([k, m]) => `<option value="${k}" ${z.mat === k ? 'selected' : ''}>${m.name}</option>`).join('')}</select></div><p class="mdesc">${esc(MATERIALS[z.mat].desc)}</p></div>`).join('')}</div>
      <div class="sect"><h2>Carving</h2><label class="check"><input type="checkbox" id="carve" ${cfg.carve.on ? 'checked' : ''}> Groef snijden tussen de kleurvlakken</label>
        <label class="sl ${cfg.carve.on ? '' : 'off'}">Diepte <output id="cdo">${cfg.carve.depth} mm</output><input type="range" id="cdepth" min="1" max="8" value="${cfg.carve.depth}" ${cfg.carve.on ? '' : 'disabled'}></label>
        ${design.flat ? '' : '<p class="note">Dit ontwerp is een foto. Carving en hoogteverschil tonen het scherpst bij ontwerpen met vlakke kleuren.</p>'}</div>
      <div class="sect"><h2>Weergave</h2><label class="sl">Reliëf <output id="rlo">${Math.round(cfg.light.relief * 100)}%</output><input type="range" id="relief" min="0" max="200" value="${cfg.light.relief * 100}"></label>
        <label class="sl">Lichtrichting <input type="range" id="angle" min="0" max="359" value="${cfg.light.angle}"></label></div>`;
    },
    vorm() {
      const sq = cfg.shape === 'rond' || cfg.shape === 'vierkant';
      return `<div class="sect"><h2>Vorm</h2><div class="shapes">${SHAPES.map(([k, n]) => `<button data-shape="${k}" aria-pressed="${cfg.shape === k}"><canvas width="60" height="60" data-sc="${k}"></canvas>${n}</button>`).join('')}</div></div>
      <div class="sect"><h2>Afmeting</h2><div class="size"><label>Breedte<input type="number" id="w" min="60" max="1200" step="5" value="${cfg.W}"></label><span>×</span><label>Lengte<input type="number" id="h" min="60" max="1200" step="5" value="${cfg.H}" ${sq ? 'disabled' : ''}></label><span>cm</span></div>
        <div class="chips">${SIZES.map(([a, b]) => `<button class="chip" data-size="${a}|${b}" aria-pressed="${cfg.W === a && cfg.H === b}">${a} × ${b}</button>`).join('')}<button class="chip" data-size="${design.cm[0]}|${design.cm[1]}">Standaard</button></div>
        <p class="note">Oppervlak ${nl(area())} m². Elke maat tussen 60 en 1200 cm is mogelijk${cfg.shape === 'orig' ? '; bij de originele vorm blijft de verhouding gelijk' : ''}.</p></div>`;
    },
    ruimte() {
      const mine = rooms.list(user.email), ph = room.scene.type === 'photo', cur = room.scene.id;
      if (!thumbs) thumbs = Object.fromEntries(PRESETS.map(p => [p.id, presetThumb(p.id)]));
      return `<div class="sect"><h2>Ruimte</h2><div class="rooms">${PRESETS.map(p => `<button data-preset="${p.id}" aria-pressed="${st.view === 'room' && !ph && cur === p.id}"><img src="${thumbs[p.id]}" alt="">${p.name}</button>`).join('')}
        ${mine.map(r => `<button data-myroom="${r.id}" aria-pressed="${st.view === 'room' && ph && cur === r.id}"><img data-src="${r.src}" alt="">${esc(r.name)}<span class="x" data-delroom="${r.id}" title="Verwijderen">×</span></button>`).join('')}
        <label class="upl"><input type="file" id="rfile" accept="image/*" hidden><span>+</span>Eigen foto</label></div>
        <p class="note">Upload een foto van uw eigen ruimte of sleep hem op het beeld. De foto blijft in deze browser.</p></div>
      ${st.view === 'room' ? `<div class="sect"><h2>Kleed plaatsen</h2>
        ${ph ? `<p class="note first">Sleep de vier witte hoekpunten naar de plek op de vloer waar de hoeken van het kleed moeten komen. Sleep het kleed zelf om het te verschuiven en scroll om het groter of kleiner te maken.</p>` : ''}
        ${room.free ? `<div class="acts"><button class="btn ghost" id="fsmall">Kleiner</button><button class="btn ghost" id="fbig">Groter</button><button class="btn ghost" id="fturn">Kwartslag draaien</button></div><button class="link" id="fauto">Plaatsen op schaal met camera-instellingen</button>` : `<label class="sl">Draaien <output id="roto">${Math.round(room.rug.rot * 180 / Math.PI)}°</output><input type="range" id="rot" min="-180" max="180" value="${Math.round(room.rug.rot * 180 / Math.PI)}"></label>`}
        ${ph ? `${room.free ? '' : `<label class="sl">Horizon (kijkhoogte)<input type="range" id="hor" min="5" max="60" value="${room.photo.hor * 100}"></label>
        <label class="sl">Schaal van het kleed<input type="range" id="scale" min="20" max="400" value="${room.photo.scale * 100}"></label>
        <label class="sl">Perspectief (lens)<input type="range" id="lens" min="45" max="160" value="${room.photo.F * 100}"></label>`}
        <label class="sl">Schaduw uit de foto<input type="range" id="shade" min="0" max="80" value="${room.shade * 100}"></label>
        <h2 class="sp">Meubels vóór het kleed</h2><button class="btn ghost wide" id="automask" ${st.segBusy ? 'disabled' : ''}>${st.segBusy ? 'Bezig met herkennen…' : 'Meubels automatisch herkennen'}</button>
        <p class="note">De herkenning draait in uw browser; de foto wordt nergens naartoe gestuurd. De eerste keer wordt een model van ongeveer 15 MB opgehaald. Werk het resultaat bij met Markeren en Gummen; het wordt bij de foto bewaard.</p><div class="seg sm three" style="margin-top:12px"><button data-tool="move" aria-pressed="${room.tool === 'move'}">Verplaatsen</button><button data-tool="brush" aria-pressed="${room.tool === 'brush'}">Markeren</button><button data-tool="erase" aria-pressed="${room.tool === 'erase'}">Gummen</button></div>
        <label class="sl">Kwastgrootte<input type="range" id="brush" min="8" max="120" value="${room.brush}"></label><button class="link" id="clrmask">Markering wissen</button>` : '<p class="note">In de voorbeeldkamers ligt het kleed op ware grootte. De ruimte is 6 meter breed.</p>'}
        <div class="acts"><button class="btn ghost" id="rreset">Reset positie</button><button class="btn ghost" id="rsave">Download afbeelding</button></div></div>` : ''}`;
    },
    overzicht() {
      const kg = (z, k) => (eng.areas[k] || 0) * area() * z.pile * .2;
      return `<div class="sect"><h2>Specificatie</h2><dl class="spec"><dt>Ontwerp</dt><dd>${esc(design.name)} · ${esc(design.collection)}</dd><dt>Vorm</dt><dd>${shapeName()}</dd><dt>Afmeting</dt><dd>${cfg.W} × ${cfg.H} cm (${nl(area())} m²)</dd><dt>Carving</dt><dd>${cfg.carve.on ? cfg.carve.depth + ' mm' : 'Geen'}</dd></dl>
        <table class="ztab"><thead><tr><th></th><th>Vlak</th><th>Kleur</th><th>Pool</th><th>Materiaal</th><th>Aandeel</th><th>Garen*</th></tr></thead><tbody>${cfg.zones.map((z, i) => `<tr><td><i style="background:${z.hex}"></i></td><td>${esc(design.zones[i].name)}</td><td>${esc(zoneLabel(z, i))}</td><td>${z.pile} mm ${z.struct === 'loop' ? 'lus' : 'gesneden'}</td><td>${MATERIALS[z.mat].name}</td><td>${Math.round(eng.areas[i] * 100)}%</td><td>${nl(kg(z, i))} kg</td></tr>`).join('')}</tbody></table>
        <p class="note">* Ruwe schatting van het poolgaren op basis van oppervlak en poolhoogte.</p></div>
      <div class="sect"><h2>Bewaren en delen</h2><div class="acts col"><button class="btn ghost" id="share">Deellink kopiëren</button><button class="btn ghost" id="png">Afbeelding downloaden</button><button class="btn ghost" id="sheet">Specificatieblad (print / pdf)</button></div>
        ${design.custom ? '<p class="note">Dit ontwerp is lokaal ingevoerd. Een deellink werkt daarom alleen in deze browser.</p>' : ''}</div>`;
    },
  };
  function tab() {
    $$('.tabs button', root).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === st.tab));
    const body = $('#tbody'), sc = body.scrollTop; body.innerHTML = T[st.tab](); body.scrollTop = sc;
    if (st.tab === 'vorm') { const ink = getComputedStyle(body).color; $$('[data-sc]', body).forEach(cn => { const c = cn.getContext('2d'), s = cn.dataset.sc, q = s === 'rond' || s === 'vierkant'; c.strokeStyle = ink; c.lineWidth = 2; if (s === 'orig') { c.setLineDash([4, 4]); c.stroke(shapePath('kiezel', 12, 6, 36, 48)); } else c.stroke(shapePath(s, q ? 10 : 15, q ? 10 : 5, q ? 40 : 30, q ? 40 : 50)); }); }
    if (st.tab === 'ruimte') $$('img[data-src]', body).forEach(async im => { im.src = await resolveSrc(im.dataset.src) || ''; });
  }
  function setView(v) { st.view = v; top.hidden = v !== 'top'; roomCv.hidden = v !== 'room'; $$('[data-view]', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v)); info(); refresh(false); if (st.tab === 'ruimte') tab(); }
  function setSize(w, h) {
    w = Math.max(60, Math.min(1200, Math.round(w) || cfg.W)); h = Math.max(60, Math.min(1200, Math.round(h) || cfg.H));
    if (cfg.shape === 'rond' || cfg.shape === 'vierkant') h = w;
    else if (cfg.shape === 'orig') { const r = design.cm[1] / design.cm[0]; if (w !== cfg.W) h = Math.round(w * r); else w = Math.round(h / r); }
    cfg.W = w; cfg.H = h;
  }
  async function openPhoto(dataUrl, id) { const im = await loadImage(dataUrl); if (!im) return toast('Deze foto kan niet worden geopend.'); room.setPhoto(im, id); const r = rooms.list().find(x => x.id === id); if (r?.cam) { const { free, shade, ...cam } = r.cam; Object.assign(room.photo, cam); if (free) room.free = free; if (shade != null) room.shade = shade; }
    try { const m = await imgStore.get('mask:' + id), mi = m && await loadImage(m); if (mi) room.loadMask(mi); } catch { } st.tab = 'ruimte'; setView('room'); tab(); }
  async function upload(file) {
    if (!file || !file.type.startsWith('image/')) return toast('Kies een afbeelding (jpg, png of webp).');
    try { const url = await fileToDataUrl(file, 1800, 'image/jpeg'), n = rooms.list(user.email).filter(r => r.scope === user.email).length + 1, id = await rooms.add('Mijn ruimte ' + n, url, user.email); await openPhoto(url, id); toast('Foto geplaatst. Sleep het kleed naar de juiste plek.'); }
    catch (e) { toast(e.message); }
  }
  const saveMask = () => { if (room.scene.type !== 'photo') return; const k = 'mask:' + room.scene.id; (room.hasMask ? imgStore.put(k, room.mask.toDataURL('image/png')) : imgStore.del(k)).catch(() => { }); };
  // Herkent de vloer met een segmentatiemodel in de browser; alles wat geen vloer is, komt vóór het kleed
  async function autoMask() {
    if (st.segBusy || room.scene.type !== 'photo') return; const sceneId = room.scene.id;
    st.segBusy = true; tab(); toast('Meubels herkennen… dit kan de eerste keer even duren.');
    try {
      segP = segP || import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js').then(m => m.pipeline('image-segmentation', 'Xenova/segformer-b0-finetuned-ade-512-512'));
      const seg = await segP, c = document.createElement('canvas'); c.width = room.mask.width; c.height = room.mask.height; c.getContext('2d').drawImage(room.scene.img, 0, 0, c.width, c.height);
      const out = await seg(c.toDataURL('image/jpeg', .9)), floors = out.filter(o => /floor|rug|carpet/i.test(o.label || ''));
      if (!alive || room.scene.id !== sceneId) return;
      if (!floors.length) throw new Error('nofloor');
      const w = floors[0].mask.width, h = floors[0].mask.height, a = new Uint8Array(w * h).fill(255); let n = 0;
      for (const f of floors) { const d = f.mask.data, ch = f.mask.channels || 1; for (let i = 0; i < w * h; i++) if (d[i * ch] > 127 && a[i]) { a[i] = 0; n++; } }
      if (n < w * h * .03) throw new Error('nofloor');
      room.setMask(a, w, h); saveMask(); refresh(false); toast('Meubels herkend. Werk het zo nodig bij met Markeren en Gummen.');
    } catch (e) {
      if (e.message !== 'nofloor') segP = null; console.warn(e);
      toast(e.message === 'nofloor' ? 'Er is geen vloer herkend in deze foto. Markeer de meubels met de kwast.' : 'Het herkenningsmodel kon niet worden geladen. Controleer de internetverbinding; in de preview is dit geblokkeerd.');
    } finally { st.segBusy = false; if (alive && st.tab === 'ruimte') tab(); }
  }
  const saveCam = () => { if (room.scene.type === 'photo') rooms.update(room.scene.id, { cam: { ...room.photo, free: room.free, shade: room.shade } }); };
  function picture() {
    if (st.view === 'room') return room.snapshot(eng.canvas, cfg.W, cfg.H);
    const pd = Math.round(Math.max(eng.w, eng.h) * .08), c = document.createElement('canvas'); c.width = eng.w + pd * 2; c.height = eng.h + pd * 2; const x = c.getContext('2d'); x.fillStyle = '#24211e'; x.fillRect(0, 0, c.width, c.height); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = pd * .4; x.shadowOffsetY = pd * .12; x.drawImage(eng.canvas, pd, pd); return c;
  }
  const thumb = () => { const p = picture(), s = 360 / Math.max(p.width, p.height), c = document.createElement('canvas'); c.width = p.width * s; c.height = p.height * s; c.getContext('2d').drawImage(p, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); };
  const summary = () => `${design.name} · ${shapeName().toLowerCase()} · ${cfg.W} × ${cfg.H} cm`;
  const specText = () => `${design.name} (${design.collection})\nVorm: ${shapeName()}\nAfmeting: ${cfg.W} × ${cfg.H} cm (${nl(area())} m²)\nCarving: ${cfg.carve.on ? cfg.carve.depth + ' mm' : 'geen'}\n` + cfg.zones.map((z, i) => `- ${design.zones[i].name}: ${zoneLabel(z, i)} (${z.hex.toUpperCase()}), ${z.pile} mm ${z.struct === 'loop' ? 'luspool' : 'gesneden pool'}, ${MATERIALS[z.mat].name}, ${Math.round(eng.areas[i] * 100)}%`).join('\n');
  const link = () => `${location.origin}${location.pathname}#/studio/${design.id}?c=${code_()}`;

  /* ---------- gebeurtenissen: paneel ---------- */
  const panel = $('.panel', root);
  panel.addEventListener('click', async e => {
    const t = e.target, b = t.closest('button, .x'); if (!b) return; const d = b.dataset;
    if (d.tab) { st.tab = d.tab; if (d.tab === 'ruimte' && st.view !== 'room') setView('room'); tab(); }
    else if (d.zone) { st.zone = +d.zone; tab(); }
    else if (d.code) setColor(lib.find(c => c.code === d.code).hex, lib.find(c => c.code === d.code));
    else if (d.way) change(() => {
      const order = cfg.zones.map((_, i) => i).sort((a, b2) => lum(hex2rgb(design.zones[b2].hex)) - lum(hex2rgb(design.zones[a].hex)));
      const cols = d.way === 'rnd' ? [...lib].sort(() => Math.random() - .5).slice(0, cfg.zones.length).sort((a, b2) => lum(hex2rgb(b2.hex)) - lum(hex2rgb(a.hex))) : null, w = cols ? null : COLORWAYS[+d.way].cols, K = cfg.zones.length;
      order.forEach((zi, r) => { const c = cols ? cols[r] : nearest(lib, w[K === 1 ? 2 : Math.round(r * (w.length - 1) / (K - 1))], 1)[0]; cfg.zones[zi] = { ...cfg.zones[zi], hex: c.hex.toLowerCase(), code: c.code, cname: c.name }; });
    });
    else if (b.id === 'resetc') change(() => cfg.zones.forEach((z, i) => Object.assign(z, { hex: design.zones[i].hex.toLowerCase(), code: '', cname: 'Origineel' })));
    else if (b.id === 'snap') { const c = nearest(lib, cfg.zones[st.zone].hex, 1)[0]; setColor(c.hex, c); }
    else if (d.struct) { const [i, s] = d.struct.split('|'); change(() => { cfg.zones[+i].struct = s; st.zone = +i; }); }
    else if (d.shape) change(() => { cfg.shape = d.shape; if (d.shape === 'orig') { cfg.W = design.cm[0]; cfg.H = design.cm[1]; } else if (d.shape === 'rond' || d.shape === 'vierkant') cfg.H = cfg.W; });
    else if (d.size) { const [w, h] = d.size.split('|').map(Number); change(() => { const std = w === design.cm[0] && h === design.cm[1]; if (cfg.shape === 'orig' && !std) cfg.shape = 'rect'; cfg.W = w; cfg.H = (cfg.shape === 'rond' || cfg.shape === 'vierkant') ? w : h; }); }
    else if (d.delroom) { e.stopPropagation(); if (await confirmBox('Deze ruimtefoto verwijderen?')) { await rooms.remove(d.delroom); if (room.scene.id === d.delroom) room.setPreset('woonkamer'); tab(); refresh(false); } }
    else if (d.preset) { room.setPreset(d.preset); setView('room'); tab(); }
    else if (d.myroom) { const r = rooms.list().find(x => x.id === d.myroom); openPhoto(await resolveSrc(r.src), r.id); }
    else if (d.tool) { room.tool = d.tool; roomCv.style.cursor = d.tool === 'move' ? 'grab' : 'crosshair'; tab(); info(); refresh(false); }
    else if (b.id === 'clrmask') { room.clearMask(); saveMask(); refresh(false); }
    else if (b.id === 'automask') autoMask();
    else if (b.id === 'rreset' || b.id === 'fauto') { room.free = null; room.wantFree = b.id === 'rreset' && room.scene.type === 'photo'; room.rug = { x: 0, z: room.scene.type === 'photo' ? 330 : 400, rot: 0 }; saveCam(); tab(); refresh(false); }
    else if (b.id === 'fsmall' || b.id === 'fbig') { room.scaleFree(b.id === 'fbig' ? 1.1 : 1 / 1.1); saveCam(); refresh(false); }
    else if (b.id === 'fturn') { room.turnFree(); saveCam(); refresh(false); }
    else if (b.id === 'rsave' || b.id === 'png') download(picture().toDataURL('image/jpeg', .92), `koreman-${slug(design.name)}.jpg`);
    else if (b.id === 'share') { try { await navigator.clipboard.writeText(link()); toast('Deellink gekopieerd'); } catch { modal(`<div class="mbody"><h3>Deellink</h3><textarea readonly rows="4">${esc(link())}</textarea><div class="acts"><button class="btn" data-close>Sluiten</button></div></div>`); } }
    else if (b.id === 'sheet') sheet();
    else if (b.id === 'fav') { favs.toggle(design.id); info(); }
    else if (b.id === 'save') {
      const dlg = modal(`<form class="mbody" method="dialog" id="sf"><h3>Ontwerp opslaan</h3><label>Naam<input name="n" required value="${esc(design.name)} – ${new Date().toLocaleDateString('nl-NL')}"></label><div class="acts"><button type="button" class="btn ghost" data-close>Annuleren</button><button class="btn">Opslaan</button></div></form>`);
      $('#sf', dlg).onsubmit = ev => { saved.add({ name: new FormData(ev.target).get('n'), designId: design.id, code: code_(), thumb: thumb(), summary: summary() }); toast('Opgeslagen in Mijn ontwerpen'); };
    }
    else if (b.id === 'quote') quote();
  });
  panel.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (d.pile) { slideStart(); cfg.zones[+d.pile].pile = +t.value; $('#po' + d.pile).textContent = t.value + ' mm'; refresh(); info(); }
    else if (t.id === 'cdepth') { slideStart(); cfg.carve.depth = +t.value; $('#cdo').textContent = t.value + ' mm'; refresh(); }
    else if (t.id === 'relief') { cfg.light.relief = t.value / 100; $('#rlo').textContent = t.value + '%'; refresh(); }
    else if (t.id === 'angle') { cfg.light.angle = +t.value; refresh(); }
    else if (t.id === 'own') { slideStart(); Object.assign(cfg.zones[st.zone], { hex: t.value.toLowerCase(), code: '', cname: 'Eigen kleur' }); $('#ownhex').value = t.value.toUpperCase(); refresh(); }
    else if (t.id === 'cq') { st.q = t.value; const z = cfg.zones[st.zone], q = st.q.toLowerCase(); $('#pal').innerHTML = lib.filter(c => (!st.fam || c.family === st.fam) && (!q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))).map(c => sw(c, z.hex)).join('') || '<p class="mute">Geen kleuren gevonden.</p>'; }
    else if (t.id === 'rot') { room.rug.rot = t.value * Math.PI / 180; $('#roto').textContent = t.value + '°'; refresh(false); }
    else if (t.id === 'hor') { room.photo.hor = t.value / 100; refresh(false); }
    else if (t.id === 'scale') { room.photo.scale = t.value / 100; refresh(false); }
    else if (t.id === 'lens') { room.photo.F = t.value / 100; refresh(false); }
    else if (t.id === 'shade') { room.shade = t.value / 100; refresh(false); }
    else if (t.id === 'brush') room.brush = +t.value;
  });
  panel.addEventListener('change', e => {
    const t = e.target, d = t.dataset; st.sliding = false;
    if (d.pile || t.id === 'cdepth' || t.id === 'own') { info(); tab(); }
    else if (d.mat) change(() => { cfg.zones[+d.mat].mat = t.value; });
    else if (t.id === 'allpile' && t.value) change(() => cfg.zones.forEach(z => z.pile = +t.value));
    else if (t.id === 'allmat' && t.value) change(() => cfg.zones.forEach(z => z.mat = t.value));
    else if (t.id === 'carve') change(() => { cfg.carve.on = t.checked; });
    else if (t.id === 'cfam') { st.fam = t.value; tab(); }
    else if (t.id === 'ownhex') { const v = t.value.trim().startsWith('#') ? t.value.trim() : '#' + t.value.trim(); validHex(v) ? setColor(v) : (toast('Vul een hex-code in, bijvoorbeeld #B7A58C.'), tab()); }
    else if (t.id === 'w' || t.id === 'h') change(() => setSize(t.id === 'w' ? +t.value : cfg.W, t.id === 'h' ? +t.value : cfg.H));
    else if (t.id === 'rfile') upload(t.files[0]);
    else if (['hor', 'scale', 'lens', 'shade'].includes(t.id)) saveCam();
  });

  /* ---------- gebeurtenissen: beeld ---------- */
  root.querySelector('.sbar').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
  const undo = () => { if (!st.undo.length) return; st.redo.push(snap()); restore(st.undo.pop()); refresh(); info(); tab(); };
  const redo = () => { if (!st.redo.length) return; st.undo.push(snap()); restore(st.redo.pop()); refresh(); info(); tab(); };
  $('#undo').onclick = undo; $('#redo').onclick = redo;
  $('#zreset').onclick = () => { st.zoom = 1; st.pan = [0, 0]; info(); refresh(false); };
  $('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : $('#stage').requestFullscreen?.();
  const cmp = $('#cmp'), cmpOn = v => { if (st.compare !== v) { st.compare = v; cmp.setAttribute('aria-pressed', v); refresh(); } };
  cmp.addEventListener('pointerdown', () => cmpOn(true)); ['pointerup', 'pointerleave', 'blur'].forEach(ev => cmp.addEventListener(ev, () => cmpOn(false)));
  cmp.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') cmpOn(true); }); cmp.addEventListener('keyup', () => cmpOn(false));
  const key = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); e.shiftKey ? redo() : undo(); } };
  addEventListener('keydown', key);
  let pd = null;
  top.addEventListener('pointerdown', e => { pd = { x: e.clientX, y: e.clientY, pan: [...st.pan], moved: false }; top.setPointerCapture(e.pointerId); });
  top.addEventListener('pointermove', e => { if (!pd) return; const dx = e.clientX - pd.x, dy = e.clientY - pd.y; if (Math.hypot(dx, dy) > 4) pd.moved = true; if (pd.moved && st.zoom > 1) { const k = top.width / top.getBoundingClientRect().width; st.pan = [pd.pan[0] + dx * k, pd.pan[1] + dy * k]; refresh(false); } });
  top.addEventListener('pointerup', e => {
    if (pd && !pd.moved && box) { const r = top.getBoundingClientRect(), k = top.width / r.width, z = eng.pick(((e.clientX - r.left) * k - box.x) / box.w, ((e.clientY - r.top) * k - box.y) / box.h); if (z >= 0) { st.zone = z; if (st.tab !== 'kleur' && st.tab !== 'pool') st.tab = 'kleur'; tab(); } }
    pd = null;
  });
  top.addEventListener('wheel', e => { e.preventDefault(); const r = top.getBoundingClientRect(), k = top.width / r.width, mx = (e.clientX - r.left) * k - top.width / 2, my = (e.clientY - r.top) * k - top.height / 2, z0 = st.zoom, z1 = Math.max(1, Math.min(6, z0 * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); st.pan = z1 === 1 ? [0, 0] : [mx - (mx - st.pan[0]) * z1 / z0, my - (my - st.pan[1]) * z1 / z0]; st.zoom = z1; info(); refresh(false); }, { passive: false });
  const stage = $('#stage');
  ['dragenter', 'dragover'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); $('#drop').classList.add('on'); }));
  ['dragleave', 'drop'].forEach(t => stage.addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || !stage.contains(e.relatedTarget)) $('#drop').classList.remove('on'); if (t === 'drop') upload(e.dataTransfer.files[0]); }));
  const ro = new ResizeObserver(() => { size(); refresh(false); }); ro.observe(wrap);

  /* ---------- offerte en specificatieblad ---------- */
  function quote() {
    const pr = price(), img = picture().toDataURL('image/jpeg', .85);
    const d = modal(`<div class="qd"><div class="qi"><img src="${img}" alt="Uw ontwerp"></div><form id="qf"><h3>Offerte aanvragen</h3><p class="mute">${esc(summary())}</p>
      ${S.showPrice ? `<div class="tot"><span>Indicatie excl. btw<br><small>incl. ${S.vat}% btw ${eur(pr * (1 + S.vat / 100))}</small></span><b>${eur(pr)}</b></div>` : ''}
      <div class="f2"><label>Naam *<input name="naam" required autocomplete="name" value="${esc(user.name)}"></label><label>Bedrijf<input name="bedrijf" autocomplete="organization"></label></div>
      <div class="f2"><label>E-mail *<input name="email" type="email" required autocomplete="email" value="${esc(user.email)}"></label><label>Telefoon<input name="tel" type="tel" autocomplete="tel"></label></div>
      <label>Opmerkingen<textarea name="opm" rows="2" placeholder="Bijvoorbeeld gewenste leverdatum of project"></textarea></label>
      <div class="acts"><button type="button" class="btn ghost" data-close>Annuleren</button><button class="btn">Aanvraag klaarzetten</button></div></form>
      <div class="done" id="qdone" hidden><h3>Uw aanvraag staat klaar</h3><p class="mute" id="qmsg"></p><div class="acts col"><a class="btn" id="qmail">Open in e-mail</a><button class="btn ghost" id="qcopy">Kopieer aanvraag</button><button class="btn ghost" data-close>Sluiten</button></div></div></div>`, { wide: true });
    $('#qf', d).onsubmit = e => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      const text = `Offerteaanvraag Koreman Design Studio\n\n${specText()}\n${S.showPrice ? `\nPrijsindicatie: ${eur(pr)} excl. btw${S.pricesAreDemo ? ' (voorbeeldprijs)' : ''}` : ''}\nLevertijd indicatie: ${S.leadTime}\nOntwerp openen: ${link()}\n\nNaam: ${f.naam}\nBedrijf: ${f.bedrijf || '-'}\nE-mail: ${f.email}\nTelefoon: ${f.tel || '-'}\nOpmerkingen: ${f.opm || '-'}`;
      $('#qf', d).hidden = true; $('#qdone', d).hidden = false;
      $('#qmsg', d).textContent = S.quoteEmail ? `Verstuur de aanvraag per e-mail naar ${S.quoteEmail}.` : 'Er is nog geen offerte-adres ingesteld (Beheer › Instellingen). Kopieer de aanvraag en verstuur hem zelf.';
      $('#qmail', d).hidden = !S.quoteEmail; $('#qmail', d).href = `mailto:${S.quoteEmail}?subject=${encodeURIComponent('Offerteaanvraag ' + design.name)}&body=${encodeURIComponent(text)}`;
      $('#qcopy', d).onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Aanvraag gekopieerd'); } catch { toast('Kopiëren lukt hier niet'); } };
    };
  }
  function sheet() {
    const flat = (() => { const v = st.view; st.view = 'top'; const p = picture().toDataURL('image/jpeg', .9); st.view = v; return p; })(), rm = st.view === 'room' ? room.snapshot(eng.canvas, cfg.W, cfg.H).toDataURL('image/jpeg', .9) : '';
    $('#print').innerHTML = `<div class="ph"><div><b>Koreman</b><span>Exclusive Carpets · Design Studio</span></div><div>Specificatieblad<br>${new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
      <h1>${esc(design.name)}</h1><p>${esc(design.collection)} · ${shapeName()} · ${cfg.W} × ${cfg.H} cm · ${nl(area())} m² · carving: ${cfg.carve.on ? cfg.carve.depth + ' mm' : 'geen'}</p>
      <div class="pimgs"><img src="${flat}">${rm ? `<img src="${rm}">` : ''}</div>
      <table><thead><tr><th></th><th>Vlak</th><th>Kleur</th><th>Hex</th><th>Poolhoogte</th><th>Structuur</th><th>Materiaal</th><th>Aandeel</th></tr></thead><tbody>${cfg.zones.map((z, i) => `<tr><td><i style="background:${z.hex}"></i></td><td>${esc(design.zones[i].name)}</td><td>${esc(zoneLabel(z, i))}</td><td>${z.hex.toUpperCase()}</td><td>${z.pile} mm</td><td>${z.struct === 'loop' ? 'Luspool' : 'Gesneden pool'}</td><td>${MATERIALS[z.mat].name}</td><td>${Math.round(eng.areas[i] * 100)}%</td></tr>`).join('')}</tbody></table>
      ${S.showPrice ? `<p class="pp">Prijsindicatie ${eur(price())} excl. btw${S.pricesAreDemo ? ' (voorbeeldprijs)' : ''} · levertijd ${esc(S.leadTime)}</p>` : ''}
      <p class="pf">Kleuren op scherm en papier wijken af van het echte garen. Vraag altijd een kleurstaal aan. Opgesteld door ${esc(user.name)}.</p>`;
    const ims = $$('#print img'); Promise.all(ims.map(i => i.decode().catch(() => { }))).then(() => window.print());
  }

  /* ---------- start ---------- */
  try { await eng.load(design); } catch (e) { $('#busy').textContent = e.message; return () => { }; }
  if (!alive) return () => { };
  size(); eng.build(cfg.shape, cfg.W, cfg.H); eng.render(cfg); needRender = false; $('#busy').remove(); info(); tab(); refresh(false);
  if (window.__kds !== undefined) window.__kds = { eng, cfg, room, st };
  return () => { alive = false; ro.disconnect(); removeEventListener('keydown', key); cancelAnimationFrame(raf); };
}
