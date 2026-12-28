/* ──────────────────────────────────────────────────────────────
   Import des demandes et des ventes du site (fichier exporté depuis WordPress :
   Demandes › Exporter pour le CRM, ou le menu Boutique).
   Format : { format:'destination-silure/crm-import', version:1, genere, source,
              demandes:[…], bons:[…], paiements:[…], clients:[…] }
   « clients » sert à reprendre un ancien fichier clients : { id, prenom, nom, societe, email, tel, adresse, cp, ville }.
   Règle d'or : on peut importer dix fois le même fichier, rien n'est créé en double
   (chaque élément porte un id stable, mémorisé dans S.meta.importes).
   ────────────────────────────────────────────────────────────── */
const FORMAT_IMPORT = 'destination-silure/crm-import';
const estImportSite = (d) => !!d && d.format === FORMAT_IMPORT && +d.version === 1;
const dejaImporte = (id) => S.meta.importes.includes(id);
const marquerImporte = (id) => { if (!dejaImporte(id)) S.meta.importes.push(id); };
/** Date-heure du site → « AAAA-MM-JJTHH:MM » en heure locale. Accepte « 2026-12-01 10:20:00 » ou un ISO avec fuseau. */
function dateHeureSite(s) {
  const t = String(s || '').trim();
  if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(t)) { const d = new Date(t); if (!isNaN(d)) return iso(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  const m = t.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  return m ? m[1] + 'T' + (m[2] || '09:00') : maintenant();
}
const dateSite = (s) => (/^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : '');
const texte = (s, max = 200) => String(s ?? '').trim().slice(0, max);
const ent = (v, def, a, b) => clamp(Math.round(+v) || def, a, b);
const lienDemande = (o, id) => o.wp?.demandeId != null && String(o.wp.demandeId) === id;
const parDate = (k) => (a, b) => String(a[k] || '').localeCompare(String(b[k] || ''));

/** Retrouve le client par e-mail puis téléphone, sinon le crée (source : site). */
function clientDuSite(p, le) {
  const q = { email: texte(p.email, 160), tel: texte(p.tel, 30) };
  let c = trouverClient(q);
  if (c) { if (!c.email && q.email) c.email = q.email; if (!c.tel && q.tel) c.tel = q.tel; return c; }
  if (!texte(p.nom) && !q.email && !q.tel) return null;
  return creerClient({ ...decouperNom(texte(p.nom, 120)), ...q, source: 'site', creeLe: le });
}

function importerSite(d) {
  const r = { clients: 0, demandes: 0, fusions: 0, bons: 0, utilises: 0, paiements: 0, doublons: 0, erreurs: 0 };
  const liste = (k) => (Array.isArray(d[k]) ? d[k].filter((x) => x && typeof x === 'object') : []);

  /* 0. Ancien fichier clients : des fiches seules, sans demande ni relance. Aucun consentement supposé. */
  for (const p of liste('clients')) {
    try {
      const id = texte(p.id, 80); const q = { prenom: texte(p.prenom, 60), nom: texte(p.nom, 80), societe: texte(p.societe, 160), email: texte(p.email, 160), tel: texte(p.tel, 30), adresse: texte(p.adresse, 160), cp: texte(p.cp, 12), ville: texte(p.ville, 80) };
      if (!id || !(q.prenom || q.nom || q.societe || q.email)) { r.erreurs++; continue; }
      if (dejaImporte(id)) { r.doublons++; continue; }
      const c = trouverClient(q);
      if (c) { for (const k in q) if (!c[k] && q[k]) c[k] = q[k]; c.ancien = true; r.completes = (r.completes || 0) + 1; }
      else { creerClient({ ...q, source: 'fichier', ancien: true, preference: q.tel ? 'tel' : 'email' }); r.clients++; }
      marquerImporte(id);
    } catch (e) { r.erreurs++; }
  }

  /* 1. Demandes (avant les paiements, qui peuvent s'y rattacher). */
  for (const p of liste('demandes').sort(parDate('recuLe'))) {
    try {
      const id = texte(p.id, 80); if (!id) { r.erreurs++; continue; }
      if (dejaImporte(id) || S.opps.some((o) => lienDemande(o, id))) { r.doublons++; marquerImporte(id); continue; }
      const sujet = SUJETS[p.sujet] ? p.sujet : 'sortie'; const le = dateHeureSite(p.recuLe || p.recu_le);
      const q = { nom: texte(p.nom, 120), email: texte(p.email, 160), tel: texte(p.tel, 30) };
      if (!q.nom && !q.email && !q.tel) { r.erreurs++; continue; }
      /* Même personne, même sujet, dossier encore ouvert de moins de 30 jours : on complète ce dossier au lieu d'en ouvrir un second. */
      const c0 = trouverClient(q);
      const ouvert = c0 && S.opps.find((o) => o.clientId === c0.id && o.sujet === sujet && ['demande', 'echange'].includes(o.etape) && ecart(o.creeLe.slice(0, 10), le.slice(0, 10)) <= 30);
      if (ouvert) {
        if (!ouvert.wp.demandeId) ouvert.wp.demandeId = id;
        if (!ouvert.dateSouhaitee && dateSite(p.date)) ouvert.dateSouhaitee = dateSite(p.date);
        c0.wp.demandeIds.push(id);
        interagir(c0.id, 'formulaire', 'Nouvelle demande via le site' + (p.message ? ' : « ' + texte(p.message, 2000) + ' »' : ''), { sens: 'entrant', oppId: ouvert.id, le });
        r.fusions++; marquerImporte(id); continue;
      }
      recevoirDemandeSite({ id, sujet, ...q, date: dateSite(p.date), jours: ent(p.jours, 1, 1, 3), pecheurs: ent(p.pecheurs, 1, 1, 6), accomp: ent(p.accomp, 0, 0, 10),
        contact: p.contact === 'email' ? 'email' : 'tel', message: texte(p.message, 2000), page: texte(p.page, 200), recu_le: le }, 'site');
      marquerImporte(id); r.demandes++;
    } catch (e) { r.erreurs++; }
  }

  /* 2. Bons cadeaux vendus en ligne. */
  for (const b of liste('bons').sort(parDate('emisLe'))) {
    try {
      const code = texte(b.code, 40).toUpperCase(); const id = texte(b.id, 80) || (code ? 'bon-' + code : '');
      if (!id) { r.erreurs++; continue; }
      const utilise = dateSite(b.utiliseLe);
      const deja = code ? S.bons.find((x) => x.code === code) : null;
      if (dejaImporte(id) || deja) {
        /* Bon déjà connu : seul changement repris, son passage à « utilisé » pointé sur le site. */
        if (deja && utilise && !deja.utiliseLe) {
          deja.utiliseLe = utilise;
          const c = client(deja.beneficiaireId || deja.acheteurId);
          if (c) interagir(c.id, 'bon', 'Bon ' + deja.code + ' utilisé (pointé sur le site le ' + dateCourte(utilise) + ')', { le: utilise + 'T12:00', sens: 'entrant' });
          r.utilises++;
        } else r.doublons++;
        marquerImporte(id); continue;
      }
      const le = dateHeureSite(b.emisLe); const c = clientDuSite(b.acheteur || {}, le);
      const montant = Number.isFinite(+b.montant) && +b.montant > 0 ? Math.round(+b.montant) : undefined;
      emettreBon({ code: code || undefined, evenement: EVENEMENTS[b.evenement] ? b.evenement : 'autre', acheteurId: c?.id || null,
        beneficiaire: texte(b.beneficiaire, 120), pecheurs: ent(b.pecheurs, 1, 1, 6), accomp: ent(b.accomp, 0, 0, 10), montant,
        emisLe: le.slice(0, 10), expireLe: dateSite(b.expireLe) || undefined, message: texte(b.message, 600),
        paiement: { moyen: b.moyen === 'virement' ? 'virement' : 'carte', ref: texte(b.ref, 80), enLigne: true }, wpId: id, sansXp: true });
      if (utilise) { const nb = S.bons.find((x) => x.wpId === id); if (nb) nb.utiliseLe = utilise; }
      marquerImporte(id); r.bons++;
    } catch (e) { r.erreurs++; }
  }

  /* 3. Paiements. Un paiement de bon déjà présent n'est pas compté deux fois ; un paiement de sortie confirme le dossier. */
  for (const p of liste('paiements').sort(parDate('le'))) {
    try {
      const id = texte(p.id, 80); if (!id) { r.erreurs++; continue; }
      if (dejaImporte(id)) { r.doublons++; continue; }
      const montant = Math.max(0, Math.round(+p.montant || 0)); const le = dateHeureSite(p.le);
      const moyen = p.moyen === 'virement' ? 'virement' : 'carte'; const ref = texte(p.ref, 80);
      const lib = euros(montant) + (moyen === 'carte' ? ' par carte bancaire' : ' par virement') + (ref ? ' (réf. ' + ref + ')' : '');
      if (p.objet === 'bon') {
        const b = S.bons.find((x) => (ref && x.paiement?.ref === ref) || (p.code && x.code === texte(p.code, 40).toUpperCase()));
        const c = b?.acheteurId ? client(b.acheteurId) : clientDuSite(p, le);
        if (c) interagir(c.id, 'paiement', 'Paiement en ligne reçu pour ' + (b ? 'le bon ' + b.code : 'un bon cadeau') + ' : ' + lib, { sens: 'entrant', le });
        marquerImporte(id); r.paiements++; continue;
      }
      const demandeId = texte(p.demandeId, 80);
      let o = demandeId ? S.opps.find((x) => lienDemande(x, demandeId)) : null;
      const c = o ? client(o.clientId) : clientDuSite(p, le);
      if (!c) { r.erreurs++; continue; }
      if (p.objet !== 'sortie') { interagir(c.id, 'paiement', 'Paiement en ligne reçu : ' + lib, { sens: 'entrant', le }); marquerImporte(id); r.paiements++; continue; }
      if (!o) o = S.opps.filter((x) => x.clientId === c.id && x.sujet === 'sortie' && ['demande', 'echange', 'confirmee'].includes(x.etape)).sort((a, b) => b.creeLe.localeCompare(a.creeLe))[0];
      if (!o) o = creerOpp({ clientId: c.id, sujet: 'sortie', pecheurs: ent(p.pecheurs, 1, 1, 6), accomp: ent(p.accomp, 0, 0, 10), jours: ent(p.jours, 1, 1, 3), montant, canal: 'site', creeLe: le, message: 'Sortie réglée en ligne' });
      o.paiements = o.paiements || []; o.paiements.push({ id, montant, le, moyen, ref });
      const paye = o.paiements.reduce((a, x) => a + x.montant, 0); if (paye > (o.montant || 0)) o.montant = paye; // le prix réellement payé fait foi
      if (dateSite(p.date)) o.dateSortie = dateSite(p.date); else if (!o.dateSortie && o.dateSouhaitee) o.dateSortie = o.dateSouhaitee;
      if (texte(p.lieu)) o.lieu = texte(p.lieu, 80);
      interagir(c.id, 'paiement', 'Paiement en ligne reçu pour la sortie' + (o.dateSortie ? ' du ' + dateCourte(o.dateSortie) : '') + ' : ' + lib, { sens: 'entrant', oppId: o.id, le });
      if (['demande', 'echange', 'perdue'].includes(o.etape)) appliquerEtape(o, 'confirmee', { le });
      marquerImporte(id); r.paiements++;
    } catch (e) { r.erreurs++; }
  }
  S.meta.dernierImport = { le: maintenant(), ...r };
  return r;
}
const resumeImport = (r) => [r.clients && pluriel(r.clients, 'client'), r.completes && pluriel(r.completes, 'fiche complétée', 'fiches complétées'), r.demandes && pluriel(r.demandes, 'demande'), r.fusions && pluriel(r.fusions, 'demande rattachée', 'demandes rattachées'), r.bons && pluriel(r.bons, 'bon cadeau', 'bons cadeaux'), r.utilises && pluriel(r.utilises, 'bon passé en « utilisé »', 'bons passés en « utilisé »'), r.paiements && pluriel(r.paiements, 'paiement')].filter(Boolean).join(', ');
