/* ──────────────────────────────────────────────────────────────
   Vues : chaque fonction renvoie le HTML d'un écran.
   ────────────────────────────────────────────────────────────── */
const parEcheance = (a, b) => a.echeance.localeCompare(b.echeance) || a.creeLe.localeCompare(b.creeLe);
const vide = (txt, ic = 'vague') => `<div class="vide">${I(ic)}${txt}</div>`;

function ligneTache(t) {
  const auj = AUJ(); const c = t.clientId ? client(t.clientId) : null;
  const retard = !t.faite && t.echeance < auj;
  const quand = t.faite ? 'Faite ' + relatif(t.faiteLe) : retard ? 'En retard · ' + relatif(t.echeance) : t.echeance === auj ? "Aujourd'hui" : relatif(t.echeance);
  return `<div class="tache${t.faite ? ' faite' : ''}" data-tache="${t.id}">
    <button type="button" class="coche" data-act="cocher" data-id="${t.id}" aria-label="${t.faite ? 'Rouvrir' : 'Marquer comme faite'}"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>
    <div class="txt"><b>${esc(t.titre)}</b><div class="meta"><span class="${retard ? 'retard' : ''}">${quand}</span>
      ${c ? `<button type="button" data-act="client" data-id="${c.id}">${esc(nomC(c))}</button>` : ''}
      ${c?.tel && !t.faite && ['appel', 'avis', 'bon'].includes(t.type) ? `<a href="tel:${esc(normTel(c.tel))}">Appeler</a>` : ''}
      <span class="puce">${TYPES_TACHE[t.type] || 'Autre'}</span></div></div>
    ${t.faite ? '' : `<div class="actions-t"><button type="button" class="btn btn--verre btn--icone" style="width:32px;height:32px" data-act="reporter" data-id="${t.id}" title="Reporter à demain" aria-label="Reporter à demain">${I('calendrier')}</button><button type="button" class="btn btn--verre btn--icone" style="width:32px;height:32px" data-act="suppr-tache" data-id="${t.id}" title="Supprimer" aria-label="Supprimer">${I('corbeille')}</button></div>`}
  </div>`;
}
function tendance(v, ref, lib) {
  if (!ref) return '';
  const d = Math.round(((v - ref) / ref) * 100);
  return `<span class="tendance${d < 0 ? ' bas' : ''}">${d >= 0 ? '+' : ''}${d} % ${lib}</span>`;
}

