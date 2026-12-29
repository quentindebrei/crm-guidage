/* ──────────────────────────────────────────────────────────────
   Factures et avoirs (29/12/2026).
   - Deux façons de facturer : depuis un dossier du tunnel (la facture se PRÉPARE toute seule au passage
     en « Réalisée », le guide relit et émet), ou « Nouvelle facture » pour un client hors site (appel direct).
   - En ligne, c'est la base qui numérote et fige (supabase/003_factures.sql) : une seule suite F-AAAA-0001
     PAR ACTIVITÉ depuis le 29/12/2026 (supabase/004) : F-S-AAAA-0001 / A-S-… (Silure), F-C-AAAA-0001 / A-C-… (Carnassier).
     Rien ici ne modifie une pièce émise.
   - Identité légale commune (même EI) ; e-mail, téléphone, nom commercial, couleurs et produits propres à chaque activité.
   - Produits et prix lus sur le site de l'activité (GET /wp-json/ds-crm/v1/tarifs ; séjours carnassier calculés par
     le site, POST /devis), sinon avec les tarifs des Réglages du CRM.
   - Hors ligne (fichier local de test), les pièces vivent dans ce navigateur, avec un avertissement.
   - Vendeur en franchise de TVA, clients particuliers : « TVA non applicable, art. 293 B du CGI ».
   - Le PDF est dessiné par jsPDF (chargé à la demande, empreinte SRI vérifiée), aux couleurs de l'activité.
   ────────────────────────────────────────────────────────────── */
const JSPDF_URL = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js';
const JSPDF_SRI = 'sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3';
const LOGOS_ACT = { silure: '__LOGO__', carnassier: '__LOGO_CARNASSIER__' }; // remplacés au build par les images des deux sites

/** Coordonnées du vendeur, communes aux deux activités (même entreprise). */
const ENTREPRISE_DEFAUT = {
  nom: 'Jean-Christophe Conejero', statut: 'EI', micro: true, siren: '912 367 802',
  adresse: '9 avenue Aspirant Buffer', cp: '81600', ville: 'Gaillac',
  mention: '', penalites: 'En cas de retard de paiement, pénalités au taux d’intérêt légal en vigueur.', escompte: 'Escompte pour paiement anticipé : néant.'
};
/** Gabarit par activité (couleurs reprises des sites, comme les e-mails). */
const GABARITS = {
  silure: { nom: 'Guidage-silure.com', titre: 'Guide de pêche du silure', site: 'guidage-silure.com', email: 'contact@guidage-silure.com', fonce: '#1d352c', accent: '#b98a3e', designation: 'Journée de guidage pêche du silure' },
  carnassier: { nom: 'Guidage-carnassier.com', titre: 'Séjours pêche du carnassier en Espagne', site: 'guidage-carnassier.com', email: 'contact@guidage-carnassier.com', fonce: '#25393d', accent: '#e2590f', designation: 'Séjour guidé pêche du carnassier' }
};
const MODES_REGLEMENT = ['Carte bancaire', 'Carte bancaire (en ligne)', 'Virement', 'Chèque', 'Espèces', 'Bon cadeau'];
const AUTO_FACTURE = { preparer: 'Préparer la facture, je relis et j’émets', emettre: 'L’émettre toute seule', rien: 'Ne rien faire' };

const FACT = { liste: [], entreprise: null, charge: false, enCours: false };

/* ── Produits préenregistrés et prix automatiques, par activité ──
   Source : le site de l'activité (back-office), lu par GET …/ds-crm/v1/tarifs (prix publics, sans jeton).
   Séjours carnassier : le site calcule lui-même (grille, dégressifs, promotions automatiques, option annulation)
   par POST …/ds-crm/v1/devis, comme pour son formulaire. Site injoignable : tarifs des Réglages du CRM. */
