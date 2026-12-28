/* ──────────────────────────────────────────────────────────────
   Actions : fiche client, formulaires, glisser-déposer du tunnel, démarrage.
   ────────────────────────────────────────────────────────────── */

/* ── Fiche client (volet latéral, feuille sur téléphone) ── */
function placerSouligne(depuis) {
  const b = $('#volet .onglets [aria-selected="true"]'), s = $('#volet .souligne'); if (!b || !s) return;
  if (depuis) { s.style.transition = 'none'; s.style.width = depuis.w + 'px'; s.style.transform = `translateX(${depuis.x}px)`; void s.offsetWidth; s.style.transition = ''; }
  else { s.style.transition = 'none'; }
  s.style.width = b.offsetWidth + 'px'; s.style.transform = `translateX(${b.offsetLeft}px)`;
  if (!depuis) { void s.offsetWidth; s.style.transition = ''; }
}
function ouvrirClient(id, onglet = 'activite') {
  const v = $('#volet'); const deja = v.classList.contains('ouvert');
  voletClient = id; voletOnglet = onglet; v.innerHTML = rendreVolet();
  v.classList.add('ouvert'); $('.voile').classList.add('ouvert'); verrou();
  requestAnimationFrame(() => placerSouligne());
  if (!deja) setTimeout(() => v.querySelector('.fermer')?.focus({ preventScroll: true }), 60);
}
function majVolet() {
  const v = $('#volet'); if (!voletClient || !v.classList.contains('ouvert')) return;
  if (!client(voletClient)) { fermerVolet(); return; }
  const sc = $('.volet-corps', v)?.scrollTop || 0; v.innerHTML = rendreVolet();
  $('.volet-corps', v).scrollTop = sc; $$('.volet-corps > *', v).forEach((e) => { e.style.animation = 'none'; }); placerSouligne();
}
function fermerVolet() { $('#volet').classList.remove('ouvert'); $('.voile').classList.remove('ouvert'); voletClient = null; verrou(); }
function changerOnglet(k) {
  const s = $('#volet .souligne'); const avant = s ? { w: s.offsetWidth, x: new DOMMatrix(getComputedStyle(s).transform).m41 } : null;
  voletOnglet = k; const v = $('#volet'); v.innerHTML = rendreVolet(); placerSouligne(avant);
}

/* ── Petits composants de formulaire ── */
const compteurHTML = (nom, lib, sous, val, min, max) => `<div class="compteur" data-min="${min}" data-max="${max}"><span>${lib}${sous ? `<small class="discret" style="display:block;font-size:.68rem;line-height:1.2">${sous}</small>` : ''}</span><div><button type="button" data-pas="-1" aria-label="Moins">−</button><output>${val}</output><button type="button" data-pas="1" aria-label="Plus">+</button><input type="hidden" name="${nom}" value="${val}"></div></div>`;
function brancherCompteurs(f) {
  f.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pas]'); if (!b) return; const c = b.closest('.compteur');
    const inp = $('input', c); const v = clamp(+inp.value + +b.dataset.pas, +c.dataset.min, +c.dataset.max);
    inp.value = v; $('output', c).textContent = v; f.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const choixHTML = (nom, opts, val) => `<div class="choix">${opts.map(([k, l, s]) => `<label><input type="radio" name="${nom}" value="${k}"${k === val ? ' checked' : ''}><b>${l}</b>${s ? `<span>${s}</span>` : ''}</label>`).join('')}</div>`;
