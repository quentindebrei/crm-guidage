/* ──────────────────────────────────────────────────────────────
   Interface : routeur, animations, fenêtres, toasts, récompenses, palette.
   ────────────────────────────────────────────────────────────── */
const VUES = {
  accueil: { titre: 'Tableau de bord', ic: 'accueil', rendu: () => vAccueil() },
  tunnel: { titre: 'Tunnel de vente', ic: 'tunnel', rendu: () => vTunnel(), apres: () => brancherKanban() },
  clients: { titre: 'Clients', ic: 'clients', rendu: () => vClients() },
  relances: { titre: 'Relances', ic: 'relances', rendu: () => vRelances() },
  bons: { titre: 'Bons cadeaux', ic: 'cadeau', rendu: () => vBons() },
  progression: { titre: 'Progression', ic: 'trophee', rendu: () => vProgression() },
  reglages: { titre: 'Réglages', ic: 'reglages', rendu: () => vReglages(), apres: () => brancherReglages() }
};
let vueCourante = null;
const dernierClic = { x: innerWidth / 2, y: innerHeight / 2 };
addEventListener('pointerdown', (e) => { dernierClic.x = e.clientX; dernierClic.y = e.clientY; }, { capture: true, passive: true });

function routeCourante() { const h = location.hash.replace('#', '').split('/')[0]; return VUES[h] ? h : 'accueil'; }
function afficher() {
  const r = routeCourante(); const vue = $('#vue');
  if (vueCourante && r !== vueCourante && !REDUIT) { vue.classList.add('sort'); setTimeout(() => monter(r, true), 170); }
  else monter(r, r !== vueCourante);
  fermerFeuille();
}
let reglagesEnCours = false;
function monter(r, entree) {
  reglagesEnCours = false;
  const vue = $('#vue'); const y = scrollY;
  vue.innerHTML = VUES[r].rendu();
  vue.classList.remove('sort');
  $('#titre').textContent = VUES[r].titre;
  document.title = VUES[r].titre + ' · CRM ' + ACTIVITES[ACTIVITE].entreprise;
  if (entree) {
    scrollTo(0, 0); vue.classList.remove('entre'); void vue.offsetWidth; vue.classList.add('entre');
    clearTimeout(vue._t); vue._t = setTimeout(() => vue.classList.remove('entre'), 1100);
    animer(vue, true);
  } else { animer(vue, false); scrollTo(0, y); }
  vueCourante = r; majNav(); VUES[r].apres?.();
}
/** Après chaque modification : la vue se met à jour sur place, sans rejouer l'entrée. Des réglages en cours de saisie ne sont pas effacés. */
function rafraichir() { if (vueCourante && !(vueCourante === 'reglages' && reglagesEnCours)) monter(vueCourante, false); majVolet(); majNav(); }

/* ── Jauges, barres et compteurs : animés à l'entrée, posés instantanément ensuite ── */
function anneau(p, centre, c = 'var(--halo)') {
  const r = 42, C = +(2 * Math.PI * r).toFixed(2);
  return `<div class="anneau" style="--c:${c}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="fond" cx="50" cy="50" r="${r}"/><circle class="val" cx="50" cy="50" r="${r}" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-c="${C}" data-ring="${clamp(p || 0, 0, 1)}"/></svg><div class="centre">${centre}</div></div>`;
}
const barre = (p, c) => `<div class="barre-prog"${c ? ` style="--c:${c}"` : ''}><i data-sx="${clamp(p || 0, 0, 1)}"></i></div>`;
function poser(el) {
  if (el.dataset.ring != null) el.style.strokeDashoffset = (+el.dataset.c * (1 - +el.dataset.ring)).toFixed(2);
  if (el.dataset.sx != null) el.style.transform = `scaleX(${el.dataset.sx})`;
  if (el.dataset.sy != null) el.style.transform = `scaleY(${el.dataset.sy})`;
}
function animer(root, progressif) {
  const els = $$('[data-ring],[data-sx],[data-sy]', root);
  if (!progressif || REDUIT) {
    els.forEach((el) => { el.style.transition = 'none'; poser(el); });
    void root.offsetWidth; els.forEach((el) => { el.style.transition = ''; });
    $$('[data-compte]', root).forEach((el) => { el.textContent = formatCompte(+el.dataset.compte, el.dataset.format); });
    return;
  }
  requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((el, k) => { el.style.transitionDelay = Math.min(k * 40, 400) + 'ms'; poser(el); })));
  $$('[data-compte]', root).forEach((el) => compter(el));
}
function formatCompte(v, f) { return f === 'euro' ? euros(v) : f === 'pc' ? Math.round(v) + ' %' : nombre(v); }
function compter(el) {
  const fin = +el.dataset.compte, f = el.dataset.format, t0 = performance.now(), d = 1100;
  const pas = (t) => { const k = clamp((t - t0) / d, 0, 1); const e = 1 - Math.pow(1 - k, 3); el.textContent = formatCompte(fin * e, f); if (k < 1) requestAnimationFrame(pas); };
  requestAnimationFrame(pas);
}
const compte = (v, f = '') => `<span data-compte="${v}" data-format="${f}">${formatCompte(v, f)}</span>`;

