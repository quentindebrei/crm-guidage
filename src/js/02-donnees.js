/* ──────────────────────────────────────────────────────────────
   Données : modèle, stockage local, calculs, mutations, jeu de démo.
   Le modèle est pensé pour la future synchro WordPress :
   - chaque client / dossier garde un bloc `wp` (identifiants côté site) ;
   - recevoirDemandeSite(payload) est LE point d'entrée qu'appellera le connecteur
     (même forme que la demande enregistrée par l'extension destination-contact).
   ────────────────────────────────────────────────────────────── */
/* Deux activités dans le même outil, chacune son carnet : guidage-silure et guidage-carnassier. */
const ACTIVITES = { silure: { nom: 'Silure', entreprise: 'Guidage Silure', site: 'guidage-silure.com' }, carnassier: { nom: 'Carnassier', entreprise: 'Guidage Carnassier', site: 'guidage-carnassier.com' } };
const ACTIVITE = (() => { try { const a = localStorage.getItem('ds-crm-activite'); return ACTIVITES[a] ? a : 'silure'; } catch (e) { return 'silure'; } })();
const cleDe = (a) => (a === 'silure' ? 'ds-crm-v1' : 'ds-crm-v1-' + a);
const CLE = cleDe(ACTIVITE);
let S = null;
/** Une sortie silure dure 3 jours au plus ; un séjour carnassier peut être bien plus long. */
/** Secteurs proposés. Aucun côté carnassier : le lac est tenu secret, il n'apparaît nulle part. */
const SECTEURS = ACTIVITE === 'carnassier' ? [] : LIEUX;
const MAX_JOURS = ACTIVITE === 'carnassier' ? 30 : 3;
/** Délais des relances automatiques, réglables dans Réglages (valeurs par défaut ci-dessous). */
const DELAIS = { rappel: 1, relance: 4, reveil: 10, perdus: 6, sauvegarde: 7 };
const delai = (k) => (S?.reglages?.delais?.[k] ?? DELAIS[k]);

function etatVierge(a = ACTIVITE) {
  return {
    version: 1,
    reglages: {
      guide: 'Jean-Christophe', entreprise: ACTIVITES[a].entreprise, tel: '06 95 93 48 32',
      tarifs: { solo: 250, duo: 180, groupe: 150, acc: 80 },
      objectifs: { ca: 4000, sorties: 12, avis: 8 },
      validiteBons: 12, conservationProspects: 36, delais: { ...DELAIS }
    },
    clients: [], opps: [], bons: [], taches: [], interactions: [], journal: [],
    meta: { creeLe: maintenant(), demo: false, badges: [], niveau: 0, ecartees: [], importes: [], derniereSauvegarde: null, dernierImport: null }
  };
}

let minuteurSauve = 0;
function sauver() {
  clearTimeout(minuteurSauve);
  minuteurSauve = setTimeout(() => { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) { /* stockage plein ou bloqué : l'outil continue en mémoire */ } }, 150);
  nuagePlanifier(); // mode en ligne : envoi au carnet partagé (sans effet en local)
}
function charger() {
  try { const t = localStorage.getItem(CLE); if (t) { const d = JSON.parse(t); if (d && d.version === 1) return normaliser(d); } } catch (e) { /* données illisibles : on repart d'une base vide */ }
  return null;
}
/** Complète une base enregistrée par une version antérieure de l'outil (nouveaux réglages, nouvelles clés). */
function normaliser(d, a = ACTIVITE) {
  d.reglages = d.reglages || {}; d.reglages.delais = { ...DELAIS, ...(d.reglages.delais || {}) };
  const rg = d.reglages; // un seul modèle réglable avant le 28/12/2026 ({nom} y donnait le nom complet)
  if (rg.mailObjet || rg.mailCorps) rg.mails = { ...rg.mails, confirmation: { ...(rg.mailObjet && { objet: rg.mailObjet.replaceAll('{nom}', '{client}') }), ...(rg.mailCorps && { corps: rg.mailCorps.replaceAll('{nom}', '{client}') }), ...rg.mails?.confirmation } };
  delete rg.mailObjet; delete rg.mailCorps;
  d.meta = { ecartees: [], badges: [], niveau: 0, ...(d.meta || {}) };
  if (!Array.isArray(d.meta.importes)) d.meta.importes = [];
  /* Avant le 28/12/2026 : « Confirmation envoyée » était noté alors qu'aucun e-mail ne partait, et les séjours carnassier recevaient un secteur silure. */
  for (const i of d.interactions || []) if (i.type === 'mail' && /^Confirmation envoyée : sortie du /.test(i.resume)) {
    i.type = 'note'; i.resume = i.resume.replace('Confirmation envoyée : sortie du ', 'Confirmée dans le CRM, aucun e-mail envoyé : sortie du ');
    if (a === 'carnassier') for (const l of LIEUX) i.resume = i.resume.replace(' à ' + l + ' (', ' (');
  }
  if (a === 'carnassier') for (const o of d.opps || []) if (LIEUX.includes(o.lieu)) o.lieu = '';
  return d;
}