/* ═════════ Tableau de bord ═════════ */
function vAccueil() {
  const auj = AUJ(), m = moisDe(auj), st = statsMois(m), stA = statsMois(moisDecale(m, -12)), ob = S.reglages.objectifs, tt = tauxTransformation();
  const h = new Date().getHours(); const salut = h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
  const aFaire = S.taches.filter((t) => !t.faite && t.echeance <= auj).sort(parEcheance);
  const semaine = S.opps.filter((o) => o.sujet === 'sortie' && o.etape === 'confirmee' && o.dateSortie >= auj && o.dateSortie <= plusJours(auj, 7));
  const attente = S.opps.filter((o) => o.etape === 'demande'); const hors48 = attente.filter((o) => heuresDepuis(o.creeLe) > 48);
  const fete = fetesAVenir()[0]; const ev = EVENEMENTS[fete.id];
  const moisNom = parse(auj).toLocaleDateString('fr-FR', { month: 'long' });
  const anPasse = parse(plusJours(auj, -365)).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });

  const hero = `<section class="carte accueil-hero"><img class="hero-silure" src="__SILURE__" alt="">
    <div><span class="sur-titre">${dateLongue(auj)}</span>
      <h2>${salut} ${esc(S.reglages.guide)}${fete.j <= 60 ? `, <em>${ev.nom}</em> dans ${pluriel(fete.j, 'jour')}.` : '.'}</h2>
      <p>Vous avez <strong>${pluriel(aFaire.length, 'relance')}</strong> à traiter, <strong>${pluriel(semaine.length, 'sortie')}</strong> dans les 7 prochains jours et <strong>${pluriel(attente.length, 'demande')}</strong> en attente de réponse.${hors48.length ? ` <span class="ambre">${hors48.length > 1 ? hors48.length + ' dépassent' : 'Une dépasse'} la promesse de rappel sous 48 h.</span>` : ''}</p>
    </div>
    <div class="actions"><button type="button" class="btn btn--plein" data-act="demande"><span>${I('plus')}Nouvelle demande</span></button><a class="btn btn--verre" href="#relances"><span>${I('relances')}Mes relances</span></a></div>
  </section>`;

  const cadran = (p, centre, c, titre, gros, tend) => `<div class="carte cadran">${anneau(p, centre, c)}<div class="cadran-txt"><h3>${titre}</h3><div class="gros">${gros}</div>${tend}</div></div>`;
  const pc = (v, o) => Math.round((v / (o || 1)) * 100);
  const cadrans = `<section class="grille g-4">
    ${cadran(st.ca / ob.ca, compte(pc(st.ca, ob.ca), 'pc'), 'var(--ambre)', `Chiffre d’affaires de ${moisNom}`, `${compte(st.ca, 'euro')} <small>/ ${euros(ob.ca)}</small>`, tendance(st.ca, stA.ca, 'sur un an'))}
    ${cadran(st.sorties / ob.sorties, compte(st.sorties) + '<small>sorties</small>', 'var(--halo)', 'Sorties du mois', `${compte(st.sorties)} <small>/ ${ob.sorties}</small>`, tendance(st.sorties, stA.sorties, 'sur un an'))}
    ${cadran(tt.taux, compte(Math.round(tt.taux * 100), 'pc'), 'var(--sauge)', 'Demandes transformées', `${tt.gagnees} <small>/ ${tt.decidees} · 12 mois</small>`, '')}
    ${cadran(st.avis / ob.avis, compte(st.avis) + '<small>avis</small>', '#F3F5F1', 'Avis Google demandés', `${compte(st.avis)} <small>/ ${ob.avis}</small>`, '')}
  </section>`;

  const prochaines = S.opps.filter((o) => o.sujet === 'sortie' && o.etape === 'confirmee' && o.dateSortie >= auj).sort((a, b) => a.dateSortie.localeCompare(b.dateSortie)).slice(0, 5);
  const blocSorties = `<div class="carte"><div class="carte-tete"><h2>Prochaines sorties</h2><a class="lien" href="#tunnel">Tunnel ${I('fleche')}</a></div>
    <div class="liste">${prochaines.map((o) => { const c = client(o.clientId); const d = parse(o.dateSortie); const j = ecart(auj, o.dateSortie);
      return `<button type="button" class="ligne" data-act="client" data-id="${c.id}"><span class="date-bloc"><small>${jourSemaine(o.dateSortie)}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</small></span>
      <span class="txt"><b>${esc(nomC(c))}</b><small>${formule(o)} · ${esc(o.lieu || (SECTEURS.length ? 'Lieu à définir' : 'Séjour en Espagne'))}</small></span><span class="fin">${o.bonId ? 'Bon cadeau' : euros(o.montant)}<small>${j === 0 ? "aujourd'hui" : j === 1 ? 'demain' : 'J-' + j}</small></span></button>`; }).join('') || vide('Aucune sortie confirmée pour l’instant.', 'calendrier')}</div></div>`;

  const blocTaches = `<div class="carte"><div class="carte-tete"><h2>À faire aujourd’hui</h2>${aFaire.length ? `<span class="puce puce--ambre">${aFaire.length}</span>` : ''}<a class="lien" href="#relances">Toutes les relances ${I('fleche')}</a></div>
    <div class="liste">${aFaire.slice(0, 6).map(ligneTache).join('') || vide('Tout est à jour. Belle journée sur l’eau.', 'coche')}</div>
    ${aFaire.length > 6 ? `<p class="discret" style="margin-top:10px">Et ${aFaire.length - 6} autres dans Relances.</p>` : ''}</div>`;

  const mois = []; for (let k = 11; k >= 0; k--) mois.push(moisDecale(m, -k));
  const cas = mois.map((x) => statsMois(x).ca); const max = Math.max(...cas, 1); const total = cas.reduce((a, b) => a + b, 0);
  const histo = `<div class="carte"><div class="carte-tete"><h2>Chiffre d’affaires, 12 derniers mois</h2><span class="discret" style="margin-left:auto">${euros(total)} au total</span></div>
    <div class="histo" role="img" aria-label="Histogramme du chiffre d'affaires mensuel">${mois.map((x, k) => { const p = cas[k] / max; const lib = new Date(+x.slice(0, 4), +x.slice(5) - 1, 1).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
      return `<div class="col${k === 11 ? ' actuel' : ''}" tabindex="0"><div class="zone" style="--h:${(p * 100).toFixed(1)}%"><span class="info">${euros(cas[k])}</span><div class="barre-h" data-sy="1"></div></div><small>${lib}</small></div>`; }).join('')}</div></div>`;

  const debut = plusJours(fete.date, -75), debutA = plusJours(debut, -365), finA = plusJours(fete.date, -365), aujA = plusJours(auj, -365);
  const vendus = S.bons.filter((b) => b.evenement === fete.id && b.emisLe >= debut && b.emisLe <= auj);
  const memeDateA = S.bons.filter((b) => b.evenement === fete.id && b.emisLe >= debutA && b.emisLe <= aujA).length;
  const totalA = S.bons.filter((b) => b.evenement === fete.id && b.emisLe >= debutA && b.emisLe <= finA).length;
  const expirent = S.bons.filter((b) => statutBon(b) === 'bientot');
  const saison = `<div class="carte saison"><div class="carte-tete" style="margin-bottom:6px"><span class="sur-titre">Prochaine fête</span></div>
    <h2 style="font-size:1.3rem">${ev.nom}</h2><div class="compte"><b>${fete.j}</b><span class="discret">${fete.j > 1 ? 'jours' : 'jour'} · ${dateCourte(fete.date)}</span></div>
    <p style="font-size:.84rem;color:var(--texte-2)"><strong style="color:var(--ecume);font-weight:600">${pluriel(vendus.length, 'bon vendu', 'bons vendus')}</strong> cette saison${totalA ? ` · ${memeDateA} à la même date l’an dernier, ${totalA} au total` : ''}.</p>
    ${totalA ? `<div class="barre-prog" style="--c:${ev.c}"><i data-sx="${clamp(vendus.length / totalA, 0, 1)}"></i></div>` : ''}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button type="button" class="btn btn--ambre btn--petit" data-act="bon-nouveau" data-ev="${fete.id}"><span>${I('cadeau')}Émettre un bon ${ev.nom}</span></button></div>
    ${expirent.length ? `<a href="#bons" class="alerte alerte--ambre" style="margin-top:14px;text-decoration:none">${I('alerte')}<span>${pluriel(expirent.length, 'bon expire', 'bons expirent')} d’ici 60 jours : prévenez les bénéficiaires.</span></a>` : ''}</div>`;

  const actifs = ETAPES.slice(0, 3).map((e) => { const l = S.opps.filter((o) => o.etape === e.id); return { e, n: l.length, v: l.reduce((a, o) => a + (o.bonId ? 0 : o.montant), 0) }; });
  const maxN = Math.max(...actifs.map((a) => a.n), 1);
  const tunnel = `<div class="carte"><div class="carte-tete"><h2>Dossiers en cours</h2><a class="lien" href="#tunnel">Ouvrir le tunnel ${I('fleche')}</a></div>
    <div class="mini-tunnel">${actifs.map((a) => `<a class="mt-ligne" href="#tunnel"><span>${a.e.nom}</span><span class="piste"><i style="--c:${a.e.c}" data-sx="${a.n / maxN}"></i></span><span class="fin">${a.n} · ${euros(a.v)}</span></a>`).join('')}</div></div>`;

  const sr = serie(); const jours = joursActifs();
  const blocSerie = `<div class="carte"><div class="carte-tete"><h2>Série en cours</h2><a class="lien" href="#progression">Progression ${I('fleche')}</a></div>
    <div style="display:flex;align-items:baseline;gap:10px"><b style="font-size:2.4rem;font-weight:800;letter-spacing:-.05em;color:var(--ambre);line-height:1">${sr.n}</b><span class="discret">${sr.n > 1 ? 'jours actifs d’affilée' : 'jour actif'} · record ${sr.record}</span></div>
    <div class="serie-jours" aria-hidden="true">${Array.from({ length: 14 }, (_, k) => { const d = plusJours(auj, k - 13); return `<i class="${jours.has(d) ? 'ok' : ''}${d === auj ? ' auj' : ''}" title="${dateCourte(d)}"></i>`; }).join('')}</div>
    <p class="discret" style="margin-top:12px">${sr.faitAujourdhui ? 'Journée validée. Votre série continue.' : 'Une relance faite ou une étape franchie aujourd’hui, et la série passe à ' + (sr.n + 1) + '.'}</p></div>`;

  const vierge = !S.clients.length && !S.opps.length && !S.bons.length;
  const ds = S.meta.derniereSauvegarde; const jSauv = ds ? ecart(ds.slice(0, 10), auj) : null;
  let bandeau = '';
  if (S.meta.demo) bandeau = `<div class="alerte alerte--ambre bandeau">${I('alerte')}<span><b>Données fictives.</b> Rien de tout cela n’est réel : effacez-les avant de travailler pour de bon.</span><button type="button" class="btn btn--ambre btn--petit" data-act="vider"><span>Repartir de zéro</span></button></div>`;
  else if (!NUAGE && !vierge && (jSauv === null || jSauv >= delai('sauvegarde'))) bandeau = `<div class="alerte alerte--ambre bandeau">${I('alerte')}<span><b>${jSauv === null ? 'Aucune sauvegarde pour l’instant.' : 'Dernière sauvegarde il y a ' + pluriel(jSauv, 'jour') + '.'}</b> Vos données ne vivent que dans ce navigateur : un nettoyage ou une panne, et tout disparaît.</span><button type="button" class="btn btn--ambre btn--petit" data-act="export-json"><span>${I('telecharger')}Sauvegarder</span></button></div>`;
  const accueilVide = vierge ? `<section class="carte demarrage"><span class="sur-titre">Pour bien démarrer</span><h2>Votre base est vide, c’est normal.</h2>
    <ol><li><b>Récupérez les demandes du site.</b> ${SITE || NUAGE ? 'Elles arrivent seules à chaque ouverture du CRM ; bouton « Synchroniser » pour forcer.' : 'Dans WordPress, menu Demandes, bouton « Exporter pour le CRM », puis importez le fichier ici.'}</li><li><b>Ou saisissez la prochaine demande</b> reçue par téléphone : elle part dans le tunnel avec son rappel.</li><li><b>Sauvegardez chaque semaine</b> (Réglages › Sauvegarde). Le CRM vous le rappellera.</li></ol>
    <div class="boutons">${SITE || NUAGE ? `<button type="button" class="btn btn--plein" data-act="sync-site"><span>${I('globe')}Synchroniser avec le site</span></button>` : `<button type="button" class="btn btn--plein" data-act="import-json"><span>${I('importer')}Importer un fichier</span></button>`}<button type="button" class="btn btn--verre" data-act="demande"><span>${I('plus')}Nouvelle demande</span></button><button type="button" class="btn btn--verre btn--petit" data-act="demo"><span>Découvrir avec des données fictives</span></button></div></section>` : '';
  return bandeau + hero + accueilVide + cadrans + `<section class="grille g-main"><div class="pile">${blocTaches}${histo}</div><div class="pile">${blocSorties}${saison}</div></section><section class="grille g-2">${tunnel}${blocSerie}</section>`;
}