/* ── Navigation ── */
function compteurs() {
  const auj = AUJ();
  return {
    relances: S.taches.filter((t) => !t.faite && t.echeance <= auj).length,
    tunnel: S.opps.filter((o) => o.etape === 'demande').length
  };
}
function majNav() {
  const r = vueCourante; const n = compteurs();
  $$('[data-route]').forEach((a) => { if (a.dataset.route === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $$('[data-pastille]').forEach((p) => { const v = n[p.dataset.pastille] || 0; p.textContent = v; p.hidden = !v; });
  const a = $('.nav a[aria-current]'); const cur = $('.nav-curseur');
  if (a && cur) { const prem = !cur.style.transform; if (prem) cur.style.transition = 'none'; cur.style.transform = `translateY(${a.offsetTop}px)`; cur.style.height = a.offsetHeight + 'px'; if (prem) { void cur.offsetWidth; cur.style.transition = ''; } }
  const tabs = $$('.tabbar > [data-tab]'); const tc = $('.tab-curseur');
  let k = tabs.findIndex((t) => t.dataset.route === r); if (k < 0) k = tabs.length - 1;
  if (tc) { tc.style.width = `calc((100% - 12px) / ${tabs.length})`; tc.style.transform = `translateX(${k * 100}%)`; }
  const plus = $('.tabbar [data-tab="plus"]'); if (plus) plus.toggleAttribute('aria-current', !['accueil', 'tunnel', 'clients', 'relances'].includes(r));
  const nv = niveauDe(xpTotal()); const sr = serie();
  const mini = $('#niveau-mini');
  if (mini) mini.innerHTML = anneau(nv.p, `<span style="font-size:.8rem">${nv.i + 1}</span>`, 'var(--ambre)') + `<div><b>${esc(nv.nom)}</b><small>${nombre(nv.xp)} XP</small></div><span class="serie-mini" title="Série de jours actifs">${I('serie')}${sr.n}</span>`;
  if (mini) animer(mini, false);
}
function ouvrirFeuille() { $('.feuille-plus').classList.add('ouvert'); }
function fermerFeuille() { $('.feuille-plus')?.classList.remove('ouvert'); }

/* ── Boutons magnétiques (souris uniquement) ── */
let btnAimante = null;
function relacher(b) { b.style.setProperty('--tx', '0px'); b.style.setProperty('--ty', '0px'); b.classList.remove('aimante'); }
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || REDUIT) return;
  const b = e.target.closest?.('.btn');
  if (btnAimante && btnAimante !== b) relacher(btnAimante);
  btnAimante = b; if (!b) return;
  const r = b.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
  b.style.setProperty('--mx', x + 'px'); b.style.setProperty('--my', y + 'px');
  b.style.setProperty('--tx', ((x - r.width / 2) * 0.16).toFixed(1) + 'px'); b.style.setProperty('--ty', ((y - r.height / 2) * 0.22).toFixed(1) + 'px');
  b.classList.add('aimante');
}, { passive: true });
document.addEventListener('pointerleave', () => { if (btnAimante) relacher(btnAimante); btnAimante = null; });

