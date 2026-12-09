// Schil van de app: routering, inloggen, collectie en opgeslagen ontwerpen
import { auth, designs, favs, saved, resolveSrc } from './store.js';
import { $, $$, esc, toast, confirmBox } from './ui.js';
import { mountStudio } from './studio.js';
import { mountAdmin } from './admin.js';

const app = $('#app');
let cleanup = null;
const route = () => { const [path, q] = location.hash.slice(1).split('?'); return { parts: path.split('/').filter(Boolean), q: new URLSearchParams(q || '') }; };
export const go = h => { location.hash = h; };

function shell(active, body) {
  const u = auth.current();
  app.innerHTML = `<header class="top">
    <a class="brand" href="#/collectie"><b>Koreman</b><span>Design Studio</span></a>
    <nav aria-label="Hoofdmenu">
      <a href="#/collectie" ${active === 'collectie' ? 'aria-current="page"' : ''}>Collectie</a>
      <a href="#/mijn" ${active === 'mijn' ? 'aria-current="page"' : ''}>Mijn ontwerpen</a>
      ${u.role === 'admin' ? `<a href="#/beheer" ${active === 'beheer' ? 'aria-current="page"' : ''}>Beheer</a>` : ''}
    </nav>
    <div class="who"><span><b>${esc(u.name)}</b><em>${u.role === 'admin' ? 'Admin' : 'Gebruiker'}</em></span><button class="link" id="logout">Uitloggen</button></div>
  </header><main id="main" class="${active === 'studio' ? 'full' : ''}">${body}</main>`;
  $('#logout').onclick = () => { auth.logout(); go('/login'); };
  return $('#main');
}

async function setThumbs(root) { for (const im of $$('img[data-src]', root)) { im.src = await resolveSrc(im.dataset.src) || ''; im.removeAttribute('data-src'); } }

function login() {
  app.innerHTML = `<div class="login"><div class="lhero"><div><b>Koreman</b><span>Design Studio</span><p>Ontwerp uw tapijt. Kies kleuren, poolhoogtes, vorm en maat, en leg het direct in uw eigen ruimte.</p></div></div>
  <form class="lform" id="lf"><h1>Inloggen</h1>
    <label>E-mailadres<input name="email" type="email" required autocomplete="username"></label>
    <label>Wachtwoord<input name="pw" type="password" required autocomplete="current-password"></label>
    <p class="note" id="lset" hidden>Eerste keer op dit apparaat: het wachtwoord dat u nu invult (minimaal 8 tekens) wordt uw wachtwoord in deze browser.</p>
    <p class="err" id="lerr" hidden>Deze combinatie van e-mailadres en wachtwoord klopt niet.</p>
    <button class="btn">Inloggen</button>
    <div class="demo"><span>Demo-accounts</span>
      <button type="button" class="btn ghost" data-demo="admin@koreman.nl|admin">Verder als demo-admin</button>
      <button type="button" class="btn ghost" data-demo="gebruiker@koreman.nl|demo">Verder als demo-gebruiker</button>
      <p>Dit is een prototype: accounts en gegevens staan alleen in deze browser en zijn niet beveiligd.</p></div>
  </form></div>`;
  const done = u => { if (u) go('/collectie'); else $('#lerr').hidden = false; };
  $('#lf').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); done(await auth.login(f.get('email'), f.get('pw'))); };
  $('#lf').email.oninput = e => { const s = auth.needsSetup(e.target.value); $('#lset').hidden = !s; $('#lerr').hidden = true; };
  $$('[data-demo]').forEach(b => b.onclick = async () => { const [e, p] = b.dataset.demo.split('|'); done(await auth.login(e, p)); });
}