/* ═════════ Tunnel de vente ═════════ */
let filtreTunnel = 'tous';
function ficheK(o) {
  const c = client(o.clientId); const auj = AUJ();
  let alerte = '';
  if (o.etape === 'demande') { const h = heuresDepuis(o.creeLe); alerte = h > 48 ? `<span class="puce puce--corail">${I('alerte')}48 h dépassées</span>` : `<span class="puce">${h < 24 ? 'il y a ' + Math.max(1, Math.round(h)) + ' h' : relatif(o.creeLe)}</span>`; }
  if (o.etape === 'echange') { const d = ecart(o.etapeLe.slice(0, 10), auj); alerte = d > 5 ? `<span class="puce puce--ambre">sans nouvelles · ${d} j</span>` : `<span class="puce">${relatif(o.etapeLe)}</span>`; }
  if (o.etape === 'confirmee' && o.dateSortie) { const j = ecart(auj, o.dateSortie); alerte = `<span class="puce puce--halo">${j === 0 ? "aujourd'hui" : j < 0 ? 'à clôturer' : 'J-' + j}</span>`; }
  if (o.etape === 'realisee' && o.sujet !== 'sortie') alerte = '<span class="puce puce--halo">bon émis</span>';
  else if (o.etape === 'realisee') alerte = o.avisDemande ? '<span class="puce">avis demandé</span>' : '<span class="puce puce--ambre">avis à demander</span>';
  if (o.etape === 'fidelisation') alerte = o.avisRecu ? `<span class="puce puce--halo">${I('etoile')}avis reçu</span>` : o.avisDemande ? '<span class="puce">avis demandé</span>' : '<span class="puce puce--ambre">avis à demander</span>';
  const quand = o.dateSortie ? jourSemaine(o.dateSortie) + ' ' + dateCourte(o.dateSortie) : o.dateSouhaitee ? 'souhaitée ' + dateCourte(o.dateSouhaitee) : 'date libre';
  const i = rangEtape(o.etape); const suiv = ETAPES[i + 1];
  let bouton = '';
  const etoile = (act, lib) => `<button type="button" class="avancer" data-act="${act}" data-id="${o.id}" title="${lib}" aria-label="${lib}">${I('etoile')}</button>`;
  if (o.sujet === 'sortie' && o.etape === 'fidelisation' && !o.avisRecu) bouton = o.avisDemande ? etoile('avis-recu', 'Avis reçu : le noter') : mailPossible(o, c) ? etoile('mail-avis', 'Envoyer le remerciement et la demande d’avis') : etoile('avis', 'Noter l’avis comme demandé');
  else if (o.sujet === 'sortie' && o.etape === 'realisee' && !o.avisDemande && mailPossible(o, c)) bouton = etoile('avancer', 'Remercier et demander un avis');
  else if (o.sujet === 'sortie' && o.etape === 'realisee' && !o.avisDemande) bouton = `<button type="button" class="avancer" data-act="avis" data-id="${o.id}" title="Demander un avis Google" aria-label="Demander un avis Google">${I('etoile')}</button>`;
  else if (suiv && (o.sujet === 'sortie' || i < 2)) bouton = `<button type="button" class="avancer" data-act="avancer" data-id="${o.id}" title="Passer à « ${suiv.nom} »" aria-label="Passer à ${suiv.nom}">${I('fleche')}</button>`;
  return `<article class="fiche-k" data-opp="${o.id}" tabindex="0" aria-label="${esc(nomC(c))}, ${esc(etape(o.etape).nom)}">
    <div class="haut">${avatar(c)}<b>${esc(nomC(c))}</b></div>
    <div class="details">${o.sujet !== 'sortie' ? `<span class="puce puce--ambre">${SUJETS[o.sujet]}</span>` : ''}${o.sujet !== 'question' ? `<span>${I('personne')}${formule(o)}</span>` : ''}${o.devis?.nuits ? `<span>${I('plus')}nuit ${esc(o.devis.nuits)}</span>` : ''}<span>${I('calendrier')}${quand}</span>${o.paiements?.length ? (() => { const p = o.paiements.reduce((a, x) => a + x.montant, 0); return `<span class="halo">${I('coche')}${p >= o.montant ? 'Payé en ligne' : 'Acompte ' + euros(p)}</span>`; })() : ''}${o.lieu ? `<span>${I('lieu')}${esc(o.lieu)}</span>` : ''}</div>
    <div class="bas"><span class="montant">${o.bonId ? 'Bon cadeau' : o.sujet === 'question' ? '' : euros(o.montant)}</span>${alerte}${bouton}</div>
  </article>`;
}
function vTunnel() {
  const auj = AUJ(); const ok = (o) => filtreTunnel === 'tous' || o.sujet === filtreTunnel;
  const actifs = S.opps.filter((o) => ['demande', 'echange', 'confirmee'].includes(o.etape) && !o.bonId);
  const valeur = actifs.reduce((a, o) => a + o.montant, 0), pond = actifs.reduce((a, o) => a + o.montant * etape(o.etape).proba, 0);
  const dr = delaiReponse();
  const delai = dr.moy < 24 ? Math.round(dr.moy) + ' h' : (dr.moy / 24).toFixed(1).replace('.', ',') + ' j';
  const limite = plusJours(auj, -45);
  const cols = ETAPES.map((e) => {
    let l = S.opps.filter((o) => o.etape === e.id && ok(o)); let caches = 0;
    if (['realisee', 'fidelisation'].includes(e.id)) { const t = l.length; l = l.filter((o) => (o.etapeLe || '').slice(0, 10) >= limite); caches = t - l.length; }
    const tri = { demande: (a, b) => a.creeLe.localeCompare(b.creeLe), echange: (a, b) => a.etapeLe.localeCompare(b.etapeLe), confirmee: (a, b) => (a.dateSortie || '9').localeCompare(b.dateSortie || '9'), realisee: (a, b) => b.etapeLe.localeCompare(a.etapeLe), fidelisation: (a, b) => b.etapeLe.localeCompare(a.etapeLe) }[e.id];
    l.sort(tri);
    const somme = l.reduce((a, o) => a + (o.bonId ? 0 : o.montant), 0);
    return `<section class="colonne" data-etape="${e.id}" aria-label="${e.nom}"><div class="colonne-tete" style="--c:${e.c}"><i></i><b>${e.nom}</b><span>${l.length} · ${euros(somme)}</span></div>
      <div class="colonne-corps">${l.map(ficheK).join('') || `<p class="vide" style="padding:18px 6px">Glissez un dossier ici.</p>`}</div>
      ${caches ? `<p class="discret" style="padding:10px 6px 2px">+ ${caches} plus ancien${caches > 1 ? 's' : ''}, visibles dans les fiches clients.</p>` : ''}</section>`;
  }).join('');
  const nb = (s) => S.opps.filter((o) => o.sujet === s && !['realisee', 'fidelisation', 'perdue'].includes(o.etape)).length;
  const perdues = S.opps.filter((o) => o.etape === 'perdue' && o.etapeLe.slice(0, 10) >= plusJours(auj, -90));
  return `<section class="tunnel-tete">
      <div class="carte kpi"><small>En cours</small><b>${compte(valeur, 'euro')}</b><span>${actifs.length} dossiers ouverts</span></div>
      <div class="carte kpi"><small>Pondéré</small><b>${compte(pond, 'euro')}</b><span>selon la probabilité de chaque étape</span></div>
      <div class="carte kpi"><small>Délai de rappel</small><b style="color:${dr.moy > 48 ? '#f4b9aa' : 'var(--halo)'}">${dr.n ? delai : '–'}</b><span>${dr.n ? `${dr.dans48} sur ${dr.n} en moins de 48 h` : 'pas encore de données'}</span></div>
    </section>
    <div class="outils"><div class="filtres" style="margin:0">${[['tous', 'Tous'], ['sortie', 'Sorties'], ['bon', 'Bons cadeaux'], ['question', 'Questions']].map(([k, l]) => `<button type="button" class="filtre" data-act="filtre-tunnel" data-v="${k}" aria-pressed="${filtreTunnel === k}">${l}${k !== 'tous' ? `<span>${nb(k)}</span>` : ''}</button>`).join('')}</div>
      <button type="button" class="btn btn--plein" style="margin-left:auto" data-act="demande"><span>${I('plus')}Nouvelle demande</span></button></div>
    <div class="kanban">${cols}</div>
    <div class="zone-perdue" data-etape="perdue">${I('corbeille')}Glisser ici un dossier perdu${perdues.length ? ` · ${perdues.length} sur 90 jours (${[...new Set(perdues.map((o) => o.motifPerte))].slice(0, 3).join(', ')})` : ''}</div>`;
}

/* ═════════ Clients ═════════ */
const fClients = { q: '', seg: 'tous', tri: 'recent' };
const SEGMENTS = [['tous', 'Tous'], ['prospect', 'Prospects'], ['client', 'Clients'], ['fidele', 'Fidèles'], ['offreur', 'Offreurs de bons'], ['relancer', 'À relancer'], ['reveiller', 'À réveiller']];
function vClients() {
  const stats = new Map(S.clients.map((c) => [c.id, statsClient(c)]));
  const n = (s) => s === 'tous' ? S.clients.length : S.clients.filter((c) => stats.get(c.id).segs.includes(s)).length;
  return `<div class="outils"><label class="champ-rech">${I('recherche')}<input id="rech-clients" type="search" placeholder="Nom, ville, téléphone, e-mail…" value="${esc(fClients.q)}" aria-label="Rechercher un client" autocomplete="off"></label>
      <div class="champ" style="width:190px"><select id="tri-clients" aria-label="Trier">${[['recent', 'Dernier contact'], ['nom', 'Nom'], ['ca', 'Chiffre d’affaires']].map(([k, l]) => `<option value="${k}"${fClients.tri === k ? ' selected' : ''}>Tri : ${l}</option>`).join('')}</select></div>
      <button type="button" class="btn btn--plein" data-act="client-nouveau"><span>${I('plus')}Nouveau client</span></button></div>
    <div class="filtres">${SEGMENTS.map(([k, l]) => `<button type="button" class="filtre" data-act="seg" data-v="${k}" aria-pressed="${fClients.seg === k}">${l}<span>${n(k)}</span></button>`).join('')}</div>
    <div class="carte" style="padding:12px"><div class="tableau" id="liste-clients">${tableClients(stats)}</div></div>`;
}
function tableClients(stats = new Map(S.clients.map((c) => [c.id, statsClient(c)]))) {
  const q = fClients.q.trim().toLowerCase(); const qt = normTel(q);
  let l = S.clients.filter((c) => (fClients.seg === 'tous' || stats.get(c.id).segs.includes(fClients.seg)) && (!q || [c.prenom + ' ' + c.nom, c.nom + ' ' + c.prenom, c.societe, c.email, c.cp, c.ville, c.tel, c.tags.join(' ')].join(' ').toLowerCase().includes(q) || (qt.length > 3 && normTel(c.tel).includes(qt))));
  const tri = { recent: (a, b) => stats.get(b.id).dernier.localeCompare(stats.get(a.id).dernier), nom: (a, b) => nomTri(a).localeCompare(nomTri(b), 'fr'), ca: (a, b) => stats.get(b.id).ca - stats.get(a.id).ca }[fClients.tri];
  l.sort(tri);
  const lib = { prospect: ['Prospect', ''], client: ['Client', 'puce--halo'], fidele: ['Fidèle', 'puce--plein'], offreur: ['Offre des bons', 'puce--ambre'], relancer: ['À relancer', 'puce--corail'], reveiller: ['À réveiller', 'puce--ambre'] };
  const tete = `<div class="t-ligne t-tete" aria-hidden="true"><span>Client</span><span>Ville</span><span class="c-derniere">Dernier contact</span><span class="num">Sorties</span><span class="num">CA</span><span style="text-align:right">Statut</span></div>`;
  if (!l.length) return tete + vide(q ? 'Aucun client ne correspond à « ' + esc(fClients.q) + ' ».' : 'Aucun client dans ce segment.', 'clients');
  return tete + l.slice(0, 200).map((c) => { const st = stats.get(c.id);
    return `<button type="button" class="t-ligne" data-act="client" data-id="${c.id}"><span class="qui">${avatar(c)}<span style="min-width:0"><b>${esc(nomC(c))}</b><small>${esc(c.tel || c.email || 'Pas de coordonnées')}</small></span></span>
      <span>${esc(c.ville || '–')}</span><span class="c-derniere">${st.dernier ? relatif(st.dernier) : '–'}</span><span class="num">${st.realisees.length}${st.aVenir.length ? ` <small class="ambre">+${st.aVenir.length}</small>` : ''}</span><span class="num">${euros(st.ca)}</span>
      <span class="etiquettes">${st.segs.filter((s) => s !== 'client' || !st.segs.includes('fidele')).map((s) => `<span class="puce ${lib[s][1]}">${lib[s][0]}</span>`).join('')}</span></button>`; }).join('') + (l.length > 200 ? `<p class="discret" style="padding:10px">200 premiers sur ${l.length} : affinez la recherche.</p>` : '');
}