/* ── Fenêtres (modales) : elles naissent du bouton cliqué ── */
const pileFenetres = [];
function verrou() { document.documentElement.style.overflow = pileFenetres.length || $('.volet.ouvert') ? 'hidden' : ''; }
function fenetre(html, { large = false, init, quandFerme } = {}) {
  const fond = document.createElement('div'); fond.className = 'fenetre-fond';
  fond.innerHTML = `<div class="fenetre${large ? ' fenetre--large' : ''}" role="dialog" aria-modal="true">${html}<button type="button" class="btn btn--verre btn--icone fermer" data-fermer aria-label="Fermer">${I('fermer')}</button></div>`;
  const retour = document.activeElement;
  document.body.append(fond); const f = fond.firstElementChild;
  const r = f.getBoundingClientRect();
  f.style.setProperty('--ox', clamp(dernierClic.x - r.left, 0, r.width) + 'px'); f.style.setProperty('--oy', clamp(dernierClic.y - r.top, 0, r.height) + 'px');
  requestAnimationFrame(() => fond.classList.add('ouvert'));
  let ferme = false;
  const fermer = () => {
    if (ferme) return; ferme = true;
    fond.classList.remove('ouvert'); const i = pileFenetres.indexOf(fermer); if (i >= 0) pileFenetres.splice(i, 1);
    setTimeout(() => { fond.remove(); verrou(); }, 360); retour?.focus?.({ preventScroll: true }); quandFerme?.();
  };
  fond.addEventListener('click', (e) => { if (e.target === fond || e.target.closest('[data-fermer]')) fermer(); });
  pileFenetres.push(fermer); verrou();
  init?.(f, fermer);
  setTimeout(() => { const c = f.querySelector('[autofocus], input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea'); if (c && matchMedia('(pointer:fine)').matches) c.focus({ preventScroll: true }); }, 80);
  return { el: f, fermer };
}
function confirmer({ titre, texte, ok = 'Confirmer', danger = false }) {
  return new Promise((res) => {
    let rep = false;
    fenetre(`<span class="sur-titre">Confirmation</span><h2>${titre}</h2><p style="color:var(--texte-2);font-size:.9rem">${texte}</p>
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button type="button" class="btn ${danger ? 'btn--danger' : 'btn--plein'}" data-ok><span>${ok}</span></button></div>`,
    { init: (f, fe) => f.querySelector('[data-ok]').addEventListener('click', () => { rep = true; fe(); }), quandFerme: () => res(rep) });
  });
}

/* ── Toasts ── */
function toast(titre, { sous = '', ic = 'coche', or = false, action = null, duree = 4500 } = {}) { // action : une, ou une liste
  const actions = [action].flat().filter(Boolean);
  const t = document.createElement('div'); t.className = 'toast' + (or ? ' or' : ''); t.setAttribute('role', 'status');
  t.innerHTML = `<span class="ic">${I(ic)}</span><div><b>${esc(titre)}</b>${sous ? `<small>${esc(sous)}</small>` : ''}</div>${actions.length ? `<span class="toast-actions">${actions.map((a) => `<button type="button">${esc(a.lib)}</button>`).join('')}</span>` : ''}`;
  const zone = $('.toasts'); zone.append(t);
  while (zone.children.length > 3) zone.firstElementChild.remove();
  const partir = () => { t.classList.add('sort'); setTimeout(() => t.remove(), 400); };
  $$('button', t).forEach((b, i) => b.addEventListener('click', () => { actions[i].fn(); partir(); }));
  setTimeout(partir, duree);
}
/** Toute modification passe par ici : sauvegarde, mise à jour de l'écran, annulation possible, récompenses. */
function modifier(libelle, fn, { sous = '', annulable = true, ic = 'coche', silencieux = false } = {}) {
  const avant = JSON.stringify(S);
  const r = fn();
  sauver(); rafraichir();
  if (!silencieux) toast(libelle, { sous, ic, action: annulable ? { lib: 'Annuler', fn: () => { S = JSON.parse(avant); sauver(); rafraichir(); toast('Modification annulée', { ic: 'annuler', duree: 2200 }); } } : null });
  setTimeout(recompenses, 350);
  return r;
}
function xpVol(n, x = dernierClic.x, y = dernierClic.y) {
  if (!n) return; const e = document.createElement('div'); e.className = 'xp-vol'; e.textContent = '+' + n + ' XP';
  e.style.left = x + 'px'; e.style.top = y - 10 + 'px'; document.body.append(e); setTimeout(() => e.remove(), 1200);
}
function eclats(x = innerWidth / 2, y = innerHeight / 2) {
  if (REDUIT) return;
  const cs = ['#E9B872', '#C3D8C7', '#F3F5F1', '#87A28C'];
  for (let k = 0; k < 26; k++) {
    const e = document.createElement('i'); e.className = 'eclat'; const a = (Math.PI * 2 * k) / 26 + Math.random() * 0.4, d = 70 + Math.random() * 110;
    e.style.cssText = `left:${x}px;top:${y}px;background:${cs[k % 4]};--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 30).toFixed(0)}px;--r:${(Math.random() * 540).toFixed(0)}deg`;
    document.body.append(e); setTimeout(() => e.remove(), 1100);
  }
}
function recompenses() {
  const gagnes = badges().filter((b) => b.gagne);
  const nouveaux = gagnes.filter((b) => !S.meta.badges.includes(b.id));
  const nv = niveauDe(xpTotal());
  let fete = false;
  for (const b of nouveaux) { S.meta.badges.push(b.id); toast('Badge débloqué : ' + b.nom, { sous: b.desc, ic: b.ic, or: true, duree: 6000 }); fete = true; }
  if (nv.i > S.meta.niveau) { S.meta.niveau = nv.i; toast('Niveau ' + (nv.i + 1) + ' : ' + nv.nom, { sous: 'Continuez comme ça, la rivière vous appartient.', ic: 'trophee', or: true, duree: 6000 }); fete = true; }
  if (fete) { eclats(innerWidth - 200, innerHeight - 120); sauver(); majNav(); }
}