function catalogue() {
  const st = { q: '', col: '', fav: false };
  const m = shell('collectie', `<div class="page"><div class="phead"><div><h1>Collectie</h1><p class="mute" id="cnt"></p></div>
    <input type="search" id="q" placeholder="Zoek op naam" aria-label="Zoek ontwerp"></div>
    <div class="chips" id="cols"></div><div class="grid" id="grid"></div></div>`);
  const draw = () => {
    const f = favs.get(), cols = designs.collections();
    $('#cols').innerHTML = [['', 'Alles'], ...cols.map(c => [c, c])].map(([v, n]) => `<button class="chip" data-col="${esc(v)}" aria-pressed="${!st.fav && st.col === v}">${esc(n)}</button>`).join('') + `<button class="chip" data-fav aria-pressed="${st.fav}">♥ Favorieten (${f.length})</button>`;
    const list = designs.all().filter(d => (!st.q || d.name.toLowerCase().includes(st.q)) && (st.fav ? f.includes(d.id) : !st.col || d.collection === st.col));
    $('#cnt').textContent = `${list.length} ${list.length === 1 ? 'ontwerp' : 'ontwerpen'}`;
    $('#grid').innerHTML = list.length ? list.map(d => `<article class="card"><a href="#/studio/${d.id}" aria-label="Open ${esc(d.name)} in de studio"><div class="cimg"><img data-src="${esc(d.vorm)}" alt="" loading="lazy"></div>
      <h3>${esc(d.name)}</h3><p>${esc(d.collection)} · ${d.cm[0]} × ${d.cm[1]} cm</p><div class="dots">${d.zones.map(z => `<i style="background:${z.hex}"></i>`).join('')}<span>${d.zones.length} ${d.zones.length === 1 ? 'kleur' : 'kleuren'}</span></div></a>
      <button class="heart" data-heart="${d.id}" aria-pressed="${f.includes(d.id)}" aria-label="Favoriet">♥</button></article>`).join('') : `<p class="empty">${st.fav ? 'U heeft nog geen favorieten. Tik op het hartje bij een ontwerp.' : 'Geen ontwerpen gevonden.'}</p>`;
    setThumbs(m);
  };
  m.addEventListener('click', e => {
    const c = e.target.closest('[data-col]'), h = e.target.closest('[data-heart]');
    if (c) { st.col = c.dataset.col; st.fav = false; draw(); } else if (e.target.closest('[data-fav]')) { st.fav = !st.fav; draw(); } else if (h) { favs.toggle(h.dataset.heart); draw(); }
  });
  $('#q').oninput = e => { st.q = e.target.value.trim().toLowerCase(); draw(); };
  draw();
}

function mine() {
  const m = shell('mijn', `<div class="page"><div class="phead"><div><h1>Mijn ontwerpen</h1><p class="mute">Opgeslagen configuraties. Ze staan in deze browser.</p></div></div><div class="grid" id="grid"></div></div>`);
  const draw = () => {
    const list = saved.get();
    $('#grid').innerHTML = list.length ? list.map(s => `<article class="card"><a href="#/studio/${s.designId}?c=${encodeURIComponent(s.code)}"><div class="cimg"><img src="${s.thumb}" alt=""></div><h3>${esc(s.name)}</h3><p>${esc(s.summary)}</p><p class="mute">${new Date(s.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}</p></a>
      <button class="heart del" data-del="${s.id}" aria-label="Verwijder ${esc(s.name)}">×</button></article>`).join('') : '<p class="empty">Nog niets opgeslagen. Open een ontwerp in de studio en kies Opslaan.</p>';
  };
  m.addEventListener('click', async e => { const b = e.target.closest('[data-del]'); if (b && await confirmBox('Dit opgeslagen ontwerp verwijderen?')) { saved.remove(b.dataset.del); draw(); toast('Verwijderd'); } });
  draw();
}

async function render() {
  if (cleanup) { cleanup(); cleanup = null; }
  const { parts, q } = route(), u = auth.current();
  if (!u) { if (parts[0] !== 'login') { sessionStorage.setItem('kds:next', location.hash); return go('/login'); } return login(); }
  if (parts[0] === 'login') { const n = sessionStorage.getItem('kds:next'); sessionStorage.removeItem('kds:next'); return go(n && !n.includes('login') ? n.slice(1) : '/collectie'); }
  window.scrollTo(0, 0);
  if (parts[0] === 'studio' && parts[1]) {
    const d = designs.byId(parts[1]);
    if (!d || (d.hidden && u.role !== 'admin')) { shell('collectie', '<div class="page"><p class="empty">Dit ontwerp bestaat niet (meer). <a href="#/collectie">Terug naar de collectie</a></p></div>'); return; }
    cleanup = await mountStudio(shell('studio', ''), d, q.get('c'));
  } else if (parts[0] === 'mijn') mine();
  else if (parts[0] === 'beheer' && u.role === 'admin') cleanup = mountAdmin(shell('beheer', ''));
  else if (parts[0] === 'collectie') catalogue();
  else go('/collectie');
}
addEventListener('hashchange', render);
render();