/* ═════════ Relances ═════════ */
function suggestions() {
  const auj = AUJ(), out = []; const ec = new Set(S.meta.ecartees); const ouvertes = new Set(S.taches.filter((t) => !t.faite && t.cle).map((t) => t.cle));
  const ok = (k) => !ec.has(k) && !ouvertes.has(k);
  for (const o of S.opps) {
    const c = client(o.clientId); if (!c) continue; const n = nomC(c);
    if (o.etape === 'demande' && heuresDepuis(o.creeLe) > delai('rappel') * 24 && ok('rappel:' + o.id)) out.push({ cle: 'rappel:' + o.id, u: 3, ic: 'tel', titre: 'Rappeler ' + n, sous: 'Demande reçue ' + relatif(o.creeLe) + ' : promesse de rappel sous 48 h', tache: { titre: 'Rappeler ' + n, type: 'appel', clientId: c.id, oppId: o.id, auto: 'demande' } });
    if (o.etape === 'echange' && ecart(o.etapeLe.slice(0, 10), auj) > delai('relance') && ok('relance:' + o.id)) out.push({ cle: 'relance:' + o.id, u: 2, ic: 'tel', titre: 'Relancer ' + n + ' sur sa sortie', sous: 'Sans nouvelles depuis ' + ecart(o.etapeLe.slice(0, 10), auj) + ' jours', tache: { titre: 'Relancer ' + n + ' sur sa sortie', type: 'appel', clientId: c.id, oppId: o.id, auto: 'echange' } });
    if (o.etape === 'realisee' && !o.avisDemande && ok('avis:' + o.id)) out.push({ cle: 'avis:' + o.id, u: 2, ic: 'etoile', titre: 'Demander un avis Google à ' + n, sous: 'Sortie du ' + dateCourte(o.dateSortie) + ' : c’est le bon moment, le souvenir est frais', avis: o.id, mail: mailPossible(o, c) });
  }
  for (const b of S.bons) if (statutBon(b) === 'bientot' && ok('bon:' + b.id)) { const a = client(b.acheteurId); out.push({ cle: 'bon:' + b.id, u: 2, ic: 'cadeau', titre: 'Prévenir ' + (b.beneficiaire || 'le bénéficiaire') + ' : son bon expire le ' + dateCourte(b.expireLe), sous: 'Bon ' + b.code + (a ? ', offert par ' + nomC(a) : '') + '. Un bon non utilisé, c’est un client perdu.', tache: { titre: 'Prévenir ' + b.beneficiaire + ' (bon ' + b.code + ')', type: 'bon', clientId: b.beneficiaireId || b.acheteurId, bonId: b.id } }); }
  for (const c of S.clients) { const st = statsClient(c); if (st.segs.includes('reveiller') && ok('reveil:' + c.id)) out.push({ cle: 'reveil:' + c.id, u: 1, ic: 'vague', titre: 'Proposer une nouvelle sortie à ' + nomC(c), sous: 'Dernière sortie ' + dateCourte(st.derniereSortie) + ', il y a ' + Math.round(ecart(st.derniereSortie, auj) / 30) + ' mois', tache: { titre: 'Proposer une nouvelle sortie à ' + nomC(c), type: 'appel', clientId: c.id } }); }
  /* Prospects perdus : une nouvelle saison est une nouvelle chance (fenêtre : de « délai » à 24 mois après la perte). */
  const limP = plusMois(auj, -delai('perdus')), finP = plusMois(auj, -24), vus = new Set();
  for (const o of S.opps) {
    if (o.etape !== 'perdue' || o.sujet !== 'sortie') continue; const d = o.etapeLe.slice(0, 10);
    if (d > limP || d < finP || !ok('saison:' + o.id)) continue;
    const c = client(o.clientId); if (!c || c.anonymise || vus.has(c.id) || (!c.tel && !c.email)) continue;
    if (S.opps.some((x) => x.clientId === c.id && x.id !== o.id && (x.creeLe > o.creeLe || x.etape !== 'perdue'))) continue; // il est revenu depuis
    vus.add(c.id);
    out.push({ cle: 'saison:' + o.id, u: 1, ic: 'poisson', titre: 'Proposer la nouvelle saison à ' + nomC(c), sous: 'Demande perdue ' + dateCourte(d) + (o.motifPerte ? ' (' + o.motifPerte.toLowerCase() + ')' : '') + ' : un message personnel suffit souvent', tache: { titre: 'Proposer la nouvelle saison à ' + nomC(c), type: c.tel ? 'appel' : 'mail', clientId: c.id } });
  }
  const f = fetesAVenir()[0];
  if (f.j <= 60) {
    const debA = plusJours(f.date, -440), finA = plusJours(f.date, -300);
    const deja = new Set(S.bons.filter((b) => b.evenement === f.id && b.emisLe > finA).map((b) => b.acheteurId));
    const anciens = [...new Set(S.bons.filter((b) => b.evenement === f.id && b.emisLe >= debA && b.emisLe <= finA && b.acheteurId && !deja.has(b.acheteurId)).map((b) => b.acheteurId))];
    for (const id of anciens.slice(0, 4)) { const c = client(id); const k = 'offre:' + f.id + ':' + id; if (c && ok(k)) out.push({ cle: k, u: 1, ic: 'cadeau', titre: 'Proposer un bon ' + EVENEMENTS[f.id].nom + ' à ' + nomC(c), sous: 'A offert un bon pour ' + EVENEMENTS[f.id].nom + ' l’an dernier', tache: { titre: 'Proposer un bon ' + EVENEMENTS[f.id].nom + ' à ' + nomC(c), type: 'appel', clientId: c.id } }); }
  }
  return out.sort((a, b) => b.u - a.u);
}
function vRelances() {
  const auj = AUJ(); const ouv = S.taches.filter((t) => !t.faite).sort(parEcheance);
  const g = { retard: ouv.filter((t) => t.echeance < auj), auj: ouv.filter((t) => t.echeance === auj), semaine: ouv.filter((t) => t.echeance > auj && t.echeance <= plusJours(auj, 7)), plus: ouv.filter((t) => t.echeance > plusJours(auj, 7)) };
  const faites = S.taches.filter((t) => t.faite && t.faiteLe && t.faiteLe.slice(0, 10) >= plusJours(auj, -7)).sort((a, b) => b.faiteLe.localeCompare(a.faiteLe));
  const sug = suggestions();
  const groupe = (titre, l, cls = '') => l.length ? `<div class="groupe-t"><h3>${titre}<span class="puce ${cls}">${l.length}</span></h3><div class="liste">${l.map(ligneTache).join('')}</div></div>` : '';
  const clientsOpts = [...S.clients].sort((a, b) => nomTri(a).localeCompare(nomTri(b), 'fr')).map((c) => `<option value="${c.id}">${esc(nomTri(c))}</option>`).join('');
  return `<form class="carte" id="ajout-tache" style="padding:14px;margin-bottom:18px"><div style="display:grid;grid-template-columns:minmax(0,1fr) 170px 210px auto;gap:10px;align-items:center" class="ajout-grille">
      <label class="champ-rech" style="min-width:0">${I('plus')}<input name="titre" placeholder="Ajouter une relance : « Rappeler Paul pour la date de mars »" required maxlength="160" aria-label="Nouvelle relance"></label>
      <div class="champ"><select name="echeance" aria-label="Échéance"><option value="0">Aujourd’hui</option><option value="1">Demain</option><option value="3">Dans 3 jours</option><option value="7">Dans une semaine</option><option value="30">Dans un mois</option></select></div>
      <div class="champ"><select name="client" aria-label="Client"><option value="">Sans client</option>${clientsOpts}</select></div>
      <button class="btn btn--plein"><span>Ajouter</span></button></div></form>
    <section class="grille g-main"><div>
      ${groupe('En retard', g.retard, 'puce--corail')}${groupe('Aujourd’hui', g.auj, 'puce--ambre')}${groupe('Cette semaine', g.semaine)}${groupe('Plus tard', g.plus)}
      ${!ouv.length ? `<div class="carte">${vide('Aucune relance en attente. Les suggestions à droite vous donnent de quoi avancer.', 'coche')}</div>` : ''}
      ${groupe('Faites ces 7 derniers jours', faites, 'puce--halo')}
    </div><div class="pile">
      <div class="carte"><div class="carte-tete"><h2>Suggestions</h2><span class="discret" style="margin-left:auto">Détectées dans vos dossiers</span></div>
        <div class="liste">${sug.slice(0, 8).map((s) => `<div class="suggestion" data-sug="${esc(s.cle)}"><span class="ic">${I(s.ic)}</span><span class="txt"><b>${esc(s.titre)}</b><small>${esc(s.sous)}</small></span>
          <button type="button" class="btn btn--verre btn--petit" data-act="${s.mail ? 'avancer' : s.avis ? 'avis' : 'sug-ok'}" data-id="${s.avis || esc(s.cle)}"><span>${s.mail ? 'Remercier' : s.avis ? 'C’est fait' : 'Planifier'}</span></button>
          <button type="button" class="btn btn--verre btn--icone" style="width:30px;height:30px" data-act="sug-non" data-id="${esc(s.cle)}" aria-label="Ignorer" title="Ignorer">${I('fermer')}</button></div>`).join('') || vide('Rien à signaler : vos dossiers sont suivis.', 'coche')}</div>
        ${sug.length > 8 ? `<p class="discret" style="margin-top:10px">${sug.length - 8} autres suggestions apparaîtront ensuite.</p>` : ''}</div>
      <div class="carte carte--plate"><h3 style="font-size:.9rem;font-weight:600;margin-bottom:8px">Automatismes</h3><p class="discret" style="line-height:1.7">Chaque demande crée un rappel à J+${delai('rappel')}. Un devis sans réponse est relancé à J+${delai('relance')}. La veille d’une sortie, une préparation est planifiée ; le lendemain, la demande d’avis Google, qui part par e-mail quand le dossier passe dans « Avis & fidélité ». Un client sans sortie depuis ${delai('reveil')} mois est à réveiller, un prospect perdu est reproposé ${delai('perdus')} mois plus tard. Délais modifiables dans Réglages ; les relances devenues sans objet disparaissent toutes seules.</p></div>
    </div></section>`;
}