/* ── Accès ── */
const client = (id) => S.clients.find((c) => c.id === id);
const opp = (id) => S.opps.find((o) => o.id === id);
const bon = (id) => S.bons.find((b) => b.id === id);
/** Nom affiché : la personne, sinon sa société (certaines fiches n'ont que l'une ou l'autre). */
const nomC = (c) => (c ? (c.prenom + ' ' + c.nom).trim() || c.societe || c.email || 'Sans nom' : 'Client supprimé');
const nomTri = (c) => ((c.nom || c.prenom || c.societe || '') + ' ' + (c.nom ? c.prenom : '')).trim();
const initiales = (c) => c ? ((c.prenom[0] || '') + (c.nom[0] || '') || nomC(c)[0]).toUpperCase() : '?';
function teinte(id) { const h = hash(id); return h % 6 === 0 ? 36 : 100 + (h % 70); }
const avatar = (c, cls = '') => `<span class="avatar ${cls}" style="--h:${teinte(c?.id || 'x')}" aria-hidden="true">${esc(initiales(c))}</span>`;

/* ── Tarifs (mêmes règles que le formulaire du site) ── */
function prix(p, a = 0, j = 1) {
  const t = S.reglages.tarifs; p = clamp(+p || 1, 1, 6);
  const base = p === 1 ? t.solo : p === 2 ? t.duo * 2 : t.groupe * p;
  return (base + (+a || 0) * t.acc) * clamp(+j || 1, 1, MAX_JOURS);
}
function formule(o) {
  return pluriel(o.pecheurs || 1, 'pêcheur') + (o.accomp ? ' + ' + o.accomp + ' acc.' : '') + ((o.jours || 1) > 1 ? ' · ' + o.jours + ' jours' : '');
}

/* ── Statut d'un bon : calculé, jamais stocké (pas d'incohérence possible) ── */
function statutBon(b) {
  if (b.utiliseLe) return 'utilise';
  if (b.expireLe < AUJ()) return 'expire';
  return ecart(AUJ(), b.expireLe) <= 60 ? 'bientot' : 'circulation';
}
const LIB_BON = { utilise: 'Utilisé', expire: 'Expiré', bientot: 'Expire bientôt', circulation: 'En circulation' };