const donnees = (f) => Object.fromEntries(new FormData(f).entries());
const optionsClients = (sel = '') => [...S.clients].filter((c) => !c.anonymise).sort((a, b) => nomTri(a).localeCompare(nomTri(b), 'fr')).map((c) => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(nomTri(c))}${c.ville ? ' · ' + esc(c.ville) : ''}</option>`).join('');

/* ── Nouvelle demande (mêmes champs que le formulaire du site) ── */
function ouvrirDemande(clientId) {
  const c = clientId ? client(clientId) : null;
  fenetre(`<span class="sur-titre">Nouvelle demande</span><h2>Parlons de sa <em>journée</em></h2>
    <form id="f-demande" class="demande-grille"><div class="form">
      <div class="champ"><span class="etiq">La demande</span>${choixHTML('sujet', [['sortie', ...(ACTIVITE === 'carnassier' ? ['Un séjour', 'carnassier'] : ['Une sortie', 'silure en bateau'])], ['bon', 'Un bon cadeau', 'à offrir'], ['question', 'Une question', 'à qui répondre']], 'sortie')}</div>
      ${c ? `<div class="ligne">${avatar(c)}<span class="txt"><b>${esc(nomC(c))}</b><small>${esc([c.tel, c.email].filter(Boolean).join(' · '))}</small></span></div>` : `
      <div class="form-3"><div class="champ"><label for="d-nom">Nom et prénom</label><input id="d-nom" name="nom" required maxlength="120" autocomplete="off"></div><div class="champ"><label for="d-tel">Téléphone</label><input id="d-tel" name="tel" type="tel" maxlength="30" autocomplete="off"></div><div class="champ"><label for="d-email">E-mail</label><input id="d-email" name="email" type="email" maxlength="160" autocomplete="off"></div></div>
      <div class="alerte" data-doublon hidden></div>`}
      <div class="bloc-sortie form"><div class="form-2"><div class="champ"><label for="d-date">Date souhaitée <small>facultatif</small></label><input id="d-date" type="date" name="date"></div><div class="champ"><label for="d-jours">Nombre de jours</label><select id="d-jours" name="jours">${Array.from({ length: Math.min(MAX_JOURS, 14) }, (_, k) => `<option value="${k + 1}"${ACTIVITE === 'carnassier' && k === 2 ? ' selected' : ''}>${k ? k + 1 + ' jours consécutifs' : '1 jour'}</option>`).join('')}</select></div></div>
      <div class="form-2">${compteurHTML('pecheurs', 'Pêcheurs', 'de 1 à 6', 1, 1, 6)}${compteurHTML('accomp', 'Accompagnants', 'non pêcheurs, ' + euros(S.reglages.tarifs.acc), 0, 0, 10)}</div>
      ${ACTIVITE === 'carnassier' ? `<div class="champ"><label for="d-montant">Montant du devis (€) <small>vide : estimé avec les tarifs des Réglages</small></label><input id="d-montant" name="montant" type="number" min="0" step="1" inputmode="numeric"></div>` : ''}</div>
      <div class="champ"><label for="d-msg">Son message <small>facultatif</small></label><textarea id="d-msg" name="message" rows="2" maxlength="3000" placeholder="Un objectif, une contrainte, une précision…"></textarea></div>
      <div class="form-2"><div class="champ"><label for="d-canal">Reçue par</label><select id="d-canal" name="canal"><option value="telephone">Téléphone</option><option value="mail">E-mail</option><option value="site">Formulaire du site</option><option value="salon">Salon, rencontre</option></select></div><div class="champ"><span class="etiq">Le recontacter</span>${choixHTML('contact', [['tel', 'Par téléphone'], ['email', 'Par e-mail']], 'tel')}</div></div>
    </div>
    <aside class="recap" aria-live="polite"><b style="font-size:1rem;color:var(--ecume)">Estimation</b><div><span>Pêcheurs</span><b data-r="p"></b></div><div><span>Accompagnants</span><b data-r="a"></b></div><div><span>Jours</span><b data-r="j"></b></div><div class="total"><span>Total</span><b data-r="t"></b></div>
      <p class="discret" style="margin-top:6px">Aucun acompte : le client règle le jour de la sortie.</p><button class="btn btn--plein" style="margin-top:8px"><span>${I('coche')}Enregistrer</span></button><p class="discret">Un rappel est planifié à J+1.</p></aside></form>`,
  { large: true, init: (f, fermer) => {
    const form = $('#f-demande', f); brancherCompteurs(form);
    const maj = () => {
      const d = donnees(form); const sortie = d.sujet !== 'question'; $('.bloc-sortie', form).hidden = !sortie; $('.recap', form).style.opacity = sortie ? 1 : 0.5;
      const p = +d.pecheurs, a = +d.accomp, j = d.sujet === 'bon' ? 1 : +d.jours; const t = S.reglages.tarifs;
      $('[data-r=p]', form).textContent = p + ' × ' + euros(p === 1 ? t.solo : p === 2 ? t.duo : t.groupe); $('[data-r=a]', form).textContent = a; $('[data-r=j]', form).textContent = j;
      $('[data-r=t]', form).textContent = sortie ? euros(+d.montant || prix(p, a, j)) : '–';
      $('#d-jours', form).closest('.champ').style.visibility = d.sujet === 'bon' ? 'hidden' : '';
      const dbl = $('[data-doublon]', form);
      if (dbl) { const ex = trouverClient(d); dbl.hidden = !ex; if (ex) { const st = statsClient(ex); dbl.innerHTML = `${I('personne')}<span>Client déjà connu : <b>${esc(nomC(ex))}</b> (${pluriel(st.realisees.length, 'sortie')}). La demande sera rattachée à sa fiche.</span>`; } }
    };
    form.addEventListener('input', maj); form.addEventListener('change', maj); maj();
    form.addEventListener('submit', (e) => {
      e.preventDefault(); const d = donnees(form);
      if (!c && !d.tel && !d.email) { toast('Il faut au moins un téléphone ou un e-mail', { ic: 'alerte' }); return; }
      const p = { sujet: d.sujet, date: d.date, jours: d.sujet === 'bon' ? 1 : d.jours, pecheurs: d.pecheurs, accomp: d.accomp, montant: d.sujet !== 'question' && +d.montant > 0 ? +d.montant : undefined, nom: c ? nomC(c) : d.nom, tel: c ? c.tel : d.tel, email: c ? c.email : d.email, contact: d.contact, message: d.message, recu_le: maintenant(), clientId: c?.id };
      fermer();
      const r = modifier('Demande enregistrée', () => recevoirDemandeSite(p, d.canal), { sous: d.canal === 'site' ? 'Rappel planifié à J+1' : '+' + XP.demande + ' XP · rappel planifié à J+1' });
      if (d.canal !== 'site') xpVol(XP.demande);
      dernierDeplace = r.opp.id;
    });
  } });
}

/* ── Changer l'étape d'un dossier (bouton ou glisser-déposer) ── */
let dernierDeplace = null;
function avancer(id) { const o = opp(id); const s = ETAPES[rangEtape(o.etape) + 1]; if (s) versEtape(o, s.id); }
function versEtape(o, cible) {
  const c = client(o.clientId); const n = nomC(c);
  if (cible === o.etape) return;
  if (cible === 'perdue') return ouvrirPerdu(o);
  if (o.sujet === 'bon' && GAGNEES.includes(cible)) return ouvrirBon({ acheteurId: o.clientId, pecheurs: o.pecheurs, oppId: o.id });
  if (cible === 'confirmee' || (GAGNEES.includes(cible) && !o.dateSortie)) return ouvrirConfirmation(o, cible);
  if (cible === 'realisee' && o.dateSortie > AUJ()) {
    return confirmer({ titre: 'La sortie a déjà eu lieu ?', texte: `Elle était prévue le ${dateLongue(o.dateSortie)}. Elle sera enregistrée à la date d’aujourd’hui.`, ok: 'Oui, elle est faite' }).then((ok) => { if (ok) { o.dateSortie = AUJ(); passer(o, cible); } });
  }
  const fin = o.dateSortie && plusJours(o.dateSortie, (o.jours || 1) - 1);
  if (cible === 'fidelisation' && fin > AUJ()) return confirmer({ titre: 'La sortie est déjà terminée ?', texte: `Elle est prévue jusqu’au ${dateLongue(fin)}. En passant à « Avis & fidélité », le client reçoit un remerciement et une demande d’avis.`, ok: 'Oui, elle est terminée' }).then((ok) => { if (ok) passer(o, cible); });
  passer(o, cible);
}
function passer(o, cible, champs) {
  const n = nomC(client(o.clientId)); const gain = rangEtape(cible) > rangEtape(o.etape) || o.etape === 'perdue' ? XP[cible] || 0 : 0;
  dernierDeplace = o.id;
  modifier(n + ' : ' + etape(cible).nom, () => appliquerEtape(o, cible, { champs }), { sous: gain ? '+' + gain + ' XP' : '', ic: cible === 'fidelisation' ? 'etoile' : 'fleche' });
  if (gain) xpVol(gain);
  if (cible === 'fidelisation') lancerAvis(o.id);
}
function ouvrirConfirmation(o, cible = 'confirmee') {
  const c = client(o.clientId);
  fenetre(`<span class="sur-titre">${esc(nomC(c))}</span><h2>Confirmer la <em>sortie</em></h2>
    <form id="f-conf" class="form"><div class="form-2"><div class="champ"><label for="c-date">${ACTIVITE === 'carnassier' ? 'Premier jour de pêche' : 'Date de la sortie'}</label><input id="c-date" type="date" name="date" required value="${o.dateSortie || o.dateSouhaitee || ''}"></div>
      ${SECTEURS.length ? `<div class="champ"><label for="c-lieu">Secteur</label><select id="c-lieu" name="lieu">${SECTEURS.map((l) => `<option${l === o.lieu ? ' selected' : ''}>${l}</option>`).join('')}</select></div>` : ''}</div>
      <div class="form-3">${compteurHTML('pecheurs', 'Pêcheurs', '', o.pecheurs, 1, 6)}${compteurHTML('accomp', 'Accomp.', '', o.accomp, 0, 10)}${compteurHTML('jours', 'Jours', '', o.jours, 1, MAX_JOURS)}</div>
      <div class="champ"><label for="c-montant">Montant convenu (€)</label><input id="c-montant" type="number" name="montant" min="0" step="any" value="${o.montant}"></div>
      ${blocMailHTML(c, { coche: cible === 'confirmee' })}
      <p class="discret">Une relance « préparation » est planifiée la veille.</p>
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button class="btn btn--plein"><span>${I('coche')}<span class="lib">Confirmer la sortie</span></span></button></div></form>`,
  { init: (f, fermer) => {
    const form = $('#f-conf', f); brancherCompteurs(form); let touche = !!o.devis; // devis du site : jamais écrasé par un recalcul
    $('#c-montant', form).addEventListener('input', () => { touche = true; });
    form.addEventListener('input', (e) => { if (e.target.id === 'c-montant' || touche) return; const d = donnees(form); $('#c-montant', form).value = prix(d.pecheurs, d.accomp, d.jours); });
    const mail = brancherMail(form, c, () => { const d = donnees(form); return { ...o, dateSortie: d.date, pecheurs: +d.pecheurs, accomp: +d.accomp, jours: +d.jours, montant: +d.montant }; });
    form.addEventListener('submit', (e) => {
      e.preventDefault(); const d = donnees(form); const message = mail.actif() ? mail.contenu() : null; fermer();
      const champs = { sujet: 'sortie', dateSortie: d.date, lieu: d.lieu || '', pecheurs: +d.pecheurs, accomp: +d.accomp, jours: +d.jours, montant: +d.montant };
      dernierDeplace = o.id;
      const gain = XP.confirmee + (cible !== 'confirmee' ? XP[cible] || 0 : 0);
      modifier(nomC(c) + ' : sortie confirmée le ' + dateCourte(d.date), () => {
        appliquerEtape(o, 'confirmee', { champs });
        interagir(o.clientId, 'note', 'Sortie confirmée pour le ' + dateCourte(d.date) + (d.lieu ? ' à ' + d.lieu : '') + ' (' + formule(o) + ', ' + euros(o.montant) + ').', { oppId: o.id });
        if (cible !== 'confirmee') appliquerEtape(o, cible);
      }, { sous: '+' + gain + ' XP', ic: 'calendrier' });
      xpVol(gain);
      if (message?.objet && message.message) envoyerAuClient('confirmation', o, c, message);
      if (cible === 'fidelisation') lancerAvis(o.id);
    });
  } });
}
function ouvrirPerdu(o) {
  const c = client(o.clientId);
  fenetre(`<span class="sur-titre">${esc(nomC(c))}</span><h2>Pourquoi ce dossier s’arrête ?</h2>
    <form id="f-perdu" class="form">${choixHTML('motif', MOTIFS.map((m) => [m, m]), 'Plus de nouvelles')}
    <p class="discret">Le motif nourrit vos statistiques : si « Prix » revient souvent, c’est un signal.</p>
    <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button class="btn btn--danger"><span>Classer comme perdu</span></button></div></form>`,
  { init: (f, fermer) => $('#f-perdu', f).addEventListener('submit', (e) => { e.preventDefault(); const m = donnees(e.target).motif; fermer(); modifier('Dossier classé : ' + m, () => appliquerEtape(o, 'perdue', { champs: { motifPerte: m } }), { ic: 'corbeille' }); }) });
}

/* ── Bons cadeaux ── */
function ouvrirBon({ evenement, acheteurId, pecheurs = 1, oppId } = {}) {
  const f0 = fetesAVenir()[0]; const ev = evenement || (f0.j <= 60 ? f0.id : 'anniversaire');
  fenetre(`<span class="sur-titre">Bon cadeau</span><h2>Offrir une journée <em>silure</em></h2>
    <form id="f-bon" class="demande-grille"><div class="form">
      <div class="champ"><span class="etiq">L’occasion</span>${choixHTML('evenement', Object.entries(EVENEMENTS).map(([k, v]) => [k, v.nom]), ev)}</div>
      <div class="form-2"><div class="champ"><label for="b-ach">Offert par</label><select id="b-ach" name="acheteur"><option value="">+ Nouvelle personne</option>${optionsClients(acheteurId)}</select></div><div class="champ"><label for="b-ben">Pour</label><input id="b-ben" name="beneficiaire" required maxlength="120" placeholder="Prénom et nom du bénéficiaire"></div></div>
      <div class="form-3 nouvel-acheteur"><div class="champ"><label for="b-nom">Nom de l’acheteur</label><input id="b-nom" name="nom" maxlength="120"></div><div class="champ"><label for="b-tel">Téléphone</label><input id="b-tel" name="tel" type="tel" maxlength="30"></div><div class="champ"><label for="b-email">E-mail</label><input id="b-email" name="email" type="email" maxlength="160"></div></div>
      <div class="form-2">${compteurHTML('pecheurs', 'Pêcheurs', '', pecheurs, 1, 6)}<div class="champ"><label for="b-emis">Date d’émission</label><input id="b-emis" type="date" name="emis" value="${AUJ()}" required></div></div>
      <div class="champ"><label for="b-msg">Mot sur le bon <small>facultatif</small></label><input id="b-msg" name="message" maxlength="200" placeholder="Joyeux Noël, à toi le silure !"></div>
    </div>
    <aside><div class="bon" style="--c:${EVENEMENTS[ev].c};grid-template-columns:minmax(0,1fr) 84px" data-apercu><div class="gauche"><span class="code" data-a="code"></span><h4 data-a="pour"></h4><p data-a="ev"></p><div class="validite"><small><span data-a="exp"></span></small></div></div><div class="droite"><b data-a="m"></b><small data-a="p"></small></div></div>
      <div class="champ" style="margin-top:14px"><label for="b-montant">Montant (€)</label><input id="b-montant" type="number" name="montant" min="0" step="5"></div>
      <button class="btn btn--ambre" style="margin-top:14px;width:100%"><span>${I('cadeau')}Émettre le bon</span></button><p class="discret" style="margin-top:8px">Encaissé à l’émission. Le code est copié pour l’envoyer.</p></aside></form>`,
  { large: true, init: (f, fermer) => {
    const form = $('#f-bon', f); brancherCompteurs(form); let touche = false;
    $('#b-montant', form).addEventListener('input', () => { touche = true; });
    const maj = () => {
      const d = donnees(form); const E = EVENEMENTS[d.evenement];
      $('.nouvel-acheteur', form).hidden = !!d.acheteur;
      $('#b-nom', form).required = !d.acheteur;
      if (!touche) $('#b-montant', form).value = prix(d.pecheurs, 0, 1);
      const ap = $('[data-apercu]', form); ap.style.setProperty('--c', E.c);
      $('[data-a=code]', ap).textContent = 'DS-' + E.court + '-····'; $('[data-a=pour]', ap).textContent = 'Pour ' + (d.beneficiaire || '…');
      $('[data-a=ev]', ap).textContent = E.nom; $('[data-a=exp]', ap).textContent = 'Valable jusqu’au ' + dateCourte(plusMois(d.emis || AUJ(), S.reglages.validiteBons));
      $('[data-a=m]', ap).textContent = euros(+$('#b-montant', form).value); $('[data-a=p]', ap).textContent = pluriel(+d.pecheurs, 'pêcheur');
    };
    form.addEventListener('input', maj); form.addEventListener('change', maj); maj();
    form.addEventListener('submit', (e) => {
      e.preventDefault(); const d = donnees(form); fermer();
      const b = modifier('Bon cadeau émis', () => {
        let achId = d.acheteur;
        if (!achId) { const ex = trouverClient(d); achId = ex ? ex.id : creerClient({ ...decouperNom(d.nom), tel: d.tel, email: d.email, source: 'telephone', tags: ['Offre des bons'] }).id; }
        const b = emettreBon({ evenement: d.evenement, acheteurId: achId, beneficiaire: d.beneficiaire, pecheurs: +d.pecheurs, montant: +d.montant, emisLe: d.emis, message: d.message });
        if (oppId) { const o = opp(oppId); o.bonEmisId = b.id; o.montant = b.montant; appliquerEtape(o, 'confirmee'); appliquerEtape(o, 'realisee'); }
        return b;
      }, { sous: '+' + XP.bon + ' XP', ic: 'cadeau' });
      xpVol(XP.bon); navigator.clipboard?.writeText(b.code).catch(() => {});
      setTimeout(() => toast('Code copié : ' + b.code, { ic: 'copier', duree: 3000 }), 700);
    });
  } });
}
function ouvrirUtiliserBon(id) {
  const b = bon(id);
  fenetre(`<span class="sur-titre">${esc(b.code)}</span><h2>Planifier la sortie <em>offerte</em></h2>
    <form id="f-util" class="form"><div class="champ"><label for="u-ben">Bénéficiaire</label><input id="u-ben" name="beneficiaire" required value="${esc(b.beneficiaire)}" maxlength="120"></div>
      <div class="form-2"><div class="champ"><label for="u-date">Date de la sortie</label><input id="u-date" type="date" name="date" required></div>${SECTEURS.length ? `<div class="champ"><label for="u-lieu">Secteur</label><select id="u-lieu" name="lieu">${SECTEURS.map((l) => `<option>${l}</option>`).join('')}</select></div>` : ''}</div>
      <label class="interrupteur"><input type="checkbox" name="faite"><i></i><span>La sortie a déjà eu lieu</span></label>
      <p class="discret">Le bon passe en « utilisé », une fiche est créée pour le bénéficiaire et la sortie rejoint le tunnel.</p>
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button class="btn btn--plein"><span>${I('vague')}Planifier</span></button></div></form>`,
  { init: (f, fermer) => $('#f-util', f).addEventListener('submit', (e) => {
    e.preventDefault(); const d = donnees(e.target); fermer();
    const r = modifier('Bon ' + b.code + ' transformé en sortie', () => utiliserBon(b, { dateSortie: d.date, lieu: d.lieu || '', beneficiaire: d.beneficiaire, realisee: !!d.faite }), { sous: '+' + (XP.bonUtilise + XP.confirmee) + ' XP', ic: 'vague' });
    xpVol(XP.bonUtilise + XP.confirmee); dernierDeplace = r.opp.id;
  }) });
}

/* ── Relances ── */
function ouvrirTache({ clientId } = {}) {
  fenetre(`<span class="sur-titre">Relance</span><h2>Ne rien laisser filer</h2>
    <form id="f-tache" class="form"><div class="champ"><label for="t-titre">Quoi</label><input id="t-titre" name="titre" required maxlength="160" placeholder="Rappeler pour fixer la date"></div>
      <div class="form-3"><div class="champ"><label for="t-type">Type</label><select id="t-type" name="type">${Object.entries(TYPES_TACHE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div><div class="champ"><label for="t-date">Pour le</label><input id="t-date" type="date" name="echeance" value="${plusJours(AUJ(), 1)}" required></div><div class="champ"><label for="t-cl">Client</label><select id="t-cl" name="client"><option value="">Aucun</option>${optionsClients(clientId)}</select></div></div>
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button class="btn btn--plein"><span>${I('plus')}Planifier</span></button></div></form>`,
  { init: (f, fermer) => $('#f-tache', f).addEventListener('submit', (e) => { e.preventDefault(); const d = donnees(e.target); fermer(); modifier('Relance planifiée ' + relatif(d.echeance), () => creerTache({ titre: d.titre, type: d.type, echeance: d.echeance, clientId: d.client || null }), { ic: 'relances' }); }) });
}
function cocher(id, el) {
  const t = S.taches.find((x) => x.id === id); if (!t) return;
  if (t.faite) { modifier('Relance rouverte', () => { t.faite = false; t.faiteLe = null; const k = S.journal.map((j) => j.label).lastIndexOf('Relance faite : ' + t.titre); if (k >= 0) S.journal.splice(k, 1); }, { annulable: false, ic: 'annuler' }); return; }
  const ligne = el.closest('.tache'); ligne.classList.add('faite');
  const r = el.getBoundingClientRect(); const avis = t.cle?.startsWith('avis:') && opp(t.oppId) && !opp(t.oppId).avisDemande;
  xpVol(avis ? XP.avis : XP.tache, r.left + r.width / 2, r.top);
  setTimeout(() => modifier('Relance faite', () => {
    if (avis) demanderAvis(opp(t.oppId)); else { t.faite = true; t.faiteLe = maintenant(); journaliser('tache', 'Relance faite : ' + t.titre, t.clientId, XP.tache); }
    if (t.clientId && !avis) interagir(t.clientId, TYPES_INTER[t.type] ? t.type : 'note', 'Relance faite : ' + t.titre, { oppId: t.oppId });
  }, { sous: '+' + (avis ? XP.avis : XP.tache) + ' XP' }), 520);
}

/* ── Clients ── */
function ouvrirNouveauClient() {
  fenetre(`<span class="sur-titre">Nouveau client</span><h2>Une fiche, et c’est tout</h2>
    <form id="f-client" class="form"><fieldset class="etiquette-activite"><legend class="etiq">Client</legend>${selecteurActivite('activite')}</fieldset>
      <div class="form-2"><div class="champ"><label for="n-pr">Prénom</label><input id="n-pr" name="prenom" maxlength="60" autofocus></div><div class="champ"><label for="n-nom">Nom</label><input id="n-nom" name="nom" maxlength="80"></div></div>
      <div class="form-2"><div class="champ"><label for="n-tel">Téléphone</label><input id="n-tel" name="tel" type="tel" maxlength="30"></div><div class="champ"><label for="n-em">E-mail</label><input id="n-em" name="email" type="email" maxlength="160"></div></div>
      <div class="alerte" data-doublon hidden></div>
      <div class="form-2"><div class="champ"><label for="n-v">Ville</label><input id="n-v" name="ville" maxlength="80"></div><div class="champ"><label for="n-s">Comment il nous a connus</label><select id="n-s" name="source">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
      <label class="interrupteur"><input type="checkbox" name="newsletter"><i></i><span>Accepte de recevoir les nouvelles de la saison <small class="discret">(consentement explicite)</small></span></label>
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button class="btn btn--plein"><span>${I('coche')}Créer la fiche</span></button></div></form>`,
  { init: (f, fermer) => {
    const form = $('#f-client', f);
    form.addEventListener('input', () => { const ex = trouverClient(donnees(form)); const a = $('[data-doublon]', form); a.hidden = !ex; if (ex) a.innerHTML = `${I('alerte')}<span>Ce contact existe déjà : <button type="button" class="lien" data-act="client" data-id="${ex.id}">${esc(nomC(ex))}</button></span>`; });
    form.addEventListener('click', (e) => { if (e.target.closest('[data-act="client"]')) fermer(); });
    form.addEventListener('submit', async (e) => { e.preventDefault(); const { activite, ...d } = donnees(form);
      if (!nomRempli(form)) return;
      if (activite !== ACTIVITE) { const b = $('.fenetre-pied .btn--plein', form); b.disabled = true; try { await creerDansAutre(activite, d); fermer(); } catch (err) { erreurAutre(err, activite); } finally { b.disabled = false; } return; }
      fermer(); const c = modifier('Fiche créée', () => { const c = creerClient({ ...d, newsletter: !!d.newsletter }); interagir(c.id, 'note', 'Fiche créée dans le CRM'); return c; }, { ic: 'personne' }); setTimeout(() => ouvrirClient(c.id, 'infos'), 380); });
  } });
}

/** Une fiche a au moins un prénom, un nom ou une société. */
function nomRempli(f) {
  const ok = ['prenom', 'nom', 'societe'].some((k) => f.elements[k]?.value.trim()); const c = f.elements.prenom;
  c.setCustomValidity(ok ? '' : 'Indiquez au moins un prénom ou un nom.');
  if (!ok) { c.reportValidity(); f.addEventListener('input', () => c.setCustomValidity(''), { once: true }); }
  return ok;
}
function enregistrerFiche(c, d) {
  const nl = !!d.newsletter;
  if (nl !== c.consentement.newsletter) c.consentement = { newsletter: nl, le: maintenant(), origine: nl ? 'Accord recueilli par le guide' : 'Retrait du consentement' };
  Object.assign(c, { prenom: d.prenom.trim(), nom: d.nom.trim(), societe: d.societe.trim(), tel: d.tel.trim(), email: d.email.trim(), adresse: d.adresse.trim(), cp: d.cp.trim(), ville: d.ville.trim(), source: d.source, notes: d.notes, tags: d.tags.split(',').map((x) => x.trim()).filter(Boolean), majLe: maintenant() });
}

/* ── Étiquette Silure / Carnassier : créer ou déplacer une fiche dans l'autre carnet ── */
const erreurAutre = (e, a) => { console.error(e); toast('Rien n’a été changé', { sous: 'Le carnet ' + ACTIVITES[a].nom + ' n’est pas joignable. Vérifiez le réseau puis réessayez.', ic: 'alerte', duree: 7000 }); };
const allerA = (a, id) => ({ lib: 'Voir côté ' + ACTIVITES[a].nom, fn: () => changerActivite(a, id) });
async function creerDansAutre(a, d) {
  const r = await dansActivite(a, () => {
    const deja = trouverClient(d); if (deja) return { id: deja.id, deja: true };
    const c = creerClient({ ...d, newsletter: !!d.newsletter }); interagir(c.id, 'note', 'Fiche créée dans le CRM'); return { id: c.id };
  });
  toast(r.deja ? 'Ce contact existe déjà côté ' + ACTIVITES[a].nom : 'Fiche créée côté ' + ACTIVITES[a].nom, { ic: 'personne', duree: 8000, action: allerA(a, r.id) });
}
let deplacement = false;
async function changerEtiquette(a) {
  const c = client(voletClient); const f = $('#form-client'); const remettre = () => { const r = $(`#volet [name="activite-client"][value="${ACTIVITE}"]`); if (r) r.checked = true; };
  if (!c || a === ACTIVITE || deplacement) return;
  if (S.meta.demo) { remettre(); toast('Données fictives', { sous: 'Le classement se fait sur de vrais clients', ic: 'alerte' }); return; }
  if (f && (!nomRempli(f) || !f.reportValidity())) { remettre(); return; }
  const saisie = f && donnees(f); const st = statsClient(c);
  const suite = [st.opps.length && pluriel(st.opps.length, 'dossier'), st.achetes.length && pluriel(st.achetes.length, 'bon cadeau', 'bons cadeaux'), st.nbInter && pluriel(st.nbInter, 'échange')].filter(Boolean).join(', ');
  if (!(await confirmer({ titre: 'Classer ' + esc(nomC(c)) + ' côté ' + ACTIVITES[a].nom + ' ?', texte: 'La fiche quitte le carnet ' + ACTIVITES[ACTIVITE].nom + ' et passe dans le carnet ' + ACTIVITES[a].nom + (suite ? ', avec son historique (' + suite + ')' : '') + '. Vous pourrez la remettre ici de la même façon.', ok: 'Classer côté ' + ACTIVITES[a].nom }))) { remettre(); return; }
  if (!client(c.id)) return;
  deplacement = true; $('#volet .etiquette-activite')?.setAttribute('data-occupe', '');
  try {
    if (saisie) { enregistrerFiche(client(c.id), saisie); sauver(); } // les corrections en cours de saisie partent avec la fiche
    if (sb) await attendreEnregistrement();
    const nom = nomC(client(c.id)); const p = paquetClient(client(c.id));
    const r = await dansActivite(a, () => recevoirPaquet(p, 'Fiche déplacée du carnet ' + ACTIVITES[ACTIVITE].nom));
    // La copie est enregistrée de l'autre côté : on peut retirer celle-ci.
    $$('.toasts .toast button').forEach((b) => b.closest('.toast').remove()); // un « Annuler » plus ancien ferait revenir la fiche en double
    fermerVolet(); retirerClient(c.id); sauver(); rafraichir();
    if (sb) await pousserMaintenant();
    toast(nom + ' est maintenant côté ' + ACTIVITES[a].nom, { sous: r.fusion ? 'Réuni avec la fiche qui existait déjà' : '', ic: 'personne', duree: 9000, action: allerA(a, r.id) });
  } catch (e) { remettre(); $('#volet .etiquette-activite')?.removeAttribute('data-occupe'); erreurAutre(e, a); }
  finally { deplacement = false; }
}

/* ── Import du site : fusion dans la base, annulable ── */
async function importerFichierSite(d, silencieux = false) {
  if (S.meta.demo) {
    if (silencieux) return; // jamais d'effacement sans le demander
    if (!(await confirmer({ titre: 'Effacer les données fictives ?', texte: 'Vous êtes sur les données de découverte. Elles sont effacées avant l’import pour ne pas mélanger le fictif et le réel.', ok: 'Effacer et importer' }))) return;
    const r = S.reglages; S = etatVierge(); S.reglages = r;
  }
  const avant = JSON.stringify(S); const r = importerSite(d); sauver(); rafraichir();
  const nouveau = resumeImport(r);
  if (silencieux && !nouveau) return;
  toast(nouveau ? ((SITE || NUAGE) && d.source !== 'fichier' ? 'Reçu du site : ' : 'Importé : ') + nouveau : (SITE || NUAGE ? 'Tout est à jour' : 'Rien de nouveau dans ce fichier'), { sous: (r.doublons ? pluriel(r.doublons, 'élément déjà présent', 'éléments déjà présents') + ', ignorés' : '') + (r.erreurs ? (r.doublons ? ' · ' : '') + pluriel(r.erreurs, 'ligne incomplète', 'lignes incomplètes') : '') || (r.demandes ? 'Relances créées pour chaque nouvelle demande' : ''), ic: 'globe', duree: 7000,
    action: nouveau && !NUAGE ? { lib: 'Annuler', fn: () => { S = JSON.parse(avant); sauver(); rafraichir(); toast('Import annulé', { ic: 'annuler', duree: 2200 }); } } : null });
  setTimeout(recompenses, 350);
}

/* ── CRM intégré à WordPress : synchronisation directe (même site, session WordPress, pas de fichier) ── */
const SITE = window.DS_CRM_SITE && typeof window.DS_CRM_SITE.donnees === 'string' ? window.DS_CRM_SITE : null;
let syncEnCours = false;
async function synchroniserSite(silencieux = false) {
  if (!SITE || syncEnCours) return;
  syncEnCours = true;
  try {
    let d = null;
    try {
      const rep = await fetch(SITE.donnees, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
      if (rep.ok) d = await rep.json();
    } catch (e) { d = null; }
    if (!estImportSite(d)) {
      if (!silencieux) toast('Synchronisation impossible', { sous: 'Rechargez la page : la session WordPress a peut-être expiré', ic: 'alerte', duree: 6000 });
      return;
    }
    await importerFichierSite(d, silencieux);
  } finally { syncEnCours = false; }
}

/* ── Délégation des clics ── */
const ACTIONS = {
  demande: (el) => ouvrirDemande(el.dataset.client),
  'mail-confirmation': (el) => { const o = opp(el.dataset.id); if (o) ouvrirMail('confirmation', o); },
  'mail-avis': (el) => { const o = opp(el.dataset.id); if (o) ouvrirMail('avis', o); },
  'avis-recu': (el) => { const o = opp(el.dataset.id); xpVol(XP.avisRecu); modifier('Avis reçu de ' + nomC(client(o.clientId)), () => recevoirAvis(o), { sous: '+' + XP.avisRecu + ' XP', ic: 'etoile' }); },
  client: (el) => ouvrirClient(el.dataset.id),
  'fermer-volet': () => fermerVolet(),
  onglet: (el) => changerOnglet(el.dataset.v),
  cocher: (el) => cocher(el.dataset.id, el),
  reporter: (el) => modifier('Reportée à demain', () => { const t = S.taches.find((x) => x.id === el.dataset.id); t.echeance = plusJours(AUJ(), 1); }, { ic: 'calendrier' }),
  'suppr-tache': (el) => modifier('Relance supprimée', () => { S.taches = S.taches.filter((x) => x.id !== el.dataset.id); }, { ic: 'corbeille' }),
  avancer: (el) => avancer(el.dataset.id),
  avis: (el) => { const o = opp(el.dataset.id); xpVol(XP.avis); dernierDeplace = o.id; modifier('Avis demandé à ' + nomC(client(o.clientId)), () => demanderAvis(o), { sous: '+' + XP.avis + ' XP · envoyez le lien de votre fiche Google', ic: 'etoile' }); },
  'filtre-tunnel': (el) => { filtreTunnel = el.dataset.v; rafraichir(); },
  seg: (el) => { fClients.seg = el.dataset.v; rafraichir(); },
  'filtre-bons': (el) => { fBons.statut = el.dataset.v; rafraichir(); },
  'filtre-ev': (el) => { fBons.ev = fBons.ev === el.dataset.v ? null : el.dataset.v; if (fBons.ev) fBons.statut = 'tous'; rafraichir(); },
  'client-nouveau': () => ouvrirNouveauClient(),
  'tache-client': (el) => ouvrirTache({ clientId: el.dataset.id }),
  'bon-nouveau': (el) => ouvrirBon({ evenement: el.dataset.ev, acheteurId: el.dataset.client }),
  'bon-utiliser': (el) => ouvrirUtiliserBon(el.dataset.id),
  'bon-prolonger': (el) => modifier('Bon prolongé de 3 mois', () => { const b = bon(el.dataset.id); b.expireLe = plusMois(b.expireLe < AUJ() ? AUJ() : b.expireLe, 3); b.prolonge++; }, { ic: 'horloge' }),
  copier: (el) => { navigator.clipboard?.writeText(el.dataset.v).then(() => toast('Code copié : ' + el.dataset.v, { ic: 'copier', duree: 2500 }), () => toast(el.dataset.v, { sous: 'Copie impossible ici : notez le code', ic: 'copier' })); },
  'sug-ok': (el) => { const s = suggestions().find((x) => x.cle === el.dataset.id); if (!s) return; const card = el.closest('.suggestion'); card.style.opacity = 0; card.style.transform = 'translateX(16px)'; setTimeout(() => modifier('Relance planifiée aujourd’hui', () => creerTache({ ...s.tache, echeance: AUJ(), cle: s.cle }), { ic: 'relances' }), 260); },
  'sug-non': (el) => { const card = el.closest('.suggestion'); card.style.opacity = 0; card.style.transform = 'translateX(16px)'; setTimeout(() => modifier('Suggestion ignorée', () => S.meta.ecartees.push(el.dataset.id), { ic: 'fermer' }), 260); },
  'rgpd-export': (el) => { const c = client(el.dataset.id); telechargerFichier('donnees-' + nomC(c).toLowerCase().replace(/\s+/g, '-') + '.json', JSON.stringify(exporterClient(c), null, 2)); toast('Export prêt', { sous: 'À transmettre à la personne qui l’a demandé', ic: 'telecharger' }); },
  'rgpd-anonymiser': async (el) => { const c = client(el.dataset.id); if (await confirmer({ titre: 'Anonymiser ' + esc(nomC(c)) + ' ?', texte: 'Nom, coordonnées, notes et contenu des échanges sont effacés. Les montants restent pour la comptabilité. Irréversible après la fermeture du message.', ok: 'Anonymiser' })) modifier('Fiche anonymisée', () => anonymiser(c), { ic: 'bouclier' }); },
  'rgpd-supprimer': async (el) => { const c = client(el.dataset.id); const st = statsClient(c); if (await confirmer({ titre: 'Supprimer ' + esc(nomC(c)) + ' ?', texte: (st.ca ? '<span class="ambre">Ce client a payé ' + euros(st.ca) + ' : préférez l’anonymisation pour garder la trace comptable.</span> ' : '') + 'La fiche, ses dossiers, ses échanges et ses relances disparaissent.', ok: 'Supprimer', danger: true })) { fermerVolet(); modifier('Client supprimé', () => supprimerClient(c), { ic: 'corbeille' }); } },
  purger: async () => { const l = prospectsAPurger(); if (await confirmer({ titre: 'Purger ' + pluriel(l.length, 'prospect') + ' ?', texte: 'Sans échange depuis plus de ' + S.reglages.conservationProspects + ' mois. Ils sont supprimés définitivement.', ok: 'Purger', danger: true })) modifier(pluriel(l.length, 'prospect supprimé', 'prospects supprimés'), () => l.forEach(supprimerClient), { ic: 'bouclier' }); },
  'export-json': () => { S.meta.derniereSauvegarde = maintenant(); telechargerFichier('crm-destination-silure-' + AUJ() + '.json', JSON.stringify(S, null, 1)); sauver(); rafraichir(); toast('Sauvegarde téléchargée', { sous: 'Rangez-la dans un dossier synchronisé', ic: 'telecharger' }); },
  'export-csv': () => {
    const col = ['Activité', 'Prénom', 'Nom', 'Société', 'E-mail', 'Téléphone', 'Adresse', 'Code postal', 'Ville', 'Source', 'Nouvelles de saison', 'Sorties', 'CA (€)', 'Client depuis'];
    const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const l = S.clients.map((c) => { const st = statsClient(c); return [ACTIVITES[ACTIVITE].nom, c.prenom, c.nom, c.societe, c.email, c.tel, c.adresse, c.cp, c.ville, SOURCES[c.source] || c.source, c.consentement.newsletter ? 'oui' : 'non', st.realisees.length, st.ca, c.creeLe.slice(0, 10)].map(q).join(';'); });
    telechargerFichier('clients-' + AUJ() + '.csv', '﻿' + col.map(q).join(';') + '\n' + l.join('\n'), 'text/csv'); toast('Fichier clients téléchargé', { sous: 'Ouvrable dans Excel', ic: 'telecharger' });
  },
  'sync-site': () => (NUAGE ? relever().then(() => toast('Site relevé', { sous: 'Les nouveautés éventuelles sont arrivées', ic: 'globe', duree: 2600 })) : synchroniserSite(false)),
  deconnexion: () => deconnecter(),
  'import-json': () => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/json,.json' });
    inp.addEventListener('change', async () => {
      let d; try { d = JSON.parse(await inp.files[0].text()); } catch (e) { toast('Fichier illisible', { sous: 'Il faut un fichier JSON du site ou une sauvegarde de ce CRM', ic: 'alerte' }); return; }
      if (estImportSite(d)) return importerFichierSite(d);
      if (d?.version !== 1 || !Array.isArray(d.clients) || !Array.isArray(d.opps)) { toast('Fichier non reconnu', { sous: 'Il faut un export « pour le CRM » du site ou une sauvegarde de ce CRM', ic: 'alerte' }); return; }
      if (await confirmer({ titre: 'Restaurer cette sauvegarde ?', texte: `Le fichier contient ${pluriel(d.clients.length, 'client')} et ${pluriel(d.opps.length, 'dossier')}. Les données actuelles seront remplacées.`, ok: 'Restaurer' })) modifier('Sauvegarde restaurée', () => { S = normaliser(d); }, { ic: 'importer' });
    });
    inp.click();
  },
  demo: async () => { if (await confirmer({ titre: 'Charger des données fictives ?', texte: 'Pour découvrir l’outil : 40 clients inventés, des dossiers, des bons. Un bandeau vous rappellera de les effacer avant de travailler pour de bon.', ok: 'Charger' })) { const avant = JSON.stringify(S); genererDemo(); sauver(); rafraichir(); toast('Données fictives chargées', { action: { lib: 'Annuler', fn: () => { S = JSON.parse(avant); sauver(); rafraichir(); } } }); } },
  vider: async () => { if (await confirmer({ titre: 'Repartir de zéro ?', texte: 'Tous les clients, dossiers, bons et relances sont effacés de ce navigateur. Pensez à exporter d’abord.', ok: 'Tout effacer', danger: true })) { const r = S.reglages; const avant = JSON.stringify(S); S = etatVierge(); S.reglages = r; sauver(); rafraichir(); toast('Base vide, prête à servir', { action: { lib: 'Annuler', fn: () => { S = JSON.parse(avant); sauver(); rafraichir(); } } }); } },
  simuler: () => {
    const pr = ['Arthur', 'Baptiste', 'Gabriel', 'Raphaël', 'Louis', 'Nathan', 'Paul', 'Victor'], no = ['Delpech', 'Bourdet', 'Caussade', 'Lagarde', 'Marquès', 'Séguy', 'Blanc', 'Teyssier'];
    const p = pr[Math.floor(Math.random() * pr.length)], n = no[Math.floor(Math.random() * no.length)];
    const payload = { id: 2000 + Math.floor(Math.random() * 8000), sujet: Math.random() < 0.75 ? 'sortie' : 'bon', date: plusJours(AUJ(), 20 + Math.floor(Math.random() * 90)), jours: 1, pecheurs: 1 + Math.floor(Math.random() * 3), accomp: 0, nom: p + ' ' + n, tel: '06 ' + [0, 0, 0, 0].map(() => pad(10 + Math.floor(Math.random() * 89))).join(' '), email: (p + '.' + n).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + '@exemple.fr', contact: 'tel', message: 'Demande envoyée depuis la page « Pêche du silure à Albi ».', page: '/peche-silure-albi/', recu_le: maintenant() };
    const r = modifier('Demande reçue du site : ' + payload.nom, () => recevoirDemandeSite(payload, 'site'), { sous: 'Elle est dans le tunnel, rappel planifié demain', ic: 'globe' });
    dernierDeplace = r.opp.id;
  },
  plus: () => { const f = $('.feuille-plus'); f.classList.toggle('ouvert'); },
  recherche: () => ouvrirPalette()
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) { if (!e.target.closest('.feuille-plus,[data-tab="plus"]')) fermerFeuille(); return; }
  if (el.closest('.fenetre') && el.dataset.act === 'client') { /* lien vers une fiche depuis une fenêtre */ }
  ACTIONS[el.dataset.act]?.(el, e);
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (f.id === 'ajout-tache') { e.preventDefault(); const d = donnees(f); modifier('Relance ajoutée', () => creerTache({ titre: d.titre.trim(), echeance: plusJours(AUJ(), +d.echeance), clientId: d.client || null, type: 'appel' }), { ic: 'relances' }); setTimeout(() => $('#ajout-tache input')?.focus(), 50); }
  if (f.id === 'note-rapide') { e.preventDefault(); const d = donnees(f); const c = client(voletClient); modifier('Échange noté', () => { interagir(c.id, d.type, d.resume.trim()); journaliser('note', TYPES_INTER[d.type].nom + ' noté : ' + nomC(c), c.id, XP.note); }, { sous: '+' + XP.note + ' XP', ic: TYPES_INTER[d.type].ic }); setTimeout(() => $('#note-rapide input')?.focus(), 50); }
  if (f.id === 'form-client') {
    e.preventDefault(); const d = donnees(f); const c = client(voletClient);
    if (nomRempli(f)) modifier('Fiche enregistrée', () => enregistrerFiche(c, d), { ic: 'personne' });
  }
  if (f.id === 'form-reglages') {
    e.preventDefault(); if (!reglagesMailsValides(f)) return; reglagesEnCours = false; const d = donnees(f); const n = (k, def) => (Number.isFinite(+d[k]) && d[k] !== '' ? Math.max(0, +d[k]) : def);
    modifier('Réglages enregistrés', () => {
      const r = S.reglages; r.guide = d.guide.trim() || r.guide; r.tel = d.tel.trim(); r.entreprise = d.entreprise.trim() || r.entreprise;
      if ('ml-logo' in d) r.mails = lireReglagesMails(f);
      r.tarifs = { solo: n('t-solo', r.tarifs.solo), duo: n('t-duo', r.tarifs.duo), groupe: n('t-groupe', r.tarifs.groupe), acc: n('t-acc', r.tarifs.acc) };
      r.objectifs = { ca: n('o-ca', r.objectifs.ca) || 1, sorties: n('o-sorties', r.objectifs.sorties) || 1, avis: n('o-avis', r.objectifs.avis) || 1 };
      r.validiteBons = clamp(n('validite', 12), 1, 36); r.conservationProspects = clamp(n('conservation', 36), 6, 60);
      r.delais = { rappel: clamp(Math.round(n('d-rappel', 1)), 1, 7), relance: clamp(Math.round(n('d-relance', 4)), 1, 30), reveil: clamp(Math.round(n('d-reveil', 10)), 3, 36), perdus: clamp(Math.round(n('d-perdus', 6)), 1, 18), sauvegarde: clamp(Math.round(n('d-sauvegarde', 7)), 1, 60) };
    }, { ic: 'reglages' });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'rech-clients') { fClients.q = e.target.value; $('#liste-clients').innerHTML = tableClients(); }
});
document.addEventListener('change', (e) => { if (e.target.name === 'activite-client') changerEtiquette(e.target.value); if (e.target.id === 'tri-clients') { fClients.tri = e.target.value; $('#liste-clients').innerHTML = tableClients(); } });