/* ═════════ Bons cadeaux ═════════ */
const fBons = { statut: 'actifs', ev: null };
function ticket(b) {
  const st = statutBon(b); const ev = EVENEMENTS[b.evenement]; const a = client(b.acheteurId);
  const duree = Math.max(1, ecart(b.emisLe, b.expireLe)); const passe = clamp(ecart(b.emisLe, AUJ()) / duree, 0, 1);
  return `<article class="bon ${st}" data-bon="${b.id}" style="--c:${ev.c}">
    <div class="gauche"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="code">${esc(b.code)}</span><span class="puce ${st === 'bientot' ? 'puce--ambre' : st === 'expire' ? 'puce--corail' : st === 'utilise' ? 'puce--halo' : ''}">${LIB_BON[st]}</span></div>
      <h4>Pour ${esc(b.beneficiaire || 'un proche')}</h4><p>${ev.nom}${a ? ' · offert par ' + esc(nomC(a)) : ''}${b.paiement?.enLigne ? ' · payé en ligne' : ''}</p>
      <div class="validite">${st === 'utilise' ? `<small><span>Utilisé le ${dateCourte(b.utiliseLe)}</span><span>${b.oppId && opp(b.oppId)?.dateSortie ? 'Sortie du ' + dateCourte(opp(b.oppId).dateSortie) : ''}</span></small>` : `${barre(passe, st === 'bientot' || st === 'expire' ? 'var(--corail)' : ev.c)}<small><span>Émis le ${dateCourte(b.emisLe)}</span><span>${st === 'expire' ? 'Expiré le ' : 'Expire le '}${dateCourte(b.expireLe)}</span></small>`}</div>
      <div class="actions-b">${st === 'utilise' ? (b.beneficiaireId ? `<button type="button" class="btn btn--verre btn--petit" data-act="client" data-id="${b.beneficiaireId}"><span>Fiche du bénéficiaire</span></button>` : '') :
        `<button type="button" class="btn btn--plein btn--petit" data-act="bon-utiliser" data-id="${b.id}"><span>${I('vague')}Planifier la sortie</span></button><button type="button" class="btn btn--verre btn--petit" data-act="bon-prolonger" data-id="${b.id}" title="Geste commercial : 3 mois de plus"><span>${I('horloge')}+3 mois</span></button>`}
        <button type="button" class="btn btn--verre btn--icone" style="width:32px;height:32px" data-act="copier" data-v="${esc(b.code)}" aria-label="Copier le code" title="Copier le code">${I('copier')}</button></div></div>
    <div class="droite"><b>${euros(b.montant)}</b><small>${pluriel(b.pecheurs, 'pêcheur')}</small>${b.prolonge ? `<small>prolongé</small>` : ''}</div>
  </article>`;
}
function vBons() {
  const auj = AUJ(); const tous = S.bons;
  const st = (s) => tous.filter((b) => statutBon(b) === s);
  const circ = tous.filter((b) => ['circulation', 'bientot'].includes(statutBon(b)));
  const util = st('utilise').length, exp = st('expire').length;
  const taux = util + exp ? util / (util + exp) : 0;
  const evs = Object.keys(EVENEMENTS).map((id) => { const l = tous.filter((b) => b.evenement === id && b.emisLe >= plusJours(auj, -365)); const p = prochaineFete(id); return { id, l, p, j: p ? ecart(auj, p) : null }; }).filter((e) => e.l.length || (e.j !== null && e.j <= 90)).sort((a, b) => (a.j ?? 999) - (b.j ?? 999));
  const filtre = (b) => (!fBons.ev || b.evenement === fBons.ev) && ({ actifs: ['circulation', 'bientot'], bientot: ['bientot'], utilise: ['utilise'], expire: ['expire'], tous: ['circulation', 'bientot', 'utilise', 'expire'] }[fBons.statut]).includes(statutBon(b));
  const liste = tous.filter(filtre).sort((a, b) => { const o = { bientot: 0, circulation: 1, utilise: 2, expire: 3 }; return o[statutBon(a)] - o[statutBon(b)] || (statutBon(a) === 'utilise' ? b.utiliseLe.localeCompare(a.utiliseLe) : a.expireLe.localeCompare(b.expireLe)); });
  return `<section class="grille g-3">
      <div class="carte cadran">${anneau(taux, compte(Math.round(taux * 100), 'pc'), 'var(--halo)')}<div class="cadran-txt"><h3>Taux d’utilisation</h3><div class="gros">${util} <small>utilisés sur ${util + exp} échus</small></div></div></div>
      <div class="carte cadran">${anneau(circ.length / Math.max(1, tous.length), compte(circ.length), 'var(--ambre)')}<div class="cadran-txt"><h3>En circulation</h3><div class="gros">${compte(circ.reduce((a, b) => a + b.montant, 0), 'euro')}</div><span class="discret">de sorties encore à assurer</span></div></div>
      <div class="carte cadran">${anneau(st('bientot').length / Math.max(1, circ.length), compte(st('bientot').length), 'var(--corail)')}<div class="cadran-txt"><h3>Expirent sous 60 jours</h3><div class="gros">${euros(st('bientot').reduce((a, b) => a + b.montant, 0))}</div><span class="discret">à transformer en sorties</span></div></div>
    </section>
    <div class="evts">${evs.map((e) => { const E = EVENEMENTS[e.id]; return `<button type="button" class="carte evt-carte${fBons.ev === e.id ? ' actif' : ''}" style="--c:${E.c}" data-act="filtre-ev" data-v="${e.id}" aria-pressed="${fBons.ev === e.id}">
      <span class="emoji">${I(e.id === 'anniversaire' ? 'etoile' : e.id === 'octobre-rose' ? 'coeur' : 'cadeau')}</span><h3>${E.nom}</h3><p>${e.j !== null ? (e.j === 0 ? "C'est aujourd'hui" : 'Dans ' + pluriel(e.j, 'jour') + ' · ' + dateCourte(e.p)) : 'Toute l’année'}</p>
      <div class="chiffres"><span><b>${e.l.length}</b>vendus sur 12 mois</span><span><b>${euros(e.l.reduce((a, b) => a + b.montant, 0))}</b>encaissés</span></div></button>`; }).join('')}</div>
    <div class="outils"><div class="filtres" style="margin:0">${[['actifs', 'En circulation'], ['bientot', 'Expirent bientôt'], ['utilise', 'Utilisés'], ['expire', 'Expirés'], ['tous', 'Tous']].map(([k, l]) => `<button type="button" class="filtre" data-act="filtre-bons" data-v="${k}" aria-pressed="${fBons.statut === k}">${l}</button>`).join('')}${fBons.ev ? `<button type="button" class="filtre" data-act="filtre-ev" data-v="${fBons.ev}" aria-pressed="true">${EVENEMENTS[fBons.ev].nom} ×</button>` : ''}</div>
      <button type="button" class="btn btn--ambre" style="margin-left:auto" data-act="bon-nouveau"><span>${I('cadeau')}Émettre un bon</span></button></div>
    <div class="bons">${liste.map(ticket).join('') || `<div class="carte" style="grid-column:1/-1">${vide('Aucun bon dans cette sélection.', 'cadeau')}</div>`}</div>`;
}