/* ── Statistiques ── */
function moisDe(s) { return String(s).slice(0, 7); }
function moisDecale(m, n) { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
/** Chiffre d'affaires d'un mois : sorties confirmées/réalisées à leur date (hors celles réglées par bon) + bons vendus à leur date d'émission. */
function statsMois(m) {
  let ca = 0, sorties = 0, avis = 0, demandes = 0;
  for (const o of S.opps) {
    if (moisDe(o.creeLe) === m) demandes++;
    if (o.sujet === 'sortie' && GAGNEES.includes(o.etape) && o.dateSortie && moisDe(o.dateSortie) === m) { sorties++; if (!o.bonId) ca += o.montant || 0; }
    if (o.avisDemande && moisDe(o.avisDemande) === m) avis++;
  }
  for (const b of S.bons) if (moisDe(b.emisLe) === m) ca += b.montant || 0;
  return { ca, sorties, avis, demandes };
}
function tauxTransformation() {
  const depuis = plusJours(AUJ(), -365);
  const d = S.opps.filter((o) => o.sujet === 'sortie' && o.creeLe.slice(0, 10) >= depuis && (GAGNEES.includes(o.etape) || o.etape === 'perdue') && !o.bonId);
  const g = d.filter((o) => o.etape !== 'perdue').length;
  return { taux: d.length ? g / d.length : 0, gagnees: g, decidees: d.length };
}
/** Délai moyen entre la demande et le premier échange (promesse du site : rappel sous 48 h). */
function delaiReponse() {
  const depuis = plusJours(AUJ(), -120); const v = [];
  for (const o of S.opps) {
    if (o.creeLe.slice(0, 10) < depuis) continue;
    const h = o.historique.find((x) => x.etape !== 'demande');
    if (h) v.push(Math.max(0, (new Date(h.le) - new Date(o.creeLe)) / 36e5));
  }
  return v.length ? { moy: v.reduce((a, b) => a + b, 0) / v.length, dans48: v.filter((x) => x <= 48).length, n: v.length } : { moy: 0, dans48: 0, n: 0 };
}
function statsClient(c) {
  const opps = S.opps.filter((o) => o.clientId === c.id);
  const realisees = opps.filter((o) => o.sujet === 'sortie' && ['realisee', 'fidelisation'].includes(o.etape));
  const aVenir = opps.filter((o) => o.sujet === 'sortie' && o.etape === 'confirmee').sort((a, b) => (a.dateSortie || '').localeCompare(b.dateSortie || ''));
  const achetes = S.bons.filter((b) => b.acheteurId === c.id);
  const recus = S.bons.filter((b) => b.beneficiaireId === c.id);
  let ca = 0; for (const o of opps) if (o.sujet === 'sortie' && GAGNEES.includes(o.etape) && !o.bonId) ca += o.montant || 0;
  for (const b of achetes) ca += b.montant || 0;
  const inter = S.interactions.filter((i) => i.clientId === c.id);
  // Fiche reprise de l'ancien fichier : la date du dernier contact est inconnue, la date d'import n'en est pas un.
  let dernier = c.ancien ? '' : c.creeLe; for (const i of inter) if (!i.interne && i.le > dernier) dernier = i.le;
  const derniereSortie = realisees.map((o) => o.dateSortie).sort().pop() || null;
  const enCours = opps.filter((o) => ['demande', 'echange'].includes(o.etape));
  const segs = [];
  if (realisees.length >= 2) segs.push('fidele');
  if (realisees.length || aVenir.length || c.ancien) segs.push('client'); else segs.push('prospect');
  if (achetes.length) segs.push('offreur');
  const tachesRetard = S.taches.some((t) => !t.faite && t.clientId === c.id && t.echeance <= AUJ());
  if (enCours.length || tachesRetard) segs.push('relancer');
  if (derniereSortie && ecart(derniereSortie, AUJ()) > delai('reveil') * 30.4 && !aVenir.length && !enCours.length) segs.push('reveiller');
  return { opps, realisees, aVenir, achetes, recus, ca, dernier, derniereSortie, enCours, segs, nbInter: inter.length };
}

/* ── XP, niveau, série ── */
const xpTotal = () => S.journal.reduce((a, j) => a + (j.xp || 0), 0);
function niveauDe(xp) {
  let i = 0; while (i < NIVEAUX.length - 1 && xp >= NIVEAUX[i + 1].xp) i++;
  const cur = NIVEAUX[i], suiv = NIVEAUX[i + 1];
  return { i, nom: cur.nom, xp, suiv, p: suiv ? (xp - cur.xp) / (suiv.xp - cur.xp) : 1, reste: suiv ? suiv.xp - xp : 0 };
}
function joursActifs() { const s = new Set(); for (const j of S.journal) if (j.xp > 0) s.add(j.le.slice(0, 10)); return s; }
function serie() {
  const s = joursActifs(); const auj = AUJ(); let d = s.has(auj) ? auj : plusJours(auj, -1); let n = 0;
  while (s.has(d)) { n++; d = plusJours(d, -1); }
  let rec = 0, cur = 0; const tous = [...s].sort(); let prec = null;
  for (const j of tous) { cur = prec && ecart(prec, j) === 1 ? cur + 1 : 1; rec = Math.max(rec, cur); prec = j; }
  return { n, faitAujourdhui: s.has(auj), record: rec };
}

/* ── Badges : calculés depuis les données, avec progression visible ── */
function badges() {
  const confirmees = S.opps.filter((o) => o.historique.some((h) => h.etape === 'confirmee')).length;
  let express = 0;
  for (const o of S.opps) { const h = o.historique.find((x) => x.etape !== 'demande'); if (h && (new Date(h.le) - new Date(o.creeLe)) / 36e5 <= 48) express++; }
  const noel = prochaineFete('noel'); const debutSaison = plusJours(noel, -75);
  const bonsNoel = S.bons.filter((b) => b.evenement === 'noel' && b.emisLe >= debutSaison && b.emisLe <= noel).length;
  const avis = S.opps.filter((o) => o.avisDemande).length;
  const fideles = S.clients.filter((c) => S.opps.filter((o) => o.clientId === c.id && o.sujet === 'sortie' && ['realisee', 'fidelisation'].includes(o.etape)).length >= 2).length;
  const sr = serie();
  const semaine = plusJours(AUJ(), -6);
  const faitesSemaine = S.taches.filter((t) => t.faite && t.faiteLe && t.faiteLe.slice(0, 10) >= semaine).length;
  const retard = S.taches.filter((t) => !t.faite && t.echeance < AUJ()).length;
  let moisPlein = 0; const m0 = moisDe(AUJ());
  for (let k = 0; k < 12; k++) if (statsMois(moisDecale(m0, -k)).ca >= S.reglages.objectifs.ca) moisPlein++;
  const avisRecus = S.opps.filter((o) => o.avisRecu).length;
  return [
    { id: 'premiere', nom: 'Première touche', desc: 'Confirmer une première sortie', ic: 'poisson', v: confirmees, cible: 1 },
    { id: 'express', nom: 'Ferrage express', desc: '25 demandes rappelées en moins de 48 h', ic: 'eclair', v: express, cible: 25 },
    { id: 'noel', nom: 'Hotte pleine', desc: '10 bons cadeaux vendus pour Noël', ic: 'cadeau', v: bonsNoel, cible: 10 },
    { id: 'ambassadeur', nom: 'Ambassadeur', desc: '60 avis Google demandés', ic: 'etoile', v: avis, cible: 60 },
    { id: 'echo', nom: 'Bouche-à-oreille', desc: '40 avis reçus', ic: 'coeur', v: avisRecus, cible: 40 },
    { id: 'fidelite', nom: 'Fidélité', desc: '12 clients venus pêcher deux fois ou plus', ic: 'ancre', v: fideles, cible: 12 },
    { id: 'serie7', nom: 'Au fil de l’eau', desc: 'Une série de 7 jours actifs', ic: 'serie', v: Math.max(sr.n, sr.record), cible: 7 },
    { id: 'carnet', nom: 'Carnet à jour', desc: 'Aucune relance en retard et 5 faites dans la semaine', ic: 'coche', v: retard ? 0 : Math.min(5, faitesSemaine), cible: 5 },
    { id: 'moisplein', nom: 'Mois plein', desc: 'Atteindre l’objectif de chiffre d’affaires 3 mois sur 12', ic: 'cible', v: moisPlein, cible: 3 }
  ].map((b) => ({ ...b, gagne: b.v >= b.cible, p: clamp(b.v / b.cible, 0, 1) }));
}

/* ── Journal : chaque action utile laisse une trace (XP + série) ── */
function journaliser(type, label, clientId = null, xp = XP[type] || 0, le = maintenant()) {
  S.journal.push({ id: uid('j'), le, type, label, xp, clientId });
}
function interagir(clientId, type, resume, extra = {}) {
  const i = { id: uid('i'), clientId, type, resume, le: extra.le || maintenant(), sens: extra.sens || 'sortant', oppId: extra.oppId || null };
  if (extra.interne) i.interne = true; // trace de gestion, pas un contact avec la personne
  S.interactions.push(i); return i;
}

/* ── Clients ── */
function trouverClient({ email, tel }) {
  const e = String(email || '').trim().toLowerCase(), t = normTel(tel);
  return S.clients.find((c) => (e && c.email.toLowerCase() === e) || (t.length >= 9 && normTel(c.tel) === t)) || null;
}
function decouperNom(n) { const p = String(n || '').trim().split(/\s+/); return p.length < 2 ? { prenom: p[0] || 'Sans nom', nom: '' } : { prenom: p[0], nom: p.slice(1).join(' ') }; }
function creerClient(d) {
  const c = {
    id: uid('c'), prenom: d.prenom || '', nom: d.nom || '', email: d.email || '', tel: d.tel || '', ville: d.ville || '',
    societe: d.societe || '', adresse: d.adresse || '', cp: d.cp || '',
    source: d.source || 'telephone', tags: d.tags || [], notes: d.notes || '', preference: d.preference || 'tel',
    consentement: { newsletter: !!d.newsletter, le: d.newsletter ? maintenant() : null, origine: d.newsletter ? 'CRM' : null },
    creeLe: d.creeLe || maintenant(), majLe: maintenant(), anonymise: false,
    wp: { userId: null, demandeIds: [] }
  };
  if (d.ancien) c.ancien = true; // client d'avant le CRM : ni prospect, ni purgé
  S.clients.push(c); return c;
}

/* ── Étiquette Silure / Carnassier : un client appartient à un seul carnet ── */
/** Tout ce qui concerne un client, copié pour être rangé dans l'autre carnet. */
function paquetClient(c) {
  const de = (l) => l.filter((x) => x.clientId === c.id); const opps = de(S.opps);
  return JSON.parse(JSON.stringify({
    client: c, opps, taches: de(S.taches), interactions: de(S.interactions), journal: de(S.journal),
    bons: S.bons.filter((b) => b.acheteurId === c.id || (!b.acheteurId && b.beneficiaireId === c.id)), // un bon offert par quelqu'un d'autre reste chez l'acheteur
    ecartees: S.meta.ecartees.filter((k) => [c.id, ...opps.map((o) => o.id)].includes(k.split(':').pop()))
  }));
}
/** Range un paquet dans le carnet courant. Rejouable sans doublon ; fusionne si la personne y est déjà. */
function recevoirPaquet(p, note) {
  const la = client(p.client.id) || trouverClient(p.client); let c = la;
  if (!la) { c = p.client; S.clients.push(c); }
  else if (la.id !== p.client.id) {
    for (const k of ['prenom', 'nom', 'email', 'tel', 'ville', 'societe', 'adresse', 'cp']) if (!la[k] && p.client[k]) la[k] = p.client[k];
    if (p.client.notes && !la.notes.includes(p.client.notes)) la.notes = (la.notes ? la.notes + '\n' : '') + p.client.notes;
    la.tags = [...new Set([...la.tags, ...p.client.tags])]; la.wp.demandeIds = [...new Set([...la.wp.demandeIds, ...p.client.wp.demandeIds])];
    if (!la.consentement.le && p.client.consentement.le) la.consentement = p.client.consentement;
    if (p.client.creeLe < la.creeLe) la.creeLe = p.client.creeLe;
    if (p.client.ancien) la.ancien = true;
  }
  const vers = (id) => (id === p.client.id ? c.id : id);
  const ajouter = (liste, l) => { const la2 = new Set(liste.map((x) => x.id)); for (const x of l) if (!la2.has(x.id)) liste.push(x); };
  for (const k of ['opps', 'taches', 'interactions', 'journal']) ajouter(S[k], p[k].map((x) => ({ ...x, clientId: c.id })));
  ajouter(S.bons, p.bons.map((b) => ({ ...b, acheteurId: vers(b.acheteurId), beneficiaireId: client(vers(b.beneficiaireId)) ? vers(b.beneficiaireId) : null })));
  S.meta.ecartees = [...new Set([...S.meta.ecartees, ...p.ecartees])];
  c.majLe = maintenant(); if (note) interagir(c.id, 'note', note, { interne: true });
  return { id: c.id, fusion: !!la && la.id !== p.client.id };
}
/** Retire du carnet courant un client rangé dans l'autre. S.meta.importes garde ses identifiants : le site ne le recrée pas. */
function retirerClient(id) {
  for (const k of ['opps', 'taches', 'interactions', 'journal']) S[k] = S[k].filter((x) => x.clientId !== id);
  S.bons = S.bons.filter((b) => !(b.acheteurId === id || (!b.acheteurId && b.beneficiaireId === id)));
  for (const b of S.bons) if (b.beneficiaireId === id) b.beneficiaireId = null;
  S.clients = S.clients.filter((x) => x.id !== id);
}

/** Le site donne le nom complet : il remplace un prénom absent ou une simple civilité (« Monsieur DUPONT »). */
function completerPrenom(c, nomSite) {
  const n = decouperNom(nomSite);
  if (c.nom && n.nom.toLowerCase() === c.nom.toLowerCase() && /^(m|mr|mme|mlle|monsieur|madame)?\.?$/i.test(c.prenom)) c.prenom = n.prenom.charAt(0).toUpperCase() + n.prenom.slice(1);
}

/* ── Dossiers (opportunités) ── */
function creerOpp(d) {
  const o = {
    id: uid('o'), clientId: d.clientId, sujet: d.sujet || 'sortie', etape: 'demande',
    pecheurs: d.pecheurs || 1, accomp: d.accomp || 0, jours: d.jours || 1,
    montant: d.montant ?? (d.sujet === 'question' ? 0 : prix(d.pecheurs, d.accomp, d.jours)),
    dateSouhaitee: d.dateSouhaitee || '', dateSortie: d.dateSortie || '', lieu: d.lieu || '', canal: d.canal || 'telephone',
    message: d.message || '', bonId: d.bonId || null, bonEmisId: null, avisDemande: null, avisRecu: null, motifPerte: '',
    creeLe: d.creeLe || maintenant(), etapeLe: d.creeLe || maintenant(), historique: [{ etape: 'demande', le: d.creeLe || maintenant() }],
    wp: { demandeId: d.wpId || null, page: d.page || '' }
  };
  if (d.devis) o.devis = d.devis; // devis calculé par le site : il fait foi, le CRM ne le recalcule pas
  S.opps.push(o); return o;
}

/* ── Tâches ── */
function creerTache(d) {
  if (d.cle && S.taches.some((t) => !t.faite && t.cle === d.cle)) return null;
  const t = { id: uid('t'), titre: d.titre, type: d.type || 'autre', clientId: d.clientId || null, oppId: d.oppId || null, bonId: d.bonId || null, echeance: d.echeance || AUJ(), faite: false, faiteLe: null, cle: d.cle || null, auto: d.auto || null, creeLe: d.creeLe || maintenant() };
  S.taches.push(t); return t;
}
/** Quand un dossier change d'étape, ses relances automatiques devenues sans objet disparaissent. */
function nettoyerTachesAuto(o, etapeQuittee) { S.taches = S.taches.filter((t) => !(t.oppId === o.id && !t.faite && t.auto === etapeQuittee)); }

/**
 * Point d'entrée de la future synchro WordPress (extension destination-contact).
 * payload = { id, sujet:'sortie'|'bon'|'question', date, jours, pecheurs, accomp, nom, tel, email, contact:'tel'|'email', message, page, recu_le }
 * Dédoublonne par e-mail puis téléphone, crée le dossier en « Demande » et la relance « sous 48 h ».
 */
function recevoirDemandeSite(p, canal = 'site') {
  let c = (p.clientId && client(p.clientId)) || trouverClient(p); const nouveau = !c;
  if (!c) c = creerClient({ ...decouperNom(p.nom), email: p.email, tel: p.tel, source: canal === 'site' ? 'site' : (p.source || canal), preference: p.contact, creeLe: p.recu_le });
  else {
    if (!c.email && p.email) c.email = p.email; if (!c.tel && p.tel) c.tel = p.tel;
    completerPrenom(c, p.nom); if (canal === 'site' && p.contact) c.preference = p.contact;
    c.majLe = maintenant();
  }
  if (p.id) c.wp.demandeIds.push(p.id);
  const o = creerOpp({ clientId: c.id, sujet: p.sujet, pecheurs: +p.pecheurs || 1, accomp: +p.accomp || 0, jours: +p.jours || 1, dateSouhaitee: p.date, canal, message: p.message, wpId: p.id, page: p.page, creeLe: p.recu_le, montant: p.montant || undefined, devis: p.devis });
  const libSujet = { sortie: 'une sortie', bon: 'un bon cadeau', question: 'une question' }[o.sujet];
  interagir(c.id, canal === 'site' ? 'formulaire' : canal === 'mail' ? 'mail' : 'appel', `Demande pour ${libSujet}` + (o.sujet !== 'question' ? ` (${formule(o)}, estimation ${euros(o.montant)})` : '') + (p.message ? ` : « ${p.message} »` : ''), { sens: 'entrant', oppId: o.id, le: o.creeLe });
  creerTache({ titre: (p.contact === 'email' ? 'Répondre par e-mail à ' : 'Rappeler ') + nomC(c), type: p.contact === 'email' ? 'mail' : 'appel', clientId: c.id, oppId: o.id, echeance: plusJours(o.creeLe.slice(0, 10), delai('rappel')), cle: 'rappel:' + o.id, auto: 'demande', creeLe: o.creeLe });
  // Une demande arrivée seule par le site ne rapporte pas d'XP : seule la saisie faite par le guide compte.
  if (canal !== 'site') journaliser('demande', 'Demande saisie : ' + nomC(c), c.id, XP.demande, o.creeLe);
  return { client: c, opp: o, nouveau };
}

/** Change l'étape d'un dossier et déclenche les automatismes métier. */
function appliquerEtape(o, cible, extra = {}) {
  const avant = o.etape; const c = client(o.clientId); const le = extra.le || maintenant();
  if (avant === cible) return;
  Object.assign(o, extra.champs || {});
  o.etape = cible; o.etapeLe = le; o.historique.push({ etape: cible, le });
  nettoyerTachesAuto(o, avant);
  const n = nomC(c);
  if (cible === 'perdue') {
    interagir(o.clientId, 'etape', 'Dossier perdu' + (o.motifPerte ? ' : ' + o.motifPerte : ''), { oppId: o.id, le });
    journaliser('etape', 'Dossier clos : ' + n, o.clientId, 2, le);
    return;
  }
  interagir(o.clientId, 'etape', 'Passage à « ' + etape(cible).nom + ' »', { oppId: o.id, le });
  const gain = XP[cible] || 0;
  if (o.sujet !== 'bon' && (rangEtape(cible) > rangEtape(avant) || avant === 'perdue')) journaliser(cible, etape(cible).nom + ' : ' + n, o.clientId, gain, le);
  if (cible === 'echange') creerTache({ titre: 'Relancer ' + n + ' sur sa sortie', type: 'appel', clientId: o.clientId, oppId: o.id, echeance: plusJours(le.slice(0, 10), delai('relance')), cle: 'relance:' + o.id, auto: 'echange', creeLe: le });
  if (cible === 'confirmee' && o.sujet === 'sortie' && o.dateSortie) {
    creerTache({ titre: 'Préparer la sortie de ' + n + ' (point de rendez-vous, matériel)', type: 'preparation', clientId: o.clientId, oppId: o.id, echeance: o.dateSortie > AUJ() ? plusJours(o.dateSortie, -1) : AUJ(), cle: 'prep:' + o.id, auto: 'confirmee', creeLe: le });
  }
  if (cible === 'realisee' && o.sujet === 'sortie') {
    interagir(o.clientId, 'sortie', 'Sortie réalisée' + (o.lieu ? ' à ' + o.lieu : '') + ' (' + formule(o) + ')', { oppId: o.id, le });
    if (!o.avisDemande) creerTache({ titre: 'Demander un avis Google à ' + n, type: 'avis', clientId: o.clientId, oppId: o.id, echeance: plusJours(le.slice(0, 10), 1), cle: 'avis:' + o.id, auto: 'realisee', creeLe: le });
  }
}
function recevoirAvis(o, le = maintenant()) {
  if (o.avisRecu) return;
  o.avisRecu = le.slice(0, 10); if (!o.avisDemande) o.avisDemande = o.avisRecu;
  interagir(o.clientId, 'avis', 'Avis Google reçu', { oppId: o.id, le });
  journaliser('avis', 'Avis reçu de ' + nomC(client(o.clientId)), o.clientId, XP.avisRecu, le);
}
function demanderAvis(o, le = maintenant()) {
  if (o.avisDemande) return;
  o.avisDemande = le.slice(0, 10);
  S.taches.filter((t) => t.cle === 'avis:' + o.id && !t.faite).forEach((t) => { t.faite = true; t.faiteLe = le; });
  interagir(o.clientId, 'avis', 'Avis Google demandé (lien envoyé)', { oppId: o.id, le });
  journaliser('avis', 'Avis demandé à ' + nomC(client(o.clientId)), o.clientId, XP.avis, le);
}

/* ── Bons cadeaux ── */
function codeBon(ev) {
  const al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  do { s = ''; for (let i = 0; i < 4; i++) s += al[Math.floor(Math.random() * al.length)]; } while (S.bons.some((b) => b.code.endsWith(s)));
  return 'DS-' + (EVENEMENTS[ev]?.court || 'DS') + '-' + s;
}
function emettreBon(d) {
  const emis = d.emisLe || AUJ();
  const b = {
    id: uid('b'), code: d.code || codeBon(d.evenement), evenement: d.evenement || 'autre', acheteurId: d.acheteurId || null,
    beneficiaire: d.beneficiaire || '', beneficiaireId: d.beneficiaireId || null, pecheurs: d.pecheurs || 1, accomp: d.accomp || 0,
    montant: d.montant ?? prix(d.pecheurs, d.accomp, 1), emisLe: emis, expireLe: d.expireLe || plusMois(emis, S.reglages.validiteBons),
    utiliseLe: null, oppId: null, message: d.message || '', prolonge: 0
  };
  S.bons.push(b);
  if (d.paiement) b.paiement = d.paiement;
  if (d.wpId) b.wpId = d.wpId;
  if (b.acheteurId) {
    interagir(b.acheteurId, 'bon', `Bon cadeau ${EVENEMENTS[b.evenement].nom} acheté pour ${b.beneficiaire || 'un proche'} (${euros(b.montant)}, ${b.code})`, { le: emis + 'T10:00' });
    // Un bon vendu seul par le site ne rapporte pas d'XP (même règle que les demandes du site).
    if (!d.sansXp) journaliser('bon', 'Bon cadeau vendu : ' + b.code, b.acheteurId, XP.bon, d.journalLe || maintenant());
  }
  return b;
}
function utiliserBon(b, { dateSortie, lieu, beneficiaire, realisee }, le = maintenant()) {
  let c = b.beneficiaireId ? client(b.beneficiaireId) : null;
  if (!c) { c = creerClient({ ...decouperNom(beneficiaire || b.beneficiaire), source: 'bon', creeLe: le }); b.beneficiaireId = c.id; }
  const o = creerOpp({ clientId: c.id, sujet: 'sortie', pecheurs: b.pecheurs, accomp: b.accomp, montant: b.montant, dateSortie, lieu, canal: 'bon', bonId: b.id, creeLe: le, message: 'Sortie offerte (bon ' + b.code + ')' });
  b.utiliseLe = le.slice(0, 10); b.oppId = o.id;
  interagir(c.id, 'bon', 'Bon ' + b.code + ' utilisé pour une sortie le ' + dateCourte(dateSortie), { oppId: o.id, le, sens: 'entrant' });
  journaliser('bonUtilise', 'Bon ' + b.code + ' transformé en sortie', c.id, XP.bonUtilise, le);
  appliquerEtape(o, 'confirmee', { le });
  if (realisee) appliquerEtape(o, 'realisee', { le });
  return { client: c, opp: o };
}

/* ── RGPD ── */
function exporterClient(c) {
  const st = statsClient(c);
  return {
    export: { le: maintenant(), responsable: S.reglages.entreprise, base: 'Article 15 et 20 du RGPD (accès et portabilité)' },
    personne: { prenom: c.prenom, nom: c.nom, societe: c.societe || '', email: c.email, tel: c.tel, adresse: c.adresse || '', codePostal: c.cp || '', ville: c.ville, source: SOURCES[c.source] || c.source, consentement: c.consentement, notes: c.notes, creeLe: c.creeLe },
    dossiers: st.opps.map((o) => ({ sujet: o.sujet, etape: etape(o.etape).nom, formule: formule(o), montant: o.montant, devisDuSite: o.devis || null, dateSouhaitee: o.dateSouhaitee, dateSortie: o.dateSortie, lieu: o.lieu, creeLe: o.creeLe })),
    bonsAchetes: st.achetes.map((b) => ({ code: b.code, montant: b.montant, emisLe: b.emisLe, expireLe: b.expireLe, utiliseLe: b.utiliseLe })),
    echanges: S.interactions.filter((i) => i.clientId === c.id).map((i) => ({ le: i.le, type: TYPES_INTER[i.type]?.nom || i.type, resume: i.resume }))
  };
}
/** Anonymiser : garde les montants (obligations comptables), efface tout ce qui identifie la personne. */
function anonymiser(c) {
  Object.assign(c, { prenom: 'Client', nom: 'anonymisé', email: '', tel: '', ville: '', societe: '', adresse: '', cp: '', notes: '', tags: [], anonymise: true, consentement: { newsletter: false, le: null, origine: null }, majLe: maintenant() });
  for (const i of S.interactions) if (i.clientId === c.id) i.resume = TYPES_INTER[i.type]?.nom || 'Échange';
  for (const o of S.opps) if (o.clientId === c.id) o.message = '';
  for (const b of S.bons) if (b.beneficiaireId === c.id) b.beneficiaire = 'Bénéficiaire anonymisé';
  S.taches = S.taches.filter((t) => t.clientId !== c.id || t.faite);
}
function supprimerClient(c) {
  S.clients = S.clients.filter((x) => x.id !== c.id);
  S.interactions = S.interactions.filter((i) => i.clientId !== c.id);
  S.taches = S.taches.filter((t) => t.clientId !== c.id);
  S.opps = S.opps.filter((o) => o.clientId !== c.id);
  S.journal.forEach((j) => { if (j.clientId === c.id) { j.clientId = null; j.label = j.label.replace(nomC(c), 'un client'); } });
}
function prospectsAPurger() {
  const lim = plusMois(AUJ(), -S.reglages.conservationProspects);
  return S.clients.filter((c) => { const st = statsClient(c); return !c.anonymise && st.segs.includes('prospect') && !st.achetes.length && st.dernier.slice(0, 10) < lim; });
}