/* ── Palette de recherche (⌘K ou /) ── */
function ouvrirPalette() {
  if ($('.palette')) return;
  const p = document.createElement('div'); p.className = 'palette';
  p.innerHTML = `<div class="palette-boite" role="dialog" aria-label="Recherche"><label class="champ-rech">${I('recherche')}<input type="search" placeholder="Un client, un code de bon, une page…" aria-label="Rechercher" autocomplete="off"><kbd style="font-size:.7rem;color:var(--texte-3)">Échap</kbd></label><div class="palette-res"></div></div>`;
  document.body.append(p); requestAnimationFrame(() => p.classList.add('ouvert'));
  const inp = p.querySelector('input'), res = p.querySelector('.palette-res'); let items = [], actif = 0;
  const fermer = () => { p.classList.remove('ouvert'); setTimeout(() => p.remove(), 260); document.removeEventListener('keydown', clav, true); };
  const lancer = (k) => { const it = items[k]; if (!it) return; fermer(); it.fn(); };
  const rendre = () => {
    const q = inp.value.trim().toLowerCase(); items = [];
    const pages = Object.entries(VUES).filter(([, v]) => !q || v.titre.toLowerCase().includes(q)).map(([k, v]) => ({ g: 'Aller à', html: `<span class="avatar" style="--h:150">${I(v.ic)}</span><span class="txt"><b>${v.titre}</b></span>`, fn: () => { location.hash = k; } }));
    const actions = [{ t: 'Nouvelle demande', fn: () => ouvrirDemande() }, { t: 'Émettre un bon cadeau', fn: () => ouvrirBon() }, { t: 'Nouvelle relance', fn: () => ouvrirTache() }].filter((a) => !q || a.t.toLowerCase().includes(q)).map((a) => ({ g: 'Actions', html: `<span class="avatar" style="--h:36">${I('plus')}</span><span class="txt"><b>${a.t}</b></span>`, fn: a.fn }));
    let cl = [], bo = [];
    if (q) {
      cl = S.clients.filter((c) => [c.prenom + ' ' + c.nom, c.societe, c.email, c.tel, normTel(c.tel), c.ville].join(' ').toLowerCase().includes(q)).slice(0, 7).map((c) => ({ g: 'Clients', html: `${avatar(c)}<span class="txt"><b>${esc(nomC(c))}</b><small>${esc([c.ville, c.tel, c.email].filter(Boolean).join(' · '))}</small></span>`, fn: () => ouvrirClient(c.id) }));
      bo = S.bons.filter((b) => (b.code + ' ' + b.beneficiaire).toLowerCase().includes(q)).slice(0, 5).map((b) => ({ g: 'Bons cadeaux', html: `<span class="avatar" style="--h:36">${I('cadeau')}</span><span class="txt"><b>${esc(b.code)}</b><small>${esc(b.beneficiaire)} · ${LIB_BON[statutBon(b)]}</small></span>`, fn: () => { location.hash = 'bons'; setTimeout(() => surligner('[data-bon="' + b.id + '"]'), 500); } }));
    }
    items = [...cl, ...bo, ...actions, ...pages]; actif = 0;
    let g = ''; res.innerHTML = items.map((it, k) => { const h = it.g !== g ? `<h4>${it.g}</h4>` : ''; g = it.g; return h + `<button type="button" class="ligne${k === 0 ? ' actif' : ''}" data-k="${k}">${it.html}</button>`; }).join('') || '<p class="vide">Aucun résultat.</p>';
  };
  const clav = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); fermer(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); actif = clamp(actif + (e.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1); $$('.ligne', res).forEach((l, k) => l.classList.toggle('actif', k === actif)); $$('.ligne', res)[actif]?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); lancer(actif); }
  };
  document.addEventListener('keydown', clav, true);
  inp.addEventListener('input', rendre);
  res.addEventListener('click', (e) => { const l = e.target.closest('[data-k]'); if (l) lancer(+l.dataset.k); });
  p.addEventListener('click', (e) => { if (e.target === p) fermer(); });
  rendre(); setTimeout(() => inp.focus(), 30);
}
function surligner(sel) {
  const el = $(sel); if (!el) return;
  el.scrollIntoView({ behavior: REDUIT ? 'auto' : 'smooth', block: 'center' });
  el.animate([{ boxShadow: '0 0 0 0 rgba(233,184,114,0)' }, { boxShadow: '0 0 0 3px rgba(233,184,114,.8)' }, { boxShadow: '0 0 0 0 rgba(233,184,114,0)' }], { duration: 1600, delay: 300 });
}