/* ═════════ Progression ═════════ */
function vProgression() {
  const nv = niveauDe(xpTotal()); const sr = serie(); const bs = badges(); const auj = AUJ(); const m = moisDe(auj); const st = statsMois(m); const ob = S.reglages.objectifs;
  const finMois = new Date(parse(auj).getFullYear(), parse(auj).getMonth() + 1, 0).getDate(); const reste = finMois - parse(auj).getDate();
  const jours = joursActifs();
  const obj = (lib, v, o, fmt, c) => `<div class="objectif"><div><span>${lib}</span><b>${fmt(v)} / ${fmt(o)}</b></div>${barre(v / o, c)}</div>`;
  const xpSemaine = S.journal.filter((j) => j.le.slice(0, 10) >= plusJours(auj, -6)).reduce((a, j) => a + j.xp, 0);
  const journal = [...S.journal].filter((j) => j.xp > 0).sort((a, b) => b.le.localeCompare(a.le)).slice(0, 12);
  return `<section class="carte niveau-carte">${anneau(nv.p, `${nv.i + 1}`, 'var(--ambre)')}
      <div style="min-width:0"><span class="sur-titre">Niveau ${nv.i + 1} sur ${NIVEAUX.length}</span><h2>${esc(nv.nom)}</h2>
        <p>${compte(nv.xp)} XP au total · ${nombre(xpSemaine)} XP ces 7 derniers jours${nv.suiv ? ` · encore <strong style="color:var(--ecume)">${nombre(nv.reste)} XP</strong> pour « ${esc(nv.suiv.nom)} »` : ''}</p>
        ${barre(nv.p, 'var(--ambre)')}
        <div class="paliers">${NIVEAUX.map((n, k) => `<span class="${k < nv.i ? 'ok' : k === nv.i ? 'ici' : ''}">${k + 1}. ${esc(n.nom)}</span>`).join('')}</div></div>
    </section>
    <section class="grille g-2">
      <div class="carte"><div class="carte-tete"><h2>Objectifs de ${parse(auj).toLocaleDateString('fr-FR', { month: 'long' })}</h2><span class="discret" style="margin-left:auto">${pluriel(reste, 'jour')} restant${reste > 1 ? 's' : ''}</span></div>
        ${obj('Chiffre d’affaires', st.ca, ob.ca, euros, 'var(--ambre)')}${obj('Sorties', st.sorties, ob.sorties, nombre, 'var(--halo)')}${obj('Avis demandés', st.avis, ob.avis, nombre, '#F3F5F1')}
        <a class="lien" href="#reglages">Ajuster les objectifs ${I('fleche')}</a></div>
      <div class="carte"><div class="carte-tete"><h2>Série</h2></div>
        <div style="display:flex;align-items:baseline;gap:10px"><b style="font-size:3rem;font-weight:800;letter-spacing:-.05em;color:var(--ambre);line-height:1">${sr.n}</b><span class="discret">${sr.n > 1 ? 'jours d’affilée' : 'jour'} · record : ${pluriel(sr.record, 'jour')}</span></div>
        <div class="serie-jours" aria-hidden="true">${Array.from({ length: 14 }, (_, k) => { const d = plusJours(auj, k - 13); return `<i class="${jours.has(d) ? 'ok' : ''}${d === auj ? ' auj' : ''}" title="${dateCourte(d)}"></i>`; }).join('')}</div>
        <p class="discret" style="margin-top:12px;line-height:1.7">Une action utile par jour suffit : une relance cochée, une étape franchie, un avis demandé, un bon vendu. Le dimanche compte comme les autres jours, mais personne ne vous en voudra de pêcher.</p></div>
    </section>
    <section class="carte" style="margin-bottom:18px"><div class="carte-tete"><h2>Badges</h2><span class="discret" style="margin-left:auto">${bs.filter((b) => b.gagne).length} sur ${bs.length}</span></div>
      <div class="badges">${bs.map((b) => `<div class="badge${b.gagne ? ' gagne' : ''}"><div class="medaille">${I(b.ic)}</div><b>${esc(b.nom)}</b><p>${esc(b.desc)}</p>${b.gagne ? '<small class="ambre">Débloqué</small>' : barre(b.p) + `<small>${Math.min(b.v, b.cible)} / ${b.cible}</small>`}</div>`).join('')}</div></section>
    <section class="grille g-2">
      <div class="carte journal"><div class="carte-tete"><h2>Dernières actions</h2></div><div class="liste">${journal.map((j) => `<div class="ligne"><span class="txt"><b>${esc(j.label)}</b><small>${relatif(j.le)}</small></span><span class="fin">+${j.xp} XP</span></div>`).join('') || vide('Vos actions apparaîtront ici.', 'trophee')}</div></div>
      <div class="carte carte--plate"><div class="carte-tete"><h2>Barème</h2></div><div class="liste">${[['Sortie confirmée', XP.confirmee], ['Bon cadeau vendu', XP.bon], ['Sortie réalisée', XP.realisee], ['Avis Google demandé', XP.avis], ['Avis reçu', XP.avisRecu], ['Devis ou premier échange', XP.echange], ['Bon cadeau transformé en sortie', XP.bonUtilise], ['Relance faite', XP.tache], ['Demande saisie à la main', XP.demande], ['Note ajoutée', XP.note]].map(([l, x]) => `<div class="ligne"><span class="txt"><b>${l}</b></span><span class="fin ambre">+${x} XP</span></div>`).join('')}</div>
        <p class="discret" style="margin-top:12px">Les points récompensent ce qui fait vivre l’activité, jamais le simple fait d’ouvrir l’outil.</p></div>
    </section>`;
}

