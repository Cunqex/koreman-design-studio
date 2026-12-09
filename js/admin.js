// Beheer (alleen admin): ontwerpen, kleurenpalet, instellingen, gebruikers en back-up
import { designs, library, settings, auth, hashPw, rooms, MATERIALS, exportAll, importAll, resetAll, resolveSrc } from './store.js';
import { extractColors, loadImage } from './engine.js';
import { validHex } from './color.js';
import { $, $$, esc, toast, modal, confirmBox, fileToDataUrl, download } from './ui.js';

const TABS = [['ontwerpen', 'Ontwerpen'], ['kleuren', 'Kleurenpalet'], ['ruimtes', 'Ruimtes'], ['instellingen', 'Prijzen & instellingen'], ['gebruikers', 'Gebruikers'], ['backup', 'Back-up']];

export function mountAdmin(root) {
  let tab = 'ontwerpen';
  root.innerHTML = `<div class="page admin"><div class="phead"><div><h1>Beheer</h1><p class="mute">Wijzigingen worden in deze browser bewaard. Met een database erachter gelden ze straks voor iedereen.</p></div></div>
    <nav class="tabs wide" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-tab="${k}">${n}</button>`).join('')}</nav><div id="abody"></div></div>`;
  const body = $('#abody');
  const V = {
    ontwerpen() {
      const list = designs.all(true);
      return `<div class="abar"><p class="mute">${list.length} ontwerpen, waarvan ${list.filter(d => d.hidden).length} verborgen</p><button class="btn" id="newd">Nieuw ontwerp</button></div>
      <div class="tablewrap"><table class="atab"><thead><tr><th></th><th>Naam</th><th>Collectie</th><th>Maat (cm)</th><th>Kleuren</th><th>Zichtbaar</th><th></th></tr></thead><tbody>${list.map(d => `<tr>
        <td><img class="tthumb" data-src="${esc(d.vorm)}" alt=""></td><td><b>${esc(d.name)}</b>${d.custom ? ' <em class="tag">eigen</em>' : ''}</td><td>${esc(d.collection)}</td><td>${d.cm[0]} × ${d.cm[1]}</td>
        <td><div class="dots">${d.zones.map(z => `<i style="background:${z.hex}" title="${esc(z.name)}"></i>`).join('')}</div></td>
        <td><label class="switch"><input type="checkbox" data-vis="${d.id}" ${d.hidden ? '' : 'checked'} aria-label="Zichtbaar voor gebruikers"><span></span></label></td>
        <td class="ract"><a class="link" href="#/studio/${d.id}">Open</a><button class="link" data-edit="${d.id}">Bewerken</button>${d.custom ? `<button class="link danger" data-deld="${d.id}">Verwijderen</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    },
    kleuren() {
      const lib = library.get();
      return `<div class="abar"><p class="mute">${lib.length} kleuren${library.isDefault() ? ' · voorbeeldpalet' : ''}</p><div class="acts"><label class="btn ghost">CSV importeren<input type="file" id="csv" accept=".csv,text/csv,text/plain" hidden></label><button class="btn ghost" id="csvx">CSV exporteren</button><button class="btn ghost" id="libreset">Voorbeeldpalet terugzetten</button></div></div>
      <form class="addrow" id="addc"><input name="code" placeholder="Code" required><input name="name" placeholder="Naam" required><input name="hex" type="color" value="#b7a58c" aria-label="Kleur"><input name="family" placeholder="Familie" list="fams" required><datalist id="fams">${[...new Set(lib.map(c => c.family))].map(f => `<option>${esc(f)}`).join('')}</datalist><button class="btn">Kleur toevoegen</button></form>
      <p class="note">CSV-indeling: code;naam;hex;familie — één kleur per regel. Importeren vervangt het hele palet.</p>
      <div class="libgrid">${lib.map((c, i) => `<div class="libc"><input type="color" value="${c.hex}" data-lhex="${i}" aria-label="Kleur ${esc(c.code)}"><span><b>${esc(c.code)}</b>${esc(c.name)}<em>${esc(c.family)} · ${c.hex.toUpperCase()}</em></span><button class="link danger" data-lrm="${i}" aria-label="Verwijder ${esc(c.code)}">×</button></div>`).join('')}</div>`;
    },
    ruimtes() {
      const list = rooms.list().filter(r => r.scope === 'all');
      return `<div class="abar"><p class="mute">Ruimtefoto's die elke gebruiker ziet naast de vier voorbeeldkamers.</p><label class="btn">Foto toevoegen<input type="file" id="roomf" accept="image/*" hidden></label></div>
      <div class="grid small">${list.map(r => `<article class="card"><div class="cimg photo"><img data-src="${r.src}" alt=""></div><h3>${esc(r.name)}</h3><button class="heart del" data-delr="${r.id}" aria-label="Verwijder">×</button></article>`).join('') || '<p class="empty">Nog geen gedeelde ruimtes. Voeg bijvoorbeeld foto\'s van de showroom toe.</p>'}</div>`;
    },
    instellingen() {
      const s = settings.get();
      return `<form class="setform" id="setf"><fieldset><legend>Prijsindicatie</legend>
        <label class="check"><input type="checkbox" name="showPrice" ${s.showPrice ? 'checked' : ''}> Prijsindicatie tonen aan gebruikers</label>
        <label class="check"><input type="checkbox" name="pricesAreDemo" ${s.pricesAreDemo ? 'checked' : ''}> Markeren als voorbeeldprijzen</label>
        <div class="f3">${Object.entries(MATERIALS).map(([k, m]) => `<label>${m.name} (€ per m²)<input type="number" name="p_${k}" min="0" step="5" value="${s.prices[k]}"></label>`).join('')}</div>
        <div class="f3"><label>Minimaal oppervlak (m²)<input type="number" name="minM2" min="0" step="0.5" value="${s.minM2}"></label><label>Carving (€ per m²)<input type="number" name="carvePerM2" min="0" step="5" value="${s.carvePerM2}"></label><label>Btw (%)<input type="number" name="vat" min="0" max="30" value="${s.vat}"></label></div>
        <p class="note">Hogere pool kost ${Math.round(s.pilePerMm * 1000) / 10}% per mm boven ${s.pileBase} mm; luspool telt voor ${Math.round(s.loopFactor * 100)}%.</p></fieldset>
        <fieldset><legend>Pool en levering</legend><div class="f3"><label>Laagste poolhoogte (mm)<input type="number" name="pileMin" min="2" max="20" value="${s.pileMin}"></label><label>Hoogste poolhoogte (mm)<input type="number" name="pileMax" min="6" max="60" value="${s.pileMax}"></label><label>Levertijd<input name="leadTime" value="${esc(s.leadTime)}"></label></div></fieldset>
        <fieldset><legend>Offerte</legend><label>E-mailadres voor offerteaanvragen<input type="email" name="quoteEmail" value="${esc(s.quoteEmail)}" placeholder="offerte@…"></label></fieldset>
        <button class="btn">Instellingen opslaan</button></form>`;
    },
    gebruikers() {
      const us = auth.users(), me = auth.current().email;
      return `<p class="note">Proefaccounts voor dit prototype. Wachtwoorden worden alleen als hash in deze browser bewaard, maar een login zonder server is geen echte beveiliging.</p>
      <div class="tablewrap"><table class="atab"><thead><tr><th>Naam</th><th>E-mail</th><th>Rol</th><th></th></tr></thead><tbody>${us.map((u, i) => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${u.role === 'admin' ? 'Admin' : 'Gebruiker'}</td><td class="ract">${u.email === me ? '<span class="mute">u bent dit</span>' : `<button class="link danger" data-delu="${i}">Verwijderen</button>`}</td></tr>`).join('')}</tbody></table></div>
      <form class="addrow" id="addu"><input name="name" placeholder="Naam" required><input name="email" type="email" placeholder="E-mail" required><input name="pw" type="password" placeholder="Wachtwoord" required autocomplete="new-password"><select name="role" aria-label="Rol"><option value="user">Gebruiker</option><option value="admin">Admin</option></select><button class="btn">Account toevoegen</button></form>`;
    },
    backup() {
      return `<div class="setform"><fieldset><legend>Back-up</legend><p class="mute">Alles wat u hier invoert (ontwerpen, kleuren, instellingen, accounts, opgeslagen ontwerpen) staat in deze browser. Download een back-up om het op een andere computer in te lezen.</p>
        <div class="acts"><button class="btn" id="bexp">Back-up downloaden</button><label class="btn ghost">Back-up inlezen<input type="file" id="bimp" accept="application/json,.json" hidden></label></div></fieldset>
        <fieldset><legend>Opnieuw beginnen</legend><p class="mute">Wist alle lokale gegevens en zet de demo-inhoud terug.</p><button class="btn ghost danger" id="breset">Alles wissen</button></fieldset></div>`;
    },
  };
  const draw = () => { $$('.tabs button', root).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); body.innerHTML = V[tab](); $$('img[data-src]', body).forEach(async im => { im.src = await resolveSrc(im.dataset.src) || ''; }); };

  function designForm(d) {
    const isNew = !d; let image = null, dataUrl = null, zones = d ? d.zones.map(z => ({ ...z })) : [];
    const dlg = modal(`<form class="mbody dform" id="df"><h3>${isNew ? 'Nieuw ontwerp' : 'Ontwerp bewerken'}</h3>
      ${isNew ? `<label class="filebox" id="fbox"><input type="file" id="dfile" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden><span>Kies een afbeelding van het ontwerp (png, jpg, webp of svg)</span><small>Bovenaanzicht, recht van boven. Een png met transparante achtergrond bepaalt ook de vorm.</small></label>` : ''}
      <div class="f2"><label>Naam<input name="name" required value="${esc(d?.name || '')}"></label><label>Collectie<input name="collection" required list="colls" value="${esc(d?.collection || 'Atelier')}"><datalist id="colls">${designs.collections().map(c => `<option>${esc(c)}`).join('')}</datalist></label></div>
      <div class="f2"><label>Breedte (cm)<input type="number" name="w" min="60" max="1200" required value="${d?.cm[0] || 200}"></label><label>Lengte (cm)<input type="number" name="h" min="60" max="1200" required value="${d?.cm[1] || 300}"></label></div>
      ${isNew ? `<div class="f2"><label>Aantal kleuren<select name="k">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Soort afbeelding<select name="kind"><option value="flat">Vlakke kleuren (tekening)</option><option value="photo">Foto of render met verloop</option></select></label></div>` : ''}
      <div><span class="lab">Kleurvlakken</span><div class="zedit" id="zedit"></div></div>
      <div class="acts"><button type="button" class="btn ghost" data-close>Annuleren</button><button class="btn">${isNew ? 'Ontwerp toevoegen' : 'Opslaan'}</button></div></form>`, { wide: true });
    const f = $('#df', dlg), zdraw = () => { $('#zedit', dlg).innerHTML = zones.length ? zones.map((z, i) => `<div class="zrow"><input type="color" value="${z.hex}" data-zh="${i}" aria-label="Kleur vlak ${i + 1}"><input value="${esc(z.name)}" data-zn="${i}" aria-label="Naam vlak ${i + 1}"></div>`).join('') : '<p class="mute">Kies eerst een afbeelding; de kleuren worden daarna automatisch herkend.</p>'; };
    const detect = () => { if (!image) return; zones = extractColors(image, +f.k.value).map((hex, i) => ({ hex, name: i ? 'Vlak ' + (i + 1) : 'Grond' })); zdraw(); };
    zdraw();
    f.addEventListener('change', async e => {
      const t = e.target;
      if (t.id === 'dfile' && t.files[0]) { try { dataUrl = await fileToDataUrl(t.files[0], 1400, 'image/png'); image = await loadImage(dataUrl); $('#fbox span', dlg).textContent = t.files[0].name; if (!f.name.value) f.name.value = t.files[0].name.replace(/\.[^.]+$/, ''); const r = image.height / image.width; f.h.value = Math.round(f.w.value * r); detect(); } catch (er) { toast(er.message); } }
      else if (t.name === 'k') detect(); else if (t.dataset.zh) zones[+t.dataset.zh].hex = t.value; else if (t.dataset.zn) zones[+t.dataset.zn].name = t.value;
    });
    f.onsubmit = async e => {
      e.preventDefault(); const cm = [+f.w.value, +f.h.value], meta = { name: f.name.value.trim(), collection: f.collection.value.trim(), cm, zones };
      if (isNew) {
        if (!image) return toast('Kies eerst een afbeelding.');
        const flat = f.kind.value === 'flat', c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(image, 0, 0, 8, 8); const px = x.getImageData(0, 0, 8, 8).data; let transparent = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 250) transparent = true;
        try { await designs.add({ ...meta, fit: 'stretch', rect: !transparent, soft: flat ? 60 : 300, flat }, dataUrl); toast('Ontwerp toegevoegd'); } catch { return toast('Opslaan mislukt: de browseropslag is vol.'); }
      } else { designs.update(d.id, meta); toast('Ontwerp opgeslagen'); }
      dlg.close(); draw();
    };
  }

  root.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.tab) { tab = d.tab; draw(); }
    else if (b.id === 'newd') designForm(null);
    else if (d.edit) designForm(designs.byId(d.edit));
    else if (d.deld) { if (await confirmBox('Dit ontwerp definitief verwijderen?')) { await designs.remove(d.deld); draw(); toast('Ontwerp verwijderd'); } }
    else if (d.lrm) { const l = library.get(); l.splice(+d.lrm, 1); library.set(l); draw(); }
    else if (b.id === 'libreset') { if (await confirmBox('Het voorbeeldpalet terugzetten? Uw eigen kleuren verdwijnen.', 'Terugzetten')) { library.reset(); draw(); } }
    else if (b.id === 'csvx') download('data:text/csv;charset=utf-8,' + encodeURIComponent(library.get().map(c => [c.code, c.name, c.hex, c.family].join(';')).join('\n')), 'koreman-kleurenpalet.csv');
    else if (d.delr) { if (await confirmBox('Deze ruimte verwijderen?')) { await rooms.remove(d.delr); draw(); } }
    else if (d.delu) { const u = auth.users(); u.splice(+d.delu, 1); auth.saveUsers(u); draw(); }
    else if (b.id === 'bexp') download(URL.createObjectURL(new Blob([await exportAll()], { type: 'application/json' })), `koreman-design-studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
    else if (b.id === 'breset') { if (await confirmBox('Alle lokale gegevens wissen? Dit kan niet ongedaan worden gemaakt.', 'Alles wissen')) { await resetAll(); location.hash = '/login'; location.reload(); } }
  });
  root.addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    if (d.vis) { designs.update(d.vis, { hidden: !t.checked }); draw(); }
    else if (d.lhex) { const l = library.get(); l[+d.lhex].hex = t.value; library.set(l); draw(); }
    else if (t.id === 'csv' && t.files[0]) {
      const rows = (await t.files[0].text()).split(/\r?\n/).map(r => r.split(/[;,\t]/).map(s => s.trim())).filter(r => r.length >= 3 && validHex(r[2].startsWith('#') ? r[2] : '#' + r[2]));
      if (!rows.length) return toast('Geen geldige regels gevonden. Verwacht: code;naam;hex;familie.');
      library.set(rows.map(r => ({ code: r[0], name: r[1], hex: (r[2].startsWith('#') ? r[2] : '#' + r[2]).toLowerCase(), family: r[3] || 'Overig' }))); draw(); toast(`${rows.length} kleuren ingelezen`);
    }
    else if (t.id === 'roomf' && t.files[0]) { try { await rooms.add(t.files[0].name.replace(/\.[^.]+$/, ''), await fileToDataUrl(t.files[0], 1800, 'image/jpeg'), 'all'); draw(); toast('Ruimte toegevoegd'); } catch (er) { toast(er.message); } }
    else if (t.id === 'bimp' && t.files[0]) { try { await importAll(await t.files[0].text()); toast('Back-up ingelezen'); draw(); } catch (er) { toast(er.message || 'Dit bestand kan niet worden ingelezen.'); } }
  });
  root.addEventListener('submit', async e => {
    const f = e.target; if (!['addc', 'addu', 'setf'].includes(f.id)) return; e.preventDefault(); const v = Object.fromEntries(new FormData(f));
    if (f.id === 'addc') { const l = library.get(); if (l.some(c => c.code.toLowerCase() === v.code.trim().toLowerCase())) return toast('Deze code bestaat al.'); library.set([{ code: v.code.trim(), name: v.name.trim(), hex: v.hex, family: v.family.trim() }, ...l]); draw(); toast('Kleur toegevoegd'); }
    else if (f.id === 'addu') { const u = auth.users(); if (u.some(x => x.email.toLowerCase() === v.email.toLowerCase())) return toast('Er bestaat al een account met dit e-mailadres.'); auth.saveUsers([...u, { name: v.name.trim(), email: v.email.trim(), hash: await hashPw(v.email, v.pw), role: v.role }]); draw(); toast('Account toegevoegd'); }
    else { const prices = {}; Object.keys(MATERIALS).forEach(k => prices[k] = +v['p_' + k] || 0); const pileMin = +v.pileMin, pileMax = Math.max(pileMin + 1, +v.pileMax); settings.set({ showPrice: !!v.showPrice, pricesAreDemo: !!v.pricesAreDemo, prices, minM2: +v.minM2, carvePerM2: +v.carvePerM2, vat: +v.vat, pileMin, pileMax, leadTime: v.leadTime, quoteEmail: v.quoteEmail }); draw(); toast('Instellingen opgeslagen'); }
  });
  draw();
  return () => { };
}