const URL_API_SITE = (typeof URL_MAIL === 'string' ? URL_MAIL : '').replace(/message$/, '');
const TARIFS = { site: null, le: 0 };
async function chargerTarifs(forcer = false) {
  if (!URL_API_SITE) return null;
  if (TARIFS.site && !forcer && Date.now() - TARIFS.le < 10 * 60000) return TARIFS.site;
  try {
    const r = await fetch(URL_API_SITE + 'tarifs', { credentials: 'omit', cache: 'no-store' }); const j = await r.json();
    if (r.ok && j.ok) { TARIFS.site = j; TARIFS.le = Date.now(); }
  } catch (e) { /* site injoignable : on garde les tarifs du CRM */ }
  return TARIFS.site;
}
/** Prix à la journée : ceux du site s'il répond, sinon les Réglages du CRM. */
function tarifsJour() {
  const t = TARIFS.site?.tarifs; const r = S.reglages.tarifs;
  return t ? { solo: +t.solo?.prix || r.solo, duo: +t.duo?.prix || r.duo, groupe: +t.groupe?.prix || r.groupe, acc: +t.acc?.prix || r.acc, source: 'site' } : { ...r, source: 'crm' };
}
function produits() {
  const sj = TARIFS.site?.sejours; const g = reglagesFactures();
  if (ACTIVITE === 'carnassier' && sj?.formules?.length) {
    return [...sj.formules.map((f) => ({ id: 'sejour:' + f.id, nom: f.nom, type: 'sejour', formule: f.id, jours: +f.jours || 1 })),
      { id: 'libre', nom: 'Autre prestation (prix libre)', type: 'libre' }];
  }
  return [{ id: 'journee', nom: g.designation, type: 'journee', jours: 1 },
    { id: 'bon', nom: 'Bon cadeau, ' + g.designation.toLowerCase(), type: 'journee', jours: 1 },
    { id: 'libre', nom: 'Autre prestation (prix libre)', type: 'libre' }];
}
const libJours = (j) => j + ' jour' + (j > 1 ? 's' : '');
/** Lignes de facture pour un produit. Les séjours carnassier sont chiffrés par le site. */
async function lignesProduit(pr, { pecheurs = 1, accomp = 0, jours = 1, annulation = false } = {}) {
  const p = Math.max(1, Math.round(+pecheurs || 1)), a = Math.max(0, Math.round(+accomp || 0)), j = Math.max(1, Math.round(+jours || 1));
  if (pr.type === 'libre') return [{ designation: '', detail: '', quantite: 1, pu_centimes: 0 }];
  if (pr.type === 'sejour') {
    const r = await fetch(URL_API_SITE + 'devis', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, credentials: 'omit',
      body: JSON.stringify({ formule: pr.formule, pecheurs: p, accomp: a, jours: j, annulation: !!annulation }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok || !d.lignes?.length) throw new Error(d.message || 'Le site n’a pas chiffré le séjour');
    return d.lignes.map((l) => ({ designation: String(l.libelle), detail: '', quantite: 1, pu_centimes: Math.round(+l.montant * 100) }));
  }
  const t = tarifsJour(); const pu = p === 1 ? t.solo : p === 2 ? t.duo : t.groupe;
  const l = [{ designation: pr.nom, detail: (p === 1 ? '1 pêcheur' : p + ' pêcheurs à ' + eurosC(Math.round(pu * 100)) + ' par personne') + ', ' + libJours(j), quantite: p * j, pu_centimes: Math.round(pu * 100) }];
  if (a) l.push({ designation: 'Accompagnant non pêcheur', detail: a + ' × ' + libJours(j), quantite: a * j, pu_centimes: Math.round(t.acc * 100) });
  return l;
}
function produitHTML() {
  const ps = produits(); const sj = TARIFS.site?.sejours;
  return `<div class="f-produit"><div class="f-produit-champs">
      <div class="champ"><label for="ff-prod">Produit</label><select id="ff-prod" name="prod">${ps.map((x) => `<option value="${esc(x.id)}">${esc(x.nom)}</option>`).join('')}</select></div>
      <div class="champ"><label for="ff-pp">Pêcheurs</label><input id="ff-pp" name="prod-p" type="number" min="1" max="12" value="1" inputmode="numeric"></div>
      <div class="champ"><label for="ff-pa">Accomp.</label><input id="ff-pa" name="prod-a" type="number" min="0" max="12" value="0" inputmode="numeric"></div>
      <div class="champ"><label for="ff-pj">Jours</label><input id="ff-pj" name="prod-j" type="number" min="1" max="${MAX_JOURS}" value="${ps[0]?.jours || 1}" inputmode="numeric"></div></div>
    ${ACTIVITE === 'carnassier' && sj?.annulation ? `<label class="interrupteur"><input type="checkbox" name="prod-annul"><i></i><span>Option annulation</span></label>` : ''}
    <div class="boutons"><button type="button" class="btn btn--verre btn--petit" data-f-produit><span>${I('coche')}Remplir les lignes et le prix</span></button>
      <small class="discret">${TARIFS.site ? 'Prix du site ' + esc(reglagesFactures().site) : 'Site injoignable : tarifs des Réglages du CRM'}</small></div></div>`;
}
const centimes = (e) => Math.round((+String(e).replace(',', '.') || 0) * 100);
const eurosC = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\u00a0€';
const totalLignes = (l) => l.reduce((s, x) => s + Math.round((+x.quantite || 0) * (+x.pu_centimes || 0)), 0);
const reglagesFactures = () => ({ auto: 'preparer', tel: S.reglages.tel || '', ...GABARITS[ACTIVITE], ...(S.reglages.factures || {}) });
const LETTRE = { silure: 'S', carnassier: 'C' };
const entreprise = () => ({ ...ENTREPRISE_DEFAUT, ...(FACT.entreprise || {}) });
const vendeurManque = (v = entreprise()) => [...[['nom', 'nom'], ['siren', 'SIREN'], ['adresse', 'adresse'], ['ville', 'ville']].filter(([k]) => !String(v[k] || '').trim()).map(([, l]) => l),
  ...(v.micro ? [] : ['la franchise de TVA (les factures avec TVA ne sont pas prévues)'])];
const dateFr = (s) => (s ? parse(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const facturesDe = (oId) => FACT.liste.filter((f) => f.dossier_id === oId);
/** Facture en vigueur d'un dossier : émise et sans avoir. */
const factureActive = (oId) => facturesDe(oId).find((f) => f.serie === 'F' && !FACT.liste.some((a) => a.cite === f.numero));

/* ── Chargement / enregistrement (en ligne : Supabase ; sinon : ce navigateur) ── */
const CLE_FACT = 'ds-crm-factures', CLE_ENT = 'ds-crm-entreprise';
async function chargerFactures(forcer = false) {
  if ((FACT.charge && !forcer) || FACT.enChargement) return;
  if (NUAGE && !(sb && nuage.utilisateur)) return; // en ligne mais pas encore connecté : on attend
  FACT.enChargement = true;
  try { await chargerFacturesSuite(); } finally { FACT.enChargement = false; }
}
async function chargerFacturesSuite() {
  if (NUAGE) {
    const [f, e] = await Promise.all([sb.from('factures').select('*').order('emise_le'), sb.from('entreprise').select('donnees').eq('id', 1).maybeSingle()]);
    if (f.error) { toast('Factures non chargées', { sous: f.error.message, ic: 'alerte', duree: 8000 }); return; }
    FACT.liste = f.data || []; FACT.entreprise = e.data?.donnees || null;
  } else {
    try { FACT.liste = JSON.parse(localStorage.getItem(CLE_FACT) || '[]'); FACT.entreprise = JSON.parse(localStorage.getItem(CLE_ENT) || 'null'); } catch (err) { FACT.liste = []; }
  }
  FACT.charge = true; FACT.le = Date.now(); rafraichir();
}
async function enregistrerEntreprise(d) {
  if (NUAGE && sb) { const { error } = await sb.rpc('enregistrer_entreprise', { p_donnees: d }); if (error) throw error; }
  else localStorage.setItem(CLE_ENT, JSON.stringify(d));
  FACT.entreprise = d;
}
/** Émet une pièce. En ligne : numéro et figeage par la base. Hors ligne : imitation locale (essais seulement). */
async function emettrePiece(piece) {
  if (NUAGE && sb) {
    const { data, error } = await sb.rpc('emettre_piece', { p_activite: ACTIVITE, p_piece: piece });
    if (error) throw new Error(error.message);
    FACT.liste.push(data); return data;
  }
  const an = new Date().getFullYear(); const rang = FACT.liste.filter((f) => f.serie === piece.serie && f.activite === ACTIVITE && f.annee === an).length + 1;
  const numero = piece.serie + '-' + LETTRE[ACTIVITE] + '-' + an + '-' + String(rang).padStart(4, '0');
  const orig = piece.cite ? FACT.liste.find((f) => f.numero === piece.cite && f.activite === ACTIVITE) : null;
  if (piece.serie === 'A' && (!orig || FACT.liste.some((f) => f.cite === orig.numero))) throw new Error('Cette facture a déjà un avoir');
  const tot = piece.serie === 'A' ? -Math.abs(orig.total_centimes) : totalLignes(piece.donnees.lignes);
  const f = { numero, serie: piece.serie, annee: an, rang, activite: ACTIVITE, emise_le: new Date().toISOString(), date_piece: AUJ(), total_centimes: tot,
    client_id: piece.client_id || null, dossier_id: piece.dossier_id || null, cite: orig?.numero || null,
    donnees: { ...piece.donnees, numero, serie: piece.serie, total_centimes: tot, date_piece: AUJ(), cite: orig?.numero || null, cite_le: orig?.date_piece || null } };
  FACT.liste.push(f); localStorage.setItem(CLE_FACT, JSON.stringify(FACT.liste)); return f;
}

/* ── Brouillon depuis un dossier ── */
function lignesDossier(o) {
  const g = reglagesFactures(); const montant = Math.round((o.devis?.montant ?? o.montant ?? 0) * 100);
  const quoi = o.sujet === 'bon' ? 'Bon cadeau, ' + g.designation.toLowerCase() : g.designation;
  const detail = [formule(o), o.dateSortie && (o.jours || 1) > 1 ? 'à partir du ' + dateFr(o.dateSortie) : o.dateSortie ? 'le ' + dateFr(o.dateSortie) : '', ACTIVITE === 'silure' && o.lieu ? 'secteur ' + o.lieu : ''].filter(Boolean).join(' · ');
  return [{ designation: quoi, detail, quantite: 1, pu_centimes: montant }];
}
function brouillonDossier(o) {
  const c = client(o.clientId); const paye = Math.round((o.paiements || []).reduce((s, p) => s + p.montant, 0) * 100);
  const lignes = lignesDossier(o); const tot = totalLignes(lignes);
  return {
    dossierId: o.id, clientId: o.clientId, prepareLe: maintenant(), datePrestation: o.dateSortie || AUJ(), lignes, note: '',
    client: { nom: nomC(c), adresse: c?.adresse || '', cp: c?.cp || '', ville: c?.ville || '', email: c?.email || '' },
    reglement: o.bonId ? { mode: 'Bon cadeau', le: o.dateSortie || AUJ(), montant_centimes: tot } : paye ? { mode: 'Carte bancaire (en ligne)', le: (o.paiements.at(-1).le || AUJ()).slice(0, 10), montant_centimes: Math.min(paye, tot) } : null
  };
}
/* Passage en « Réalisée » : la facture se prépare (réglage par défaut, choisi par Quentin le 29/12/2026). */
const appliquerEtapeSansFacture = appliquerEtape;
appliquerEtape = function (o, cible, extra = {}) {
  const avant = o.etape; const r = appliquerEtapeSansFacture(o, cible, extra);
  const mode = reglagesFactures().auto;
  // Seulement pour une sortie qui vient d'avoir lieu (pas pour l'historique rejoué par les données fictives ou un import).
  const recente = String(extra.le || maintenant()).slice(0, 10) >= plusJours(AUJ(), -7);
  if (cible === 'realisee' && avant !== 'realisee' && recente && mode !== 'rien' && o.sujet === 'sortie' && !o.factureBrouillon && !factureActive(o.id)) {
    o.factureBrouillon = brouillonDossier(o);
    if (mode === 'emettre') setTimeout(() => emettreBrouillon(o.id, { silencieux: true }), 600);
  }
  return r;
};

/* ── Pièce complète (ce qui est figé à l'émission) ── */
function pieceDe(b, serie = 'F', cite = null) {
  const g = reglagesFactures(); const v = entreprise();
  return {
    serie, cite, client_id: b.clientId || null, dossier_id: b.dossierId || null,
    donnees: {
      activite: ACTIVITE, gabarit: { nom: g.nom, titre: g.titre, site: g.site, fonce: g.fonce, accent: g.accent },
      vendeur: { nom: v.nom.trim(), statut: v.statut, micro: !!v.micro, siren: v.siren.trim(), adresse: v.adresse.trim(), cp: v.cp.trim(), ville: v.ville.trim(), tel: String(g.tel || '').trim(), email: String(g.email || '').trim(), mention: v.mention.trim() },
      client: { nom: b.client.nom.trim(), adresse: b.client.adresse.trim(), cp: b.client.cp.trim(), ville: b.client.ville.trim() },
      date_prestation: b.datePrestation, nature: 'Prestation de services',
      lignes: b.lignes.map((l) => ({ designation: String(l.designation).trim(), detail: String(l.detail || '').trim(), quantite: +l.quantite, pu_centimes: Math.round(+l.pu_centimes) })),
      reglement: b.reglement && b.reglement.mode ? b.reglement : null, note: (b.note || '').trim(),
      mentions: { tva: 'TVA non applicable, art. 293 B du CGI.', escompte: v.escompte, penalites: v.penalites, cgv: 'Conditions générales de vente : ' + g.site + '/cgv/' }
    }
  };
}

/* ── Aperçu HTML (même dessin que le PDF) ── */
function papierHTML(d, { brouillon = false, annulee = false } = {}) {
  const g = d.gabarit; const av = d.serie === 'A'; const tot = d.total_centimes ?? totalLignes(d.lignes); const v = d.vendeur; const c = d.client;
  const reste = d.reglement ? tot - (d.reglement.montant_centimes || 0) : tot;
  return `<div class="papier" style="--f-fonce:${esc(g.fonce)};--f-accent:${esc(g.accent)}">${brouillon ? '<div class="filigrane">BROUILLON</div>' : ''}${annulee ? '<div class="tampon">ANNULÉE PAR AVOIR</div>' : ''}
    <div class="p-bande"><div class="p-marque"><img src="${LOGOS_ACT[d.activite]}" alt=""><div><b>${esc(g.nom)}</b><small>${esc(g.titre)}</small></div></div>
      <div class="p-titre"><h3>${av ? 'Avoir' : 'Facture'}</h3><span>n° ${esc(d.numero || 'attribué à l’émission')}</span></div></div>
    <div class="p-corps">
      <div class="p-parties"><div><h4>De</h4><p>${[`${v.nom}, Entrepreneur individuel (${v.statut})`, v.adresse, (v.cp + ' ' + v.ville).trim(), v.siren && 'SIREN ' + v.siren, [v.email, v.tel].filter(Boolean).join(' · ')].filter(Boolean).map(esc).join('<br>')}</p></div>
        <div><h4>Pour</h4><p>${[c.nom, c.adresse, (c.cp + ' ' + c.ville).trim()].filter(Boolean).map(esc).join('<br>')}</p></div></div>
      <div class="p-dates"><div><small>Date d’émission</small><b>${d.date_piece ? dateFr(d.date_piece) : 'à l’émission'}</b></div><div><small>Date de la prestation</small><b>${esc(dateFr(d.date_prestation))}</b></div><div><small>Nature</small><b>${esc(d.nature)}</b></div></div>
      ${av ? `<p class="p-cite">Avoir sur la facture n° ${esc(d.cite)} du ${esc(dateFr(d.cite_le))}, qu’il annule en totalité.</p>` : ''}
      <table class="p-lignes"><thead><tr><th>Désignation</th><th class="n">Qté</th><th class="n">Prix unitaire</th><th class="n">Montant</th></tr></thead>
        <tbody>${d.lignes.map((l) => `<tr><td>${esc(l.designation)}${l.detail ? `<small>${esc(l.detail)}</small>` : ''}</td><td class="n">${+l.quantite}</td><td class="n">${eurosC(l.pu_centimes)}</td><td class="n">${eurosC((av ? -1 : 1) * Math.round(l.quantite * l.pu_centimes))}</td></tr>`).join('')}</tbody></table>
      <div class="p-totaux"><div class="gros"><span>${av ? 'Montant de l’avoir' : 'Total à payer'}</span><span>${eurosC(tot)}</span></div>
        ${!av && d.reglement ? `<div class="regle"><span>Réglé le ${esc(dateFr(d.reglement.le))} · ${esc(d.reglement.mode)}</span><span>${eurosC(d.reglement.montant_centimes)}</span></div>${reste > 0 ? `<div><span>Reste à payer, à réception</span><span>${eurosC(reste)}</span></div>` : ''}` : !av ? '<div><span>Paiement à réception de la facture</span></div>' : ''}</div>
      ${d.note ? `<p class="p-note">${esc(d.note)}</p>` : ''}
      <div class="p-mentions"><p><b>${esc(d.mentions.tva)}</b></p><p>${esc(d.mentions.escompte)} ${esc(d.mentions.penalites)}</p><p>${esc(d.mentions.cgv)}</p>${v.mention ? `<p>${esc(v.mention)}</p>` : ''}</div>
    </div>
    <div class="p-pied"><span>${esc(g.site)}</span><span>${esc(v.nom)} · EI · SIREN ${esc(v.siren)}</span></div></div>`;
}

/* ── PDF ── */
let jspdfPret = null;
function chargerJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  return (jspdfPret ||= new Promise((ok, ko) => {
    const s = Object.assign(document.createElement('script'), { src: JSPDF_URL, integrity: JSPDF_SRI, crossOrigin: 'anonymous' });
    s.onload = () => (window.jspdf ? ok(window.jspdf) : ko(new Error('PDF indisponible')));
    s.onerror = () => { jspdfPret = null; ko(new Error('Le module PDF ne se charge pas (réseau ?)')); };
    document.head.append(s);
  }));
}
/** Logo WebP → PNG (jsPDF ne lit pas le WebP). */
function logoPNG(src) {
  return new Promise((ok) => { const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 360; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(180, 180, 180, 0, 7); x.fill(); x.drawImage(im, 24, 24, 312, 312); ok(cv.toDataURL('image/png')); }; im.onerror = () => ok(null); im.src = src; });
}
const hexRVB = (h) => { const m = String(h).replace('#', ''); const n = parseInt(m.length === 3 ? m.replace(/./g, '$&$&') : m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Dessine la pièce sur un document jsPDF (A4, mm). Exportée pour les essais hors navigateur. */
function dessinerPDF(doc, d, logo, { annulee = false } = {}) {
  const g = d.gabarit; const F = hexRVB(g.fonce), A = hexRVB(g.accent); const av = d.serie === 'A';
  const L = 210, M = 18; const tot = d.total_centimes; const v = d.vendeur, c = d.client;
  const police = (graisse, taille, coul = [27, 36, 32]) => { doc.setFont('helvetica', graisse); doc.setFontSize(taille); doc.setTextColor(...coul); };
  // Bandeau avec vague
  doc.setFillColor(...F); doc.rect(0, 0, L, 52, 'F');
  doc.setFillColor(255, 255, 255);
  doc.lines([[30, -6, 70, -6, 100, -2], [30, 4, 80, 6, 110, -3], [0, 12], [-210, 0]], 0, 52, [1, 1], 'F', true);
  if (logo) doc.addImage(logo, 'PNG', M, 11, 28, 28);
  police('bold', 17, [255, 255, 255]); doc.text(g.nom, M + 34, 23);
  police('normal', 9, [220, 228, 224]); doc.text(g.titre, M + 34, 29);
  police('bold', 26, [255, 255, 255]); doc.text(av ? 'Avoir' : 'Facture', L - M, 24, { align: 'right' });
  police('normal', 10, [235, 240, 237]); doc.text('n° ' + d.numero, L - M, 31, { align: 'right' });
  // Parties
  let y = 66;
  police('bold', 8, A); doc.text('DE', M, y); doc.text('POUR', 118, y);
  police('normal', 9.5); const de = [v.nom + ', Entrepreneur individuel (' + v.statut + ')', v.adresse, (v.cp + ' ' + v.ville).trim(), 'SIREN ' + v.siren, [v.email, v.tel].filter(Boolean).join(' · ')].filter(Boolean);
  const pour = [c.nom, c.adresse, (c.cp + ' ' + c.ville).trim()].filter(Boolean);
  const deL = de.flatMap((t) => doc.splitTextToSize(t, 90)); const pourL = pour.flatMap((t) => doc.splitTextToSize(t, 74));
  doc.text(deL, M, y + 5.5, { lineHeightFactor: 1.45 }); doc.text(pourL, 118, y + 5.5, { lineHeightFactor: 1.45 });
  y += 8 + Math.max(deL.length, pourL.length) * 4.9;
  // Bandeau des dates
  doc.setFillColor(...F.map((x) => Math.round(x * 0.08 + 255 * 0.92))); doc.roundedRect(M, y, L - 2 * M, 15, 2, 2, 'F');
  [['Date d’émission', dateFr(d.date_piece)], ['Date de la prestation', dateFr(d.date_prestation)], ['Nature', d.nature]].forEach(([k, val], i) => {
    const x = M + 5 + i * 58; police('normal', 7.5, [91, 104, 98]); doc.text(k, x, y + 5.6); police('bold', 9.5); doc.text(val, x, y + 11);
  });
  y += 24;
  if (av) { police('normal', 9.5); doc.text(doc.splitTextToSize('Avoir sur la facture n° ' + d.cite + ' du ' + dateFr(d.cite_le) + ', qu’il annule en totalité.', L - 2 * M), M, y); y += 9; }
  // Lignes
  const cols = [M, L - M - 62, L - M - 32, L - M];
  police('bold', 8, [91, 104, 98]); doc.text('Désignation', cols[0], y); doc.text('Qté', cols[1], y, { align: 'right' }); doc.text('Prix unitaire', cols[2], y, { align: 'right' }); doc.text('Montant', cols[3], y, { align: 'right' });
  doc.setDrawColor(...F); doc.setLineWidth(0.5); doc.line(M, y + 2.5, L - M, y + 2.5); y += 8;
  for (const l of d.lignes) {
    police('normal', 9.5); const t = doc.splitTextToSize(l.designation, cols[1] - M - 14); doc.text(t, M, y, { lineHeightFactor: 1.35 });
    doc.text(String(l.quantite), cols[1], y, { align: 'right' }); doc.text(eurosC(l.pu_centimes), cols[2], y, { align: 'right' }); doc.text(eurosC((av ? -1 : 1) * Math.round(l.quantite * l.pu_centimes)), cols[3], y, { align: 'right' });
    let h = t.length * 4.6;
    if (l.detail) { police('normal', 8, [107, 119, 114]); const dl = doc.splitTextToSize(l.detail, cols[1] - M - 14); doc.text(dl, M, y + h, { lineHeightFactor: 1.35 }); h += dl.length * 3.9; }
    y += h + 3; doc.setDrawColor(227, 232, 229); doc.setLineWidth(0.25); doc.line(M, y - 1, L - M, y - 1); y += 4;
    if (y > 230) { doc.addPage(); y = 24; }
  }
  // Totaux
  y += 2; const xT = L - M - 86;
  doc.setFillColor(...F); doc.roundedRect(xT, y, 86, 11, 2, 2, 'F');
  police('bold', 11, [255, 255, 255]); doc.text(av ? 'Montant de l’avoir' : 'Total à payer', xT + 4, y + 7.3); doc.text(eurosC(tot), L - M - 4, y + 7.3, { align: 'right' }); y += 17;
  if (!av && d.reglement) {
    police('bold', 9, A); doc.text('Réglé le ' + dateFr(d.reglement.le) + ' · ' + d.reglement.mode, xT, y); doc.text(eurosC(d.reglement.montant_centimes), L - M, y, { align: 'right' }); y += 5.5;
    const reste = tot - d.reglement.montant_centimes; if (reste > 0) { police('normal', 9); doc.text('Reste à payer, à réception', xT, y); doc.text(eurosC(reste), L - M, y, { align: 'right' }); y += 5.5; }
  } else if (!av) { police('normal', 9); doc.text('Paiement à réception de la facture', xT, y); y += 5.5; }
  if (d.note) { y += 4; police('bold', 9.5, A); const n = doc.splitTextToSize(d.note, L - 2 * M); doc.text(n, M, y); y += n.length * 4.6; }
  // Mentions, en bas de page
  let ym = Math.max(y + 10, 246);
  police('bold', 8.5); doc.text(d.mentions.tva, M, ym); ym += 4.6;
  police('normal', 7.8, [75, 87, 82]);
  for (const t of [d.mentions.escompte + ' ' + d.mentions.penalites, d.mentions.cgv, v.mention].filter(Boolean)) { const s = doc.splitTextToSize(t, L - 2 * M); doc.text(s, M, ym); ym += s.length * 3.8; }
  doc.setDrawColor(227, 232, 229); doc.line(M, 284, L - M, 284);
  police('normal', 7.5, [107, 119, 114]); doc.text(g.site, M, 289); doc.text(v.nom + ' · EI · SIREN ' + v.siren, L - M, 289, { align: 'right' });
  if (annulee) { doc.setTextColor(192, 83, 62); doc.setFontSize(18); doc.setFont('helvetica', 'bold'); doc.text('ANNULÉE PAR AVOIR', 150, 96, { angle: 12, align: 'center' }); }
  doc.setProperties({ title: (av ? 'Avoir ' : 'Facture ') + d.numero, author: v.nom, creator: 'CRM ' + g.nom });
  return doc;
}
async function pdfDe(f) {
  const { jsPDF } = await chargerJsPDF();
  const logo = await logoPNG(LOGOS_ACT[f.donnees.activite]);
  const doc = dessinerPDF(new jsPDF({ unit: 'mm', format: 'a4', compress: true }), f.donnees, logo, { annulee: FACT.liste.some((a) => a.cite === f.numero) });
  return doc.output('blob');
}
const nomPDF = (f) => (f.serie === 'A' ? 'avoir-' : 'facture-') + f.numero + '.pdf';
async function telechargerPDF(numero) {
  const f = FACT.liste.find((x) => x.numero === numero); if (!f) return;
  try { const b = await pdfDe(f); const url = URL.createObjectURL(b); const a = Object.assign(document.createElement('a'), { href: url, download: nomPDF(f) }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
  catch (e) { toast('PDF non créé', { sous: e.message, ic: 'alerte', duree: 8000 }); }
}
async function envoyerPDF(numero) {
  const f = FACT.liste.find((x) => x.numero === numero); if (!f) return;
  const c = client(f.client_id); const a = c?.email;
  if (!NUAGE) return toast('Envoi possible dans le CRM en ligne seulement', { ic: 'alerte' });
  if (!a) return toast('Pas d’adresse e-mail dans la fiche', { sous: 'Téléchargez le PDF et transmettez-le autrement', ic: 'alerte', duree: 7000 });
  const av = f.serie === 'A'; const g = f.donnees.gabarit;
  const objet = (av ? 'Votre avoir ' : 'Votre facture ') + f.numero + ' · ' + g.nom;
  const message = `Bonjour ${c.prenom || ''},\n\nVous trouverez ci-joint ${av ? 'l’avoir' : 'la facture'} n° ${f.numero} du ${dateFr(f.date_piece)}, d’un montant de ${eurosC(Math.abs(f.total_centimes))}.\n\nMerci pour votre confiance,\n${S.reglages.guide}`;
  if (!(await confirmer({ titre: 'Envoyer ' + f.numero + ' à ' + esc(a) + ' ?', texte: 'Le PDF part en pièce jointe depuis l’adresse du site, avec une copie sur sa boîte.', ok: 'Envoyer' }))) return;
  try {
    const b = await pdfDe(f); const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(b); });
    const R = reglagesMails();
    const rep = await envoyerMail({ a, objet, message, ref: f.numero, titre: av ? 'Votre avoir' : 'Votre facture', titre2: f.numero, bouton: '', lien: '', pied: String(R.pied || '').replaceAll('{site}', R.lienSite || ''), style: { ...R.style }, expediteur: R.expediteur || '', piece: { nom: nomPDF(f), pdf: b64 } });
    if (!rep.piece) throw new Error('Le site n’a pas joint le PDF : mettez à jour l’extension destination-crm du site'); // ancien site : le message serait parti sans la facture
    interagir(c.id, 'mail', (av ? 'Avoir ' : 'Facture ') + f.numero + ' envoyé' + (av ? '' : 'e') + ' à ' + a, { oppId: f.dossier_id }); sauver(); rafraichir();
    toast((av ? 'Avoir' : 'Facture') + ' envoyé' + (av ? '' : 'e') + ' à ' + a, { ic: 'mail' });
  } catch (e) { toast('E-mail non envoyé', { sous: e.message, ic: 'alerte', duree: 9000 }); }
}

/* ── Fenêtre : relire et émettre ── */
function ligneFactureHTML(l, i) {
  return `<div class="f-ligne" data-i="${i}"><div class="champ"><label for="fl-d${i}">Désignation</label><input id="fl-d${i}" name="designation" value="${esc(l.designation)}" maxlength="160" required></div>
    <div class="champ"><label for="fl-q${i}">Qté</label><input id="fl-q${i}" name="quantite" type="number" min="1" step="1" inputmode="numeric" value="${+l.quantite || 1}"></div>
    <div class="champ"><label for="fl-p${i}">Prix (€)</label><input id="fl-p${i}" name="pu" type="number" min="0" step="0.01" inputmode="decimal" value="${((+l.pu_centimes || 0) / 100).toFixed(2)}"></div>
    <button type="button" class="btn btn--verre btn--icone" data-f-retire="${i}" aria-label="Retirer la ligne">${I('corbeille')}</button>
    <div class="champ f-detail"><label for="fl-x${i}">Précision <small>(facultatif)</small></label><input id="fl-x${i}" name="detail" value="${esc(l.detail || '')}" maxlength="200"></div></div>`;
}
/** b : brouillon (dossier ou facture libre). libre : saisie du client. */
async function ouvrirFacture(b, opts = {}) {
  if (!TARIFS.site) await Promise.race([chargerTarifs(), new Promise((ok) => setTimeout(ok, 2500))]);
  ouvrirFactureSuite(b, opts);
}
function ouvrirFactureSuite(b, { libre = false } = {}) {
  const manque = vendeurManque();
  const r = b.reglement || { mode: '', le: AUJ(), montant_centimes: 0 };
  fenetre(`<span class="sur-titre">${libre ? 'Client hors site' : esc(b.client.nom)}</span><h2>${libre ? 'Nouvelle <em>facture</em>' : 'Relire et <em>émettre</em>'}</h2>
    <form id="f-facture" class="form f-facture">
      ${manque.length ? `<p class="alerte-mail">${I('alerte')}<span>Il manque ${esc(manque.join(', '))} de l’entreprise : complétez <a href="#factures" data-fermer>Factures › Coordonnées</a> avant d’émettre.</span></p>` : ''}
      ${!NUAGE ? `<p class="alerte-mail">${I('alerte')}<span>Mode local : numéros d’essai, rangés dans ce navigateur seulement.</span></p>` : ''}
      ${libre ? `<div class="form-2"><div class="champ"><label for="ff-client">Client</label><input id="ff-client" name="c-nom" list="ff-clients" value="${esc(b.client.nom)}" required maxlength="120" placeholder="Nom, ou choisir dans le carnet" autocomplete="off"><datalist id="ff-clients">${S.clients.filter((c) => !c.anonymise).map((c) => `<option value="${esc(nomC(c))}">`).join('')}</datalist></div>
        <div class="champ"><label for="ff-tel">Téléphone <small>(nouveau client)</small></label><input id="ff-tel" name="c-tel" type="tel" maxlength="30"></div></div>` : ''}
      <div class="form-3"><div class="champ"><label for="ff-adr">Adresse du client</label><input id="ff-adr" name="c-adresse" value="${esc(b.client.adresse)}" maxlength="160"></div><div class="champ"><label for="ff-cp">Code postal</label><input id="ff-cp" name="c-cp" value="${esc(b.client.cp)}" maxlength="12"></div><div class="champ"><label for="ff-ville">Ville</label><input id="ff-ville" name="c-ville" value="${esc(b.client.ville)}" maxlength="80"></div></div>
      <div class="champ"><label for="ff-date">Date de la prestation</label><input id="ff-date" name="date" type="date" value="${esc(b.datePrestation)}" required></div>
      ${produitHTML()}
      <div class="f-lignes">${b.lignes.map(ligneFactureHTML).join('')}</div>
      <button type="button" class="btn btn--verre btn--petit" data-f-ajout style="justify-self:start"><span>${I('plus')}Ajouter une ligne</span></button>
      <div class="form-3"><div class="champ"><label for="ff-mode">Réglé par</label><select id="ff-mode" name="r-mode"><option value="">Pas encore réglé</option>${MODES_REGLEMENT.map((m) => `<option${m === r.mode ? ' selected' : ''}>${m}</option>`).join('')}</select></div>
        <div class="champ"><label for="ff-rle">Le</label><input id="ff-rle" name="r-le" type="date" value="${esc(r.le || AUJ())}"></div><div class="champ"><label for="ff-rmt">Montant reçu (€)</label><input id="ff-rmt" name="r-montant" type="number" min="0" step="0.01" value="${(r.montant_centimes / 100).toFixed(2)}"></div></div>
      <div class="champ"><label for="ff-note">Mot pour le client <small>(facultatif)</small></label><input id="ff-note" name="note" value="${esc(b.note || '')}" maxlength="160" placeholder="${esc(reglagesFactures().merci || 'Merci pour cette belle journée sur l’eau !')}"></div>
      <details class="f-apercu" open><summary>Aperçu</summary><div id="ff-papier"></div></details>
      <div class="fenetre-pied">${!libre ? `<button type="button" class="btn btn--verre gauche" data-f-garder><span>Garder en brouillon</span></button>` : ''}<button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button><button class="btn btn--plein"${manque.length ? ' disabled' : ''}><span>${I('coche')}Émettre la facture</span></button></div>
    </form>`, { large: true, init: (f, fermer) => {
    const form = $('#f-facture', f);
    const lire = () => {
      const fd = donnees(form); const lignes = $$('.f-ligne', form).map((x) => ({ designation: $('[name=designation]', x).value, detail: $('[name=detail]', x).value, quantite: Math.max(1, Math.round(+$('[name=quantite]', x).value || 1)), pu_centimes: centimes($('[name=pu]', x).value) }));
      const ex = libre ? S.clients.find((c) => nomC(c).toLowerCase() === fd['c-nom'].trim().toLowerCase()) : null;
      Object.assign(b, { lignes, note: fd.note, datePrestation: fd.date, reglement: fd['r-mode'] ? { mode: fd['r-mode'], le: fd['r-le'] || AUJ(), montant_centimes: centimes(fd['r-montant']) } : null,
        client: { ...b.client, nom: libre ? fd['c-nom'] : b.client.nom, adresse: fd['c-adresse'], cp: fd['c-cp'], ville: fd['c-ville'] }, tel: fd['c-tel'] || '' });
      if (libre) b.clientId = ex?.id || null;
      return ex;
    };
    const apercu = () => { lire(); const p = pieceDe(b); $('#ff-papier', f).innerHTML = papierHTML({ ...p.donnees, serie: 'F', total_centimes: totalLignes(p.donnees.lignes) }, { brouillon: true }); };
    let choisi = null;
    form.addEventListener('input', (e) => {
      if (e.target.name === 'c-nom') { const ex = lire(); if (ex && ex !== choisi) { choisi = ex; $('#ff-adr', form).value = ex.adresse || ''; $('#ff-cp', form).value = ex.cp || ''; $('#ff-ville', form).value = ex.ville || ''; $('#ff-tel', form).value = ex.tel || ''; } }
      if ((e.target.name === 'pu' || e.target.name === 'quantite') && $('#ff-mode', form).value && !form.dataset.mtTouche) { lire(); $('#ff-rmt', form).value = (totalLignes(b.lignes) / 100).toFixed(2); }
      if (e.target.name === 'r-montant') form.dataset.mtTouche = '1';
      if (e.target.name === 'r-mode' && !form.dataset.mtTouche) $('#ff-rmt', form).value = (totalLignes(b.lignes) / 100).toFixed(2);
      apercu();
    });
    form.addEventListener('change', apercu);
    const remplir = async () => {
      const fd = donnees(form); const pr = produits().find((x) => x.id === fd.prod); if (!pr) return;
      const bt = $('[data-f-produit]', form); bt.disabled = true;
      try {
        lire(); b.lignes = await lignesProduit(pr, { pecheurs: fd['prod-p'], accomp: fd['prod-a'], jours: fd['prod-j'], annulation: !!fd['prod-annul'] });
        $('.f-lignes', form).innerHTML = b.lignes.map(ligneFactureHTML).join('');
        if ($('#ff-mode', form).value && !form.dataset.mtTouche) $('#ff-rmt', form).value = (totalLignes(b.lignes) / 100).toFixed(2);
        apercu();
      } catch (err) { toast('Prix non calculé', { sous: err.message, ic: 'alerte', duree: 7000 }); }
      finally { bt.disabled = false; }
    };
    form.addEventListener('change', (e) => {
      if (!String(e.target.name).startsWith('prod')) return;
      if (e.target.name === 'prod') { const pr = produits().find((x) => x.id === e.target.value); if (pr?.jours) $('#ff-pj', form).value = pr.jours; }
      remplir(); // le prix suit le produit, les pêcheurs et les jours
    });
    form.addEventListener('click', (e) => {
      if (e.target.closest('[data-f-produit]')) { remplir(); return; }
      const rt = e.target.closest('[data-f-retire]'); if (rt) { lire(); if (b.lignes.length > 1) { b.lignes.splice(+rt.dataset.fRetire, 1); $('.f-lignes', form).innerHTML = b.lignes.map(ligneFactureHTML).join(''); apercu(); } return; }
      if (e.target.closest('[data-f-ajout]')) { lire(); b.lignes.push({ designation: '', detail: '', quantite: 1, pu_centimes: 0 }); $('.f-lignes', form).innerHTML = b.lignes.map(ligneFactureHTML).join(''); $$('.f-ligne:last-child input', form)[0]?.focus(); apercu(); return; }
      if (e.target.closest('[data-f-garder]')) { lire(); const o = opp(b.dossierId); if (o) modifier('Brouillon de facture gardé', () => { o.factureBrouillon = JSON.parse(JSON.stringify(b)); }, { ic: 'note' }); fermer(); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); lire();
      if (FACT.enCours) return;
      if (!b.client.nom.trim()) return toast('Indiquez le nom du client', { ic: 'alerte' });
      if (b.lignes.some((l) => !l.designation.trim())) return toast('Chaque ligne a besoin d’une désignation', { ic: 'alerte' });
      const tot = totalLignes(b.lignes); if (tot <= 0) return toast('Le total doit être positif', { ic: 'alerte' });
      if (b.reglement && b.reglement.montant_centimes > tot) return toast('Le montant reçu dépasse le total', { ic: 'alerte' });
      const sansAdr = !b.client.adresse.trim() || !b.client.ville.trim();
      const ok = await confirmer({ titre: 'Émettre la facture de ' + esc(eurosC(tot)) + ' ?', texte: 'Elle reçoit son numéro et la date du jour, puis ne peut plus être modifiée. Une erreur se corrigera par un avoir.' + (sansAdr ? ' <b>L’adresse du client est incomplète</b> : elle est obligatoire sur la facture, sauf si le client refuse de la donner.' : ''), ok: 'Émettre' });
      if (!ok) return;
      fermer(); await emettreBrouillon(null, { b, libre });
    });
    apercu();
    if (libre) remplir();
  } });
}
/** Émet le brouillon d'un dossier (ou une facture libre). */
async function emettreBrouillon(oId, { b = null, libre = false, silencieux = false } = {}) {
  const o = oId ? opp(oId) : b?.dossierId ? opp(b.dossierId) : null; b = b || o?.factureBrouillon; if (!b) return;
  const manque = vendeurManque(); if (manque.length) { if (!silencieux) toast('Coordonnées de l’entreprise incomplètes', { sous: 'Il manque ' + manque.join(', '), ic: 'alerte' }); return; }
  FACT.enCours = true;
  try {
    // Facture libre : un client inconnu rejoint le carnet, avec un dossier « Réalisée » (le chiffre d'affaires reste juste).
    if (libre) {
      let c = b.clientId && client(b.clientId);
      if (!c) { c = creerClient({ ...decouperNom(b.client.nom), tel: b.tel, adresse: b.client.adresse, cp: b.client.cp, ville: b.client.ville, source: 'telephone' }); }
      else { for (const k of ['adresse', 'cp', 'ville']) if (!c[k] && b.client[k]) c[k] = b.client[k]; }
      const d = creerOpp({ clientId: c.id, sujet: 'sortie', montant: totalLignes(b.lignes) / 100, dateSortie: b.datePrestation, canal: 'telephone', message: b.lignes.map((l) => l.designation).join(' ; ') });
      appliquerEtapeSansFacture(d, 'confirmee', { le: b.datePrestation + 'T09:00' }); appliquerEtapeSansFacture(d, 'realisee', { le: b.datePrestation + 'T18:00' });
      b.clientId = c.id; b.dossierId = d.id; sauver();
    } else if (o) { const c = client(o.clientId); if (c) for (const [k, v] of [['adresse', b.client.adresse], ['cp', b.client.cp], ['ville', b.client.ville]]) if (!c[k] && v) c[k] = v; }
    const f = await emettrePiece(pieceDe(b));
    const d = opp(b.dossierId); if (d) { delete d.factureBrouillon; d.factureNum = f.numero; interagir(d.clientId, 'note', 'Facture ' + f.numero + ' émise (' + eurosC(f.total_centimes) + ')', { oppId: d.id }); }
    sauver(); rafraichir();
    toast('Facture ' + f.numero + ' émise', { sous: 'Elle ne se modifie plus', ic: 'coche', duree: 7000, action: [{ lib: 'PDF', fn: () => telechargerPDF(f.numero) }, ...(NUAGE && client(f.client_id)?.email ? [{ lib: 'Envoyer', fn: () => envoyerPDF(f.numero) }] : [])] });
    return f;
  } catch (e) {
    toast('Facture non émise', { sous: e.message, ic: 'alerte', duree: 9000 });
    if (!silencieux && b) ouvrirFacture(b, { libre: libre && !b.dossierId });
  } finally { FACT.enCours = false; }
}
async function faireAvoir(numero) {
  const f = FACT.liste.find((x) => x.numero === numero); if (!f || f.serie !== 'F') return;
  const ok = await confirmer({ titre: 'Annuler ' + f.numero + ' par un avoir ?', texte: 'Un avoir de ' + esc(eurosC(f.total_centimes)) + ' est émis et cite cette facture. Vous pourrez ensuite refaire une facture juste depuis le dossier.', ok: 'Émettre l’avoir', danger: true });
  if (!ok) return;
  try {
    const d = f.donnees; const b = { clientId: f.client_id, dossierId: f.dossier_id, datePrestation: d.date_prestation, lignes: d.lignes, note: '', client: d.client, reglement: null };
    const p = pieceDe(b, 'A', f.numero); p.donnees.vendeur = d.vendeur; p.donnees.gabarit = d.gabarit; // l'avoir reprend la pièce d'origine
    const a = await emettrePiece(p);
    const o = opp(f.dossier_id); if (o) { delete o.factureNum; o.factureBrouillon = brouillonDossier(o); interagir(o.clientId, 'note', 'Avoir ' + a.numero + ' émis sur la facture ' + f.numero, { oppId: o.id }); }
    sauver(); rafraichir(); toast('Avoir ' + a.numero + ' émis', { sous: 'Une nouvelle facture est prête à relire dans le dossier', action: { lib: 'PDF', fn: () => telechargerPDF(a.numero) }, duree: 7000 });
  } catch (e) { toast('Avoir non émis', { sous: e.message, ic: 'alerte', duree: 9000 }); }
}
function voirPiece(numero) {
  const f = FACT.liste.find((x) => x.numero === numero); if (!f) return;
  const annulee = FACT.liste.some((a) => a.cite === f.numero); const av = FACT.liste.find((a) => a.cite === f.numero);
  fenetre(`<span class="sur-titre">${esc(f.donnees.client.nom)}</span><h2>${f.serie === 'A' ? 'Avoir' : 'Facture'} <em>${esc(f.numero)}</em></h2>
    <p class="discret">Émise le ${esc(dateFr(f.date_piece))}${annulee ? ', annulée par l’avoir ' + esc(av.numero) : ''}. Pièce figée${f.empreinte ? ' (empreinte ' + esc(f.empreinte.slice(0, 12)) + '…)' : ''}.</p>
    <div class="f-apercu">${papierHTML(f.donnees, { annulee })}</div>
    <div class="fenetre-pied">${f.serie === 'F' && !annulee ? `<button type="button" class="btn btn--danger gauche" data-act="f-avoir" data-v="${esc(f.numero)}"><span>Corriger par un avoir</span></button>` : ''}${NUAGE ? `<button type="button" class="btn btn--verre" data-act="f-envoyer" data-v="${esc(f.numero)}"><span>${I('mail')}Envoyer au client</span></button>` : ''}<button type="button" class="btn btn--plein" data-act="f-pdf" data-v="${esc(f.numero)}"><span>${I('telecharger')}PDF</span></button></div>`, { large: true });
}

/* ── Dans la fiche client, onglet Dossiers : état de la facture ── */
function etatFacture(o) {
  if (!['confirmee', 'realisee', 'fidelisation'].includes(o.etape) || o.sujet === 'question') return '';
  if (!FACT.charge) { chargerFactures(); return ''; }
  const f = factureActive(o.id);
  if (f) return `<div class="mail-etat"><span class="puce puce--halo">${I('facture')}Facture ${esc(f.numero)} · ${esc(eurosC(f.total_centimes))}</span><button type="button" class="btn btn--verre btn--petit" data-act="f-voir" data-v="${esc(f.numero)}"><span>Voir</span></button></div>`;
  return `<div class="mail-etat">${o.factureBrouillon ? `<span class="puce puce--ambre">${I('facture')}Facture prête, à relire</span>` : ''}<button type="button" class="btn ${o.factureBrouillon ? 'btn--ambre' : 'btn--verre'} btn--petit" data-act="facturer" data-id="${o.id}"><span>${I('facture')}${o.factureBrouillon ? 'Relire et émettre' : 'Facturer'}</span></button></div>`;
}

/* ── Vue « Factures » ── */
let fFact = { act: 'ici', q: '' };
function vFactures() {
  if (!FACT.charge) chargerFactures();
  const v = entreprise(); const g = reglagesFactures(); const manque = vendeurManque(v);
  const l = [...FACT.liste].filter((f) => fFact.act === 'toutes' || f.activite === ACTIVITE).filter((f) => !fFact.q || (f.numero + ' ' + f.donnees.client.nom).toLowerCase().includes(fFact.q.toLowerCase())).reverse();
  const an = String(new Date().getFullYear()); const deLan = FACT.liste.filter((f) => f.activite === ACTIVITE && String(f.date_piece).startsWith(an));
  const caAn = deLan.reduce((s, f) => s + f.total_centimes, 0);
  const prets = S.opps.filter((o) => o.factureBrouillon && !factureActive(o.id));
  const champ = (lib, nom, val, ex = '') => `<div class="champ"><label for="fe-${nom}">${lib}</label><input id="fe-${nom}" name="${nom}" value="${esc(val)}" ${ex}></div>`;
  return `<div class="grille-factures">
    <div class="carte" style="grid-column:1/-1"><div class="carte-tete"><h2>Factures et avoirs</h2><span class="discret">Suite ${esc(LETTRE[ACTIVITE])} : ${esc(ACTIVITES[ACTIVITE].nom)}</span>
      <button type="button" class="btn btn--plein btn--petit" data-act="f-libre" style="margin-left:auto"><span>${I('plus')}Nouvelle facture (client hors site)</span></button></div>
      ${manque.length ? `<p class="alerte-mail">${I('alerte')}<span>Aucune facture ne peut partir tant que les coordonnées de l’entreprise sont incomplètes : il manque ${esc(manque.join(', '))}.</span></p>` : ''}
      ${!NUAGE ? `<p class="alerte-mail">${I('alerte')}<span>Mode local : les numéros sont des essais, rangés dans ce navigateur. Les vraies factures se font dans le CRM en ligne.</span></p>` : ''}
      <div class="f-kpis"><div class="carte carte--plate kpi"><small>Facturé en ${an}</small><b>${esc(eurosC(caAn))}</b><span>${pluriel(deLan.filter((f) => f.serie === 'F').length, 'facture')}, ${pluriel(deLan.filter((f) => f.serie === 'A').length, 'avoir')}</span></div>
        <div class="carte carte--plate kpi"><small>À relire</small><b>${prets.length}</b><span>préparées depuis le tunnel</span></div>
        <div class="carte carte--plate kpi"><small>Prochain numéro</small><b>F-${LETTRE[ACTIVITE]}-${an}-${String(FACT.liste.filter((f) => f.serie === 'F' && f.activite === ACTIVITE && String(f.annee) === an).length + 1).padStart(4, '0')}</b><span>donné à l’émission</span></div></div>
      ${prets.length ? `<div class="liste" style="margin-bottom:16px">${prets.slice(0, 6).map((o) => `<div class="ligne"><span class="txt"><b>${esc(nomC(client(o.clientId)))} · ${esc(eurosC(totalLignes(o.factureBrouillon.lignes)))}</b><small>Préparée ${esc(relatif(o.factureBrouillon.prepareLe))} · prestation du ${esc(dateFr(o.factureBrouillon.datePrestation))}</small></span><button type="button" class="btn btn--ambre btn--petit" data-act="facturer" data-id="${o.id}"><span>Relire et émettre</span></button></div>`).join('')}${prets.length > 6 ? `<p class="discret">et ${prets.length - 6} autres</p>` : ''}</div>` : ''}
      <div class="outils"><input class="saisie" id="rech-factures" style="max-width:320px" placeholder="Numéro ou client…" value="${esc(fFact.q)}" aria-label="Chercher une facture"><div class="filtres" style="margin:0">${[['ici', ACTIVITES[ACTIVITE].nom], ['toutes', 'Toutes']].map(([k, lib]) => `<button type="button" class="filtre" aria-pressed="${fFact.act === k}" data-act="f-filtre" data-v="${k}">${lib}</button>`).join('')}</div></div>
      <div class="liste" id="liste-factures">${!FACT.charge ? vide('Chargement…', 'horloge') : l.map((f) => { const ann = FACT.liste.find((a) => a.cite === f.numero); return `<button type="button" class="ligne" data-act="f-voir" data-v="${esc(f.numero)}" style="text-align:left;width:100%"><span class="txt"><b>${esc(f.numero)} · ${esc(f.donnees.client.nom)}</b><small>${esc(dateFr(f.date_piece))}${fFact.act === 'toutes' ? ' · ' + ACTIVITES[f.activite].nom : ''}${f.cite ? ' · annule ' + esc(f.cite) : ''}${ann ? ' · annulée par ' + esc(ann.numero) : ''}</small></span><span class="fin"><b>${esc(eurosC(f.total_centimes))}</b></span></button>`; }).join('') || vide('Aucune facture pour l’instant. Elles se préparent toutes seules quand une sortie passe en « Réalisée ».', 'facture')}</div></div>
    <form class="carte" id="form-entreprise"><h2>Coordonnées de l’entreprise</h2><p>Identité légale, commune aux deux activités (même entreprise). E-mail et téléphone : dans le gabarit de chaque activité.</p><div class="form" style="margin-top:12px">
      ${champ('Nom et prénom de l’entrepreneur', 'nom', v.nom, 'maxlength="100" required')}
      <div class="form-2">${champ('SIREN', 'siren', v.siren, 'maxlength="14" inputmode="numeric" required')}<div class="champ"><label for="fe-statut">Statut</label><select id="fe-statut" name="statut"><option value="EI">Entrepreneur individuel (EI)</option></select></div></div>
      ${champ('Adresse', 'adresse', v.adresse, 'maxlength="160" required')}
      <div class="form-2">${champ('Code postal', 'cp', v.cp, 'maxlength="12"')}${champ('Ville', 'ville', v.ville, 'maxlength="80" required')}</div>
      <label class="interrupteur"><input type="checkbox" name="micro"${v.micro ? ' checked' : ''}><i></i><span>Micro-entreprise, franchise de TVA (art. 293 B du CGI)</span></label>
      ${champ('Pénalités de retard', 'penalites', v.penalites, 'maxlength="240"')}
      ${champ('Mention complémentaire <small>(facultatif, ex. : dispense d’immatriculation)</small>', 'mention', v.mention, 'maxlength="240"')}
      <div class="boutons"><button class="btn btn--plein"><span>${I('coche')}Enregistrer</span></button></div></div></form>
    <form class="carte" id="form-gabarit"><h2>Gabarit ${esc(ACTIVITES[ACTIVITE].nom)}</h2><p>Coordonnées, couleurs et textes des factures ${esc(ACTIVITES[ACTIVITE].nom)}.</p><div class="form" style="margin-top:12px">
      <div class="form-2">${champ('E-mail sur la facture', 'f-email', g.email, 'type="email" maxlength="160"')}${champ('Téléphone', 'f-tel', g.tel, 'type="tel" maxlength="30"')}</div>
      ${champ('Nom commercial', 'f-nom', g.nom, 'maxlength="80" required')}
      <div class="form-2"><div class="champ"><label for="fg-fonce">Bandeau</label><input id="fg-fonce" name="fonce" type="color" value="${esc(g.fonce)}"></div><div class="champ"><label for="fg-accent">Accent</label><input id="fg-accent" name="accent" type="color" value="${esc(g.accent)}"></div></div>
      ${champ('Désignation proposée', 'designation', g.designation, 'maxlength="120"')}
      ${champ('Mot pour le client proposé', 'merci', g.merci || '', 'maxlength="160" placeholder="Merci pour cette belle journée sur l’eau !"')}
      <div class="champ"><label for="fg-auto">Quand une sortie passe en « Réalisée »</label><select id="fg-auto" name="auto">${Object.entries(AUTO_FACTURE).map(([k, lib]) => `<option value="${k}"${g.auto === k ? ' selected' : ''}>${lib}</option>`).join('')}</select></div>
      <div class="boutons"><button class="btn btn--plein"><span>${I('coche')}Enregistrer</span></button><button type="button" class="btn btn--verre" data-act="f-gabarit-defaut"><span>Couleurs du site</span></button></div>
      <div class="f-apercu f-apercu--mini">${papierHTML({ ...pieceDe({ client: { nom: 'Client exemple', adresse: '1 rue de l’Exemple', cp: '31000', ville: 'Toulouse' }, datePrestation: AUJ(), lignes: [{ designation: g.designation, detail: '2 pêcheurs', quantite: 1, pu_centimes: 36000 }], reglement: null, note: g.merci || '' }).donnees, serie: 'F', numero: 'exemple', total_centimes: 36000 }, { brouillon: true })}</div></div></form>
  </div>`;
}

/* ── Branchements (actions, formulaires, recherche) ── */
Object.assign(ACTIONS, {
  facturer: (el) => { const o = opp(el.dataset.id); if (!o) return; const f = factureActive(o.id); if (f) return voirPiece(f.numero); ouvrirFacture(JSON.parse(JSON.stringify(o.factureBrouillon || brouillonDossier(o)))); },
  'f-libre': () => { const g = reglagesFactures(); ouvrirFacture({ clientId: null, dossierId: null, datePrestation: AUJ(), lignes: [{ designation: g.designation, detail: '', quantite: 1, pu_centimes: 0 }], note: '', client: { nom: '', adresse: '', cp: '', ville: '' }, reglement: null }, { libre: true }); },
  'f-voir': (el) => voirPiece(el.dataset.v),
  'f-pdf': (el) => telechargerPDF(el.dataset.v),
  'f-envoyer': (el) => envoyerPDF(el.dataset.v),
  'f-avoir': (el) => { pileFenetres.at(-1)?.(); faireAvoir(el.dataset.v); },
  'f-filtre': (el) => { fFact.act = el.dataset.v; rafraichir(); },
  'f-gabarit-defaut': () => modifier('Couleurs du site remises', () => { const r = S.reglages.factures || {}; delete r.fonce; delete r.accent; S.reglages.factures = r; }, { ic: 'reglages' })
});
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'form-entreprise') {
    e.preventDefault(); const d = donnees(f);
    const n = { ...entreprise(), nom: d.nom.trim(), siren: d.siren.replace(/\D/g, '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3'), statut: 'EI', adresse: d.adresse.trim(), cp: d.cp.trim(), ville: d.ville.trim(), micro: !!d.micro, penalites: d.penalites.trim(), mention: d.mention.trim() };
    if (n.siren.replace(/\D/g, '').length !== 9) return toast('Le SIREN compte 9 chiffres', { ic: 'alerte' });
    try { await enregistrerEntreprise(n); toast('Coordonnées enregistrées', { sous: 'Pour les deux activités', ic: 'reglages' }); rafraichir(); } catch (err) { toast('Non enregistré', { sous: err.message, ic: 'alerte' }); }
  }
  if (f.id === 'form-gabarit') {
    e.preventDefault(); const d = donnees(f);
    modifier('Gabarit enregistré', () => { S.reglages.factures = { ...(S.reglages.factures || {}), email: d['f-email'].trim(), tel: d['f-tel'].trim(), nom: d['f-nom'].trim() || GABARITS[ACTIVITE].nom, fonce: d.fonce, accent: d.accent, designation: d.designation.trim() || GABARITS[ACTIVITE].designation, merci: d.merci.trim(), auto: AUTO_FACTURE[d.auto] ? d.auto : 'preparer' }; }, { ic: 'reglages' });
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'rech-factures') { fFact.q = e.target.value; const p = e.target.selectionStart; rafraichir(); const r = $('#rech-factures'); if (r) { r.focus(); r.setSelectionRange(p, p); } }
  if (e.target.closest?.('#form-gabarit') && ['fonce', 'accent'].includes(e.target.name)) { const p = $('#form-gabarit .papier'); if (p) p.style.setProperty(e.target.name === 'fonce' ? '--f-fonce' : '--f-accent', e.target.value); }
});
VUES.factures = { titre: 'Factures', ic: 'facture', rendu: () => vFactures(), apres: () => { if (FACT.charge && Date.now() - (FACT.le || 0) > 30000) chargerFactures(true); } }; // une facture émise sur un autre appareil apparaît