/* ═════════ Réglages ═════════ */
function vReglages() {
  const r = S.reglages; const t = r.tarifs; const o = r.objectifs; const purge = prospectsAPurger();
  const champ = (lib, nom, val, type = 'number', extra = '') => `<div class="champ"><label for="rg-${nom}">${lib}</label><input id="rg-${nom}" name="${nom}" type="${type}" value="${esc(val)}" ${extra}></div>`;
  return `<form class="reglages" id="form-reglages">
    <div class="carte"><h2>Entreprise</h2><p>Utilisé dans les messages et les exports.</p><div class="form">
      <div class="form-2">${champ('Prénom du guide', 'guide', r.guide, 'text', 'maxlength="40"')}${champ('Téléphone', 'tel', r.tel, 'tel')}</div>${champ('Nom commercial', 'entreprise', r.entreprise, 'text')}</div></div>
    ${blocReglagesMails()}
    <div class="carte"><h2>Tarifs par jour</h2><p>Ils servent aux demandes saisies à la main. Celles du site arrivent avec leur propre devis, qui fait foi.</p><div class="form-2">
      ${champ('1 pêcheur (forfait)', 't-solo', t.solo, 'number', 'min="0" step="5"')}${champ('2 pêcheurs (par personne)', 't-duo', t.duo, 'number', 'min="0" step="5"')}${champ('3 à 6 pêcheurs (par personne)', 't-groupe', t.groupe, 'number', 'min="0" step="5"')}${champ('Accompagnant non pêcheur', 't-acc', t.acc, 'number', 'min="0" step="5"')}</div></div>
    <div class="carte"><h2>Objectifs mensuels</h2><p>Ils alimentent les cadrans du tableau de bord et le badge « Mois plein ».</p><div class="form-3">
      ${champ('Chiffre d’affaires (€)', 'o-ca', o.ca, 'number', 'min="0" step="100"')}${champ('Sorties', 'o-sorties', o.sorties, 'number', 'min="0"')}${champ('Avis demandés', 'o-avis', o.avis, 'number', 'min="0"')}</div></div>
    <div class="carte"><h2>Bons cadeaux</h2><p>Durée de validité appliquée aux nouveaux bons. Pratique courante : 12 mois.</p><div class="form-2">${champ('Validité (mois)', 'validite', r.validiteBons, 'number', 'min="1" max="36"')}</div></div>
    <div class="carte"><h2>${I('bouclier')} Données personnelles (RGPD)</h2><p>Prospects sans échange depuis la durée choisie : la CNIL recommande 3 ans au plus après le dernier contact. Les clients ayant payé gardent leurs montants (obligations comptables) ; utilisez l’anonymisation depuis leur fiche.</p>
      <div class="form-2">${champ('Conservation des prospects (mois)', 'conservation', r.conservationProspects, 'number', 'min="6" max="60"')}<div class="champ"><span class="etiq">À purger aujourd’hui</span><button type="button" class="btn btn--verre" style="height:46px" data-act="purger" ${purge.length ? '' : 'disabled'}><span>${purge.length ? 'Supprimer ' + pluriel(purge.length, 'prospect') : 'Aucun prospect à purger'}</span></button></div></div>
      <p class="discret" style="margin-top:12px">Chaque fiche client permet d’exporter les données de la personne (accès, portabilité), de les anonymiser ou de les supprimer.</p></div>
    <div class="carte"><h2>${I('relances')} Relances automatiques</h2><p>Quand le CRM vous propose de rappeler, relancer ou recontacter. Les nouveaux délais s’appliquent aux prochaines relances créées.</p><div class="form-2">
      ${champ('Rappeler une nouvelle demande (jours)', 'd-rappel', delai('rappel'), 'number', 'min="1" max="7"')}${champ('Relancer un devis sans réponse (jours)', 'd-relance', delai('relance'), 'number', 'min="1" max="30"')}
      ${champ('Réveiller un client sans sortie depuis (mois)', 'd-reveil', delai('reveil'), 'number', 'min="3" max="36"')}${champ('Reproposer la saison à un prospect perdu (mois)', 'd-perdus', delai('perdus'), 'number', 'min="1" max="18"')}</div></div>
    <div class="carte"><h2>Sauvegarde</h2>${NUAGE ? `<p>Le carnet est enregistré en ligne à chaque modification et partagé entre vos appareils. Une copie JSON de temps en temps reste une bonne précaution.</p>` : ''}<p${NUAGE ? ' hidden' : ''}>Les données sont enregistrées dans ce navigateur seulement. ${S.meta.derniereSauvegarde ? 'Dernière sauvegarde : <b>' + relatif(S.meta.derniereSauvegarde) + '</b>.' : '<b class="ambre">Aucune sauvegarde pour l’instant.</b>'} Rangez le fichier dans un dossier synchronisé (Drive, iCloud…).</p>
      <div class="boutons"><button type="button" class="btn btn--plein" data-act="export-json"><span>${I('telecharger')}Tout sauvegarder (JSON)</span></button><button type="button" class="btn btn--verre" data-act="export-csv"><span>${I('telecharger')}Clients (CSV)</span></button><button type="button" class="btn btn--verre" data-act="import-json"><span>${I('importer')}Restaurer</span></button></div>
      <div class="form-2" style="margin-top:14px">${champ('Me le rappeler tous les (jours)', 'd-sauvegarde', delai('sauvegarde'), 'number', 'min="1" max="60"')}</div>
      <div class="boutons" style="margin-top:12px">${!S.clients.length && !S.opps.length ? `<button type="button" class="btn btn--verre btn--petit" data-act="demo"><span>Données fictives</span></button>` : ''}<button type="button" class="btn btn--danger btn--petit" data-act="vider"><span>${I('corbeille')}Repartir de zéro</span></button></div></div>
    <div class="carte" style="grid-column:1/-1"><h2>${I('globe')} Demandes et ventes du site</h2>${NUAGE ? `<p>Le site dépose chaque demande et chaque vente dans votre base en ligne ; le CRM les relève à l'ouverture et à chaque retour sur l'application.</p>
      <div class="form-2" style="align-items:start"><div><div class="code-bloc">1. Une demande ou une vente arrive sur le site
2. Le site l'envoie aussitôt à la base du CRM
3. Le CRM l'importe à l'ouverture, sans doublon
   (bons « utilisés » compris)</div><p class="discret" style="margin-top:12px">Connecté : ${esc(nuage.utilisateur?.email || '')}</p><button type="button" class="btn btn--verre btn--petit" data-act="deconnexion"><span>Se déconnecter</span></button></div>` : SITE ? `<p>Le CRM est installé dans WordPress : il lit directement les demandes et les ventes du site, sans fichier et sans service tiers.</p>
      <div class="form-2" style="align-items:start"><div><div class="code-bloc">1. À chaque ouverture du CRM, les nouveautés arrivent seules
2. « Synchroniser » pour les récupérer tout de suite
3. Demandes, bons vendus, bons utilisés et paiements,
   sans doublon</div></div>` : `<p>Le site et le CRM se parlent par un fichier : aucune donnée client ne transite par un service tiers.</p>
      <div class="form-2" style="align-items:start"><div><div class="code-bloc">1. WordPress › Demandes › « Exporter pour le CRM »
2. Ici : « Importer depuis le site », choisir le fichier
3. Demandes, bons vendus et paiements arrivent,
   sans doublon (réimporter le même fichier ne crée rien)</div></div>`}
      <div><p class="discret" style="margin-bottom:12px">${S.meta.dernierImport ? 'Dernier import ' + relatif(S.meta.dernierImport.le) + ' : ' + (resumeImport(S.meta.dernierImport) || 'rien de nouveau') + '.' : 'Aucun import pour l’instant.'} Un client est retrouvé par e-mail puis téléphone ; un paiement de sortie confirme son dossier ; un bon vendu en ligne arrive avec son code.</p>
      ${SITE || NUAGE ? `<button type="button" class="btn btn--plein" data-act="sync-site"><span>${I('globe')}Synchroniser maintenant</span></button>` : `<button type="button" class="btn btn--plein" data-act="import-json"><span>${I('importer')}Importer depuis le site</span></button>`}</div></div></div>
    <div style="grid-column:1/-1;display:flex;justify-content:flex-end;gap:10px"><button class="btn btn--plein"><span>${I('coche')}Enregistrer les réglages</span></button></div>
  </form>`;
}