/* ── Tunnel : glisser-déposer (souris immédiat, doigt après un appui long) ── */
let glisse = null;
function finirGlisse() { if (!glisse) return; clearTimeout(glisse.minuteur); $$('.survol').forEach((x) => x.classList.remove('survol')); document.body.classList.remove('glisse-actif'); glisse = null; }
function demarrerGlisse(x, y) {
  const g = glisse; const r = g.carte.getBoundingClientRect();
  const v = g.carte.cloneNode(true); v.classList.add('vole'); v.removeAttribute('tabindex');
  Object.assign(v.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px', transition: 'box-shadow .3s' });
  document.body.append(v); g.vole = v; g.actif = true; g.x0 = x; g.y0 = y;
  g.carte.classList.add('fantome'); document.body.classList.add('glisse-actif');
  bougerGlisse(x, y);
}
function bougerGlisse(x, y) {
  const g = glisse; g.vole.style.transform = `translate3d(${x - g.x0}px,${y - g.y0}px,0) rotate(2deg) scale(1.03)`;
  const cible = document.elementFromPoint(x, y)?.closest('.colonne,.zone-perdue');
  if (cible !== g.cible) { g.cible?.classList.remove('survol'); cible?.classList.add('survol'); g.cible = cible; }
  const k = $('.kanban'); if (k) { const r = k.getBoundingClientRect(); if (x < r.left + 60) k.scrollLeft -= 14; else if (x > r.right - 60) k.scrollLeft += 14; }
  if (y < 90) scrollBy(0, -12); else if (y > innerHeight - 90) scrollBy(0, 12);
}
document.addEventListener('pointerdown', (e) => {
  const carte = e.target.closest?.('.fiche-k'); if (!carte || e.target.closest('button,a') || e.button > 0 || carte.classList.contains('vole')) return;
  glisse = { carte, id: carte.dataset.opp, sx: e.clientX, sy: e.clientY, tactile: e.pointerType !== 'mouse', actif: false };
  if (glisse.tactile) glisse.minuteur = setTimeout(() => { if (glisse && !glisse.actif) { demarrerGlisse(glisse.sx, glisse.sy); navigator.vibrate?.(10); } }, 300);
});
document.addEventListener('pointermove', (e) => {
  if (!glisse) return; const d = Math.hypot(e.clientX - glisse.sx, e.clientY - glisse.sy);
  if (!glisse.actif) { if (glisse.tactile) { if (d > 8) finirGlisse(); return; } if (d < 6) return; demarrerGlisse(e.clientX, e.clientY); }
  bougerGlisse(e.clientX, e.clientY);
}, { passive: true });
document.addEventListener('pointerup', () => {
  if (!glisse) return; const g = glisse;
  if (!g.actif) { finirGlisse(); const o = opp(g.id); if (o) ouvrirClient(o.clientId, 'dossiers'); return; }
  const cible = g.cible?.dataset.etape; const o = opp(g.id); const v = g.vole; finirGlisse();
  if (o && cible && cible !== o.etape) { v.remove(); versEtape(o, cible); if (!$('.fenetre-fond')) return; g.carte.classList.remove('fantome'); return; }
  v.style.transition = 'transform .4s var(--ease), opacity .3s'; v.style.transform = 'none';
  setTimeout(() => { v.remove(); g.carte.classList.remove('fantome'); }, 380);
});
document.addEventListener('pointercancel', () => { if (glisse?.vole) { glisse.vole.remove(); glisse.carte.classList.remove('fantome'); } finirGlisse(); });
document.addEventListener('touchmove', (e) => { if (glisse?.actif) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('.fiche-k')) e.preventDefault(); });
function brancherKanban() {
  if (dernierDeplace) { const c = $(`.fiche-k[data-opp="${dernierDeplace}"]`); if (c) { c.classList.add('entre'); c.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: REDUIT ? 'auto' : 'smooth' }); } dernierDeplace = null; }
}