/* ═════════ Fiche client (volet) ═════════ */
let voletClient = null, voletOnglet = 'activite';
/** E-mail du moment pour un dossier : confirmation avant la sortie, remerciement après. */
function etatMail(o) {
  const avis = o.etape !== 'confirmee'; const le = avis ? o.mailAvis : o.mailConfirme;
  return `<div class="mail-etat">${le ? `<span class="puce puce--halo">${I('mail')}${avis ? 'Remerciement envoyé' : 'Confirmation envoyée'} ${relatif(le)}</span>` : ''}<button type="button" class="btn btn--verre btn--petit" data-act="${avis ? 'mail-avis' : 'mail-confirmation'}" data-id="${o.id}"><span>${I('mail')}${le ? 'Renvoyer' : avis ? 'Remercier et demander un avis' : 'Écrire la confirmation'}</span></button></div>`;
}
/** Étiquette Silure / Carnassier (deux cases, une seule cochée). */
const selecteurActivite = (nom, val = ACTIVITE) => `<div class="activites activites--choix">${Object.entries(ACTIVITES).map(([k, v]) => `<label data-a="${k}"><input type="radio" name="${nom}" value="${k}"${k === val ? ' checked' : ''}><span>${v.nom}</span></label>`).join('')}</div>`;
function rendreVolet() {
  const c = client(voletClient); if (!c) return '';
  const st = statsClient(c);
  const lib = { prospect: 'Prospect', client: 'Client', fidele: 'Fidèle', offreur: 'Offre des bons', relancer: 'À relancer', reveiller: 'À réveiller' };
  const onglets = [['activite', 'Activité'], ['dossiers', 'Dossiers'], ['bons', 'Bons'], ['infos', 'Fiche & RGPD']];
  let corps = '';
  if (voletOnglet === 'activite') {
    const inter = S.interactions.filter((i) => i.clientId === c.id).sort((a, b) => b.le.localeCompare(a.le));
    const taches = S.taches.filter((t) => t.clientId === c.id && !t.faite).sort(parEcheance);
    corps = `<form class="note-rapide" id="note-rapide"><div class="champ" style="width:118px;flex:none"><select name="type" aria-label="Type">${['note', 'appel', 'mail', 'sms'].map((k) => `<option value="${k}">${TYPES_INTER[k].nom}</option>`).join('')}</select></div><input class="saisie" name="resume" placeholder="Ce qui s’est dit…" required maxlength="500" aria-label="Résumé"><button class="btn btn--plein btn--icone" style="width:46px;height:46px" aria-label="Ajouter">${I('plus')}</button></form>
      ${taches.length ? `<div class="liste" style="margin-bottom:18px">${taches.map(ligneTache).join('')}</div>` : ''}
      <div class="chrono">${inter.map((i) => { const T = TYPES_INTER[i.type] || TYPES_INTER.note; return `<div class="evt" style="--c:${T.c}"><b>${T.nom}${i.sens === 'entrant' ? ' reçu' : ''}</b><p>${esc(i.resume)}</p><small>${relatif(i.le)} · ${dateCourte(i.le)} à ${i.le.slice(11, 16).replace(':', ' h ')}</small></div>`; }).join('') || vide('Aucun échange pour l’instant.', 'message')}</div>`;
  } else if (voletOnglet === 'dossiers') {
    corps = `<div class="liste">${[...st.opps].sort((a, b) => b.creeLe.localeCompare(a.creeLe)).map((o) => { const e = etape(o.etape); return `<div class="ligne" style="flex-wrap:wrap"><span class="txt"><b>${SUJETS[o.sujet]}${o.sujet !== 'question' ? ' · ' + formule(o) : ''}</b><small>${o.dateSortie ? 'Sortie du ' + dateCourte(o.dateSortie) + (o.lieu ? ' à ' + esc(o.lieu) : '') : 'Demandée ' + relatif(o.creeLe)}${o.motifPerte ? ' · ' + esc(o.motifPerte) : ''}${o.paiements?.length ? ' · payé en ligne ' + euros(o.paiements.reduce((a, x) => a + x.montant, 0)) : ''}${o.message ? ' · « ' + esc(o.message) + ' »' : ''}</small></span>
        <span class="fin"><span class="puce" style="color:${e.c};border-color:color-mix(in srgb,${e.c} 35%,transparent)"><i></i>${e.court}</span><small>${o.bonId ? 'bon cadeau' : euros(o.montant)}</small></span>${o.devis?.detail ? `<div class="devis-site"><b>Devis du site</b>${o.devis.detail.split('\n').map((l) => { const k = l.lastIndexOf(' : '); return `<span><i>${esc(k > 0 ? l.slice(0, k) : l)}</i><em>${esc(k > 0 ? l.slice(k + 3) : '')}</em></span>`; }).join('')}<span class="total"><i>Total</i><em>${euros(o.devis.montant)}</em></span></div>` : ''}${mailPossible(o, c) && ['confirmee', 'realisee', 'fidelisation'].includes(o.etape) ? etatMail(o) : ''}${etatFacture(o)}</div>`; }).join('') || vide('Aucune demande.', 'tunnel')}</div>
      <div class="boutons" style="margin-top:14px"><button type="button" class="btn btn--plein btn--petit" data-act="demande" data-client="${c.id}"><span>${I('plus')}Nouvelle demande</span></button><a class="btn btn--verre btn--petit" href="#tunnel" data-act="fermer-volet"><span>Voir le tunnel</span></a></div>`;
  } else if (voletOnglet === 'bons') {
    const l = [...st.achetes, ...st.recus.filter((b) => !st.achetes.includes(b))];
    corps = `<div class="bons" style="grid-template-columns:minmax(0,1fr)">${l.map(ticket).join('') || `<div>${vide('Aucun bon cadeau acheté ou reçu.', 'cadeau')}</div>`}</div>
      <div class="boutons" style="margin-top:14px"><button type="button" class="btn btn--ambre btn--petit" data-act="bon-nouveau" data-client="${c.id}"><span>${I('cadeau')}Émettre un bon offert par ${esc(c.prenom || nomC(c))}</span></button></div>`;
  } else {
    corps = `${c.anonymise ? '' : `<fieldset class="etiquette-activite"><legend class="etiq">Client</legend>
        ${selecteurActivite('activite-client')}<p class="discret">Erreur de classement ? Choisissez l’autre activité : la fiche y part avec tout son historique.</p></fieldset>`}
      <form class="form" id="form-client">
      <div class="form-2"><div class="champ"><label>Prénom</label><input name="prenom" value="${esc(c.prenom)}" maxlength="60"></div><div class="champ"><label>Nom</label><input name="nom" value="${esc(c.nom)}" maxlength="80"></div></div>
      <div class="form-2"><div class="champ"><label>Téléphone</label><input name="tel" type="tel" value="${esc(c.tel)}" maxlength="30"></div><div class="champ"><label>E-mail</label><input name="email" type="email" value="${esc(c.email)}" maxlength="160"></div></div>
      <div class="form-2"><div class="champ"><label>Société ou association</label><input name="societe" value="${esc(c.societe || '')}" maxlength="160"></div><div class="champ"><label>Adresse</label><input name="adresse" value="${esc(c.adresse || '')}" maxlength="160"></div></div>
      <div class="form-2"><div class="champ"><label>Code postal</label><input name="cp" value="${esc(c.cp || '')}" maxlength="12" autocomplete="off"></div><div class="champ"><label>Ville</label><input name="ville" value="${esc(c.ville)}" maxlength="80"></div></div>
      <div class="form-2"><div class="champ"><label>Comment il nous a connus</label><select name="source">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}"${c.source === k ? ' selected' : ''}>${v}</option>`).join('')}</select></div><div class="champ"><label>Étiquettes <small>séparées par des virgules</small></label><input name="tags" value="${esc(c.tags.join(', '))}" maxlength="200"></div></div>
      <div class="champ"><label>Notes</label><textarea name="notes" maxlength="2000">${esc(c.notes)}</textarea></div>
      <label class="interrupteur"><input type="checkbox" name="newsletter" ${c.consentement.newsletter ? 'checked' : ''}><i></i><span>Accepte de recevoir les nouvelles de la saison${c.consentement.le ? ` <small class="discret">(depuis le ${dateCourte(c.consentement.le)}, ${esc(c.consentement.origine || '')})</small>` : ''}</span></label>
      <div class="boutons"><button class="btn btn--plein"><span>${I('coche')}Enregistrer</span></button></div></form>
      <div class="carte carte--plate" style="margin-top:22px;padding:18px"><h3 style="font-size:.92rem;font-weight:600;display:flex;gap:8px;align-items:center">${I('bouclier')}Droits de la personne</h3>
        <p class="discret" style="margin:6px 0 14px">${c.ancien ? 'Fiche reprise de l’ancien fichier clients le ' : 'Client depuis le '}${dateCourte(c.creeLe)}${c.wp.demandeIds.length ? ' · ' + pluriel(c.wp.demandeIds.length, 'demande') + ' reçue' + (c.wp.demandeIds.length > 1 ? 's' : '') + ' par le site' : ''}. Répondre sous un mois à toute demande d’accès ou d’effacement.</p>
        <div class="boutons"><button type="button" class="btn btn--verre btn--petit" data-act="rgpd-export" data-id="${c.id}"><span>${I('telecharger')}Exporter ses données</span></button><button type="button" class="btn btn--verre btn--petit" data-act="rgpd-anonymiser" data-id="${c.id}"><span>Anonymiser</span></button><button type="button" class="btn btn--danger btn--petit" data-act="rgpd-supprimer" data-id="${c.id}"><span>${I('corbeille')}Supprimer</span></button></div></div>`;
  }
  return `<div class="volet-tete"><button type="button" class="btn btn--verre btn--icone fermer" data-act="fermer-volet" aria-label="Fermer la fiche">${I('fermer')}</button>
      <div class="fiche-id">${avatar(c, 'avatar--g')}<div style="min-width:0"><h2>${esc(nomC(c))}</h2><p>${esc([nomC(c) !== c.societe && c.societe, c.ville, SOURCES[c.source]].filter(Boolean).join(' · '))}</p></div></div>
      <div class="fiche-puces"><span class="puce puce--${ACTIVITE}">${ACTIVITES[ACTIVITE].nom}</span>${st.segs.map((s) => `<span class="puce ${s === 'fidele' ? 'puce--plein' : s === 'relancer' ? 'puce--corail' : s === 'offreur' || s === 'reveiller' ? 'puce--ambre' : s === 'client' ? 'puce--halo' : ''}">${lib[s]}</span>`).join('')}${c.tags.map((t) => `<span class="puce">${esc(t)}</span>`).join('')}${c.consentement.newsletter ? '<span class="puce">Nouvelles de saison : oui</span>' : ''}</div>
      <div class="fiche-actions">${c.tel ? `<a class="btn btn--plein btn--petit" href="tel:${esc(normTel(c.tel))}"><span>${I('tel')}${esc(c.tel)}</span></a>` : ''}${c.email ? `<a class="btn btn--verre btn--petit" href="mailto:${esc(c.email)}"><span>${I('mail')}E-mail</span></a>` : ''}<button type="button" class="btn btn--verre btn--petit" data-act="tache-client" data-id="${c.id}"><span>${I('relances')}Relance</span></button></div>
      <div class="fiche-stats"><div><b>${euros(st.ca)}</b><small>chiffre d’affaires</small></div><div><b>${st.realisees.length}${st.aVenir.length ? ` <span class="ambre" style="font-size:.8rem">+${st.aVenir.length}</span>` : ''}</b><small>sorties</small></div><div><b>${st.dernier ? relatif(st.dernier) : 'inconnu'}</b><small>dernier contact</small></div></div>
      <div class="onglets" role="tablist">${onglets.map(([k, l]) => `<button type="button" role="tab" aria-selected="${voletOnglet === k}" data-act="onglet" data-v="${k}">${l}</button>`).join('')}<span class="souligne"></span></div></div>
    <div class="volet-corps">${corps}</div>`;
}