/* ── Clavier ── */
document.addEventListener('keydown', (e) => {
  const saisie = e.target.closest?.('input,textarea,select,[contenteditable]');
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !saisie)) { e.preventDefault(); ouvrirPalette(); return; }
  if (e.key === 'Escape') { if (pileFenetres.length) pileFenetres[pileFenetres.length - 1](); else if ($('.volet.ouvert')) fermerVolet(); else fermerFeuille(); return; }
  if (e.key === 'Enter' && e.target.classList?.contains('fiche-k')) { const o = opp(e.target.dataset.opp); if (o) ouvrirClient(o.clientId, 'dossiers'); }
  if (!saisie && !e.metaKey && !e.ctrlKey && !e.altKey && !pileFenetres.length && e.key === 'n') { e.preventDefault(); ouvrirDemande(); }
});

/* ── Démarrage ── */
function demarrer() {
  if (!S) S = charger(); if (!S) { S = etatVierge(); sauver(); } // départ à vide : les données fictives ne se chargent qu'à la demande
  const ray = $('.rayons'); if (ray && !REDUIT) for (let k = 0; k < 11; k++) { const b = document.createElement('b'); b.style.left = 12 + k * 8 + Math.random() * 4 + '%'; b.style.setProperty('--a', (-18 + k * 3.4).toFixed(1) + 'deg'); b.style.animationDelay = -k * 1.7 + 's'; b.style.animationDuration = 11 + (k % 4) * 3 + 's'; ray.append(b); }
  $('.voile').addEventListener('click', fermerVolet);
  addEventListener('hashchange', afficher);
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { majNav(); placerSouligne(); }, 120); });
  afficher();
  try { const id = sessionStorage.getItem('ds-crm-fiche'); sessionStorage.removeItem('ds-crm-fiche'); if (id && client(id)) setTimeout(() => ouvrirClient(id, 'infos'), 350); } catch (e) { /* rien */ }
  if (SITE) setTimeout(() => synchroniserSite(true), 500); // à chaque ouverture, les nouveautés du site arrivent seules
}
