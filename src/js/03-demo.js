/* ──────────────────────────────────────────────────────────────
   Jeu de démonstration réaliste, recalculé par rapport à la date du jour
   (l'outil a toujours l'air « vivant », quel que soit le jour d'ouverture).
   Noms et coordonnées fictifs.
   ────────────────────────────────────────────────────────────── */
function genererDemo() {
  S = etatVierge();
  S.meta.demo = true;
  let graine = 20261116;
  const R = () => { graine |= 0; graine = (graine + 0x6d2b79f5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(R() * a.length)];
  const entre = (a, b) => a + Math.floor(R() * (b - a + 1));
  const auj = AUJ();
  const J = (n, h = 10, m = 0) => plusJours(auj, n) + 'T' + pad(h) + ':' + pad(m);
  const ilYA = (h) => { const d = new Date(Date.now() - h * 36e5); return iso(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  const tel = () => pick(['06', '07']) + ' ' + [0, 0, 0, 0].map(() => pad(entre(10, 99))).join(' ');
  const domaines = ['gmail.com', 'orange.fr', 'free.fr', 'outlook.fr', 'laposte.net', 'sfr.fr', 'hotmail.fr'];
  const sources = ['site', 'site', 'site', 'site', 'google', 'google', 'bouche', 'bouche', 'bouche', 'telephone', 'reseaux', 'reseaux', 'salon'];
  const tags = ['Débutant', 'Confirmé', 'Famille', 'EVG', 'Comité d’entreprise', 'Vient de loin', 'Pêche au leurre', 'Photographe'];
  const notes = ['Préfère partir tôt le matin.', 'Vient avec son propre matériel, à vérifier avant la sortie.', 'Très bon contact, parle de la sortie autour de lui.', 'Allergique aux piqûres d’insectes : prévoir la trousse.', 'Souhaite des photos et une vidéo de la prise.', ''];
  const PERS = [
    ['Thomas', 'Garcia', 'Toulouse'], ['Julien', 'Martin', 'Albi'], ['Nicolas', 'Bernard', 'Gaillac'], ['Maxime', 'Dubois', 'Montauban'], ['Sébastien', 'Roux', 'Castres'],
    ['Antoine', 'Fabre', 'Rodez'], ['Laurent', 'Mercier', 'Bordeaux'], ['Kevin', 'Lopez', 'Toulouse'], ['Romain', 'Bonnet', 'Lavaur'], ['Pierre', 'Girard', 'Paris'],
    ['Damien', 'Faure', 'Cahors'], ['Mathieu', 'Rousseau', 'Lyon'], ['Cédric', 'Blanc', 'Montpellier'], ['Florian', 'Guérin', 'Agen'], ['Stéphane', 'Muller', 'Strasbourg'],
    ['Yannick', 'Henry', 'Moissac'], ['Alexandre', 'Perrin', 'Nantes'], ['Jérôme', 'Morel', 'Graulhet'], ['Benoît', 'Fournier', 'Rabastens'], ['Clément', 'Chevalier', 'Toulouse'],
    ['Hugo', 'Lambert', 'Albi'], ['Olivier', 'Robin', 'Clermont-Ferrand'], ['Arnaud', 'Gauthier', 'Gaillac'], ['Fabien', 'Masson', 'Montauban'], ['Vincent', 'Dupuis', 'Toulouse'],
    ['Mickaël', 'Lefèvre', 'Lille'], ['Guillaume', 'Andrieu', 'Rodez'], ['Ludovic', 'Cros', 'Castelsarrasin'], ['Jean-Marc', 'Bousquet', 'Albi'], ['Patrick', 'Vidal', 'Toulouse'],
    ['Sylvain', 'Marty', 'Carmaux'], ['Éric', 'Fontaine', 'Bruxelles'], ['David', 'Rey', 'Marseille'], ['Franck', 'Barre', 'Gaillac'], ['Lucas', 'Aubry', 'Toulouse'],
    ['Anthony', 'Pujol', 'Montauban'], ['Camille', 'Durand', 'Toulouse'], ['Sophie', 'Lacombe', 'Albi'], ['Nathalie', 'Carrière', 'Castres'], ['Émilie', 'Sabatier', 'Montauban']
  ];
  const fiche = (i, creeLe, extra = {}) => {
    const [prenom, nom, ville] = PERS[i];
    return { prenom, nom, ville, email: slug(prenom) + '.' + slug(nom) + '@' + pick(domaines), tel: tel(), source: pick(sources), newsletter: R() < 0.5, creeLe,
      tags: R() < 0.45 ? [pick(tags)] : [], notes: pick(notes), ...extra };
  };
  const C = [];
  const appelsTxt = ['Présentation de la journée et conseils matériel, devis envoyé par e-mail.', 'Date à caler selon le niveau du Tarn, rappel prévu.', 'Hésite entre une et deux journées, devis des deux formules envoyé.', 'Souhaite venir avec son fils, devis pour 2 pêcheurs envoyé.', 'Questions sur la carte de pêche et le point de rendez-vous.'];
  const prisesTxt = ['Trois silures dont un de 1,92 m, superbe combat en dérive.', 'Deux touches, un poisson de 1,60 m mis au sec, client ravi.', 'Journée difficile avec le vent, un silure de 1,35 m en fin d’après-midi.', 'Quatre poissons, dont un de 2,05 m : le plus beau de sa vie.', 'Belle journée, un silure de 1,78 m et beaucoup de photos.'];

  const parcours = (o, pas) => { for (const [cible, le, champs] of pas) appliquerEtape(o, cible, { le, champs }); };

  /* 0-5 : demandes récentes (dont deux au-delà de la promesse de rappel sous 48 h) */
  const demandes = [
    { h: 3, sujet: 'sortie', p: 2, a: 0, j: 1, date: plusJours(auj, 40), msg: 'Première fois au silure, on aimerait tenter notre chance avec mon fils de 14 ans.' },
    { h: 9, sujet: 'bon', p: 1, a: 0, j: 1, date: '', msg: 'Un bon pour Noël pour mon mari, il rêve d’attraper un silure.', contact: 'email' },
    { h: 20, sujet: 'sortie', p: 4, a: 0, j: 1, date: plusJours(auj, 120), msg: 'Pour l’enterrement de vie de garçon de mon frère, on serait 4.' },
    { h: 30, sujet: 'sortie', p: 1, a: 1, j: 1, date: plusJours(auj, 25), msg: '' },
    { h: 52, sujet: 'sortie', p: 2, a: 0, j: 2, date: plusJours(auj, 60), msg: 'On vient de Bordeaux, possible de faire 2 jours d’affilée ?' },
    { h: 70, sujet: 'question', p: 1, a: 0, j: 1, date: '', msg: 'Faut-il une carte de pêche pour l’accompagnant qui ne pêche pas ?', contact: 'email' }
  ];
  demandes.forEach((d, i) => {
    const le = ilYA(d.h); const f = fiche(i, le);
    const r = recevoirDemandeSite({ id: 1200 + i, sujet: d.sujet, date: d.date, jours: d.j, pecheurs: d.p, accomp: d.a, nom: f.prenom + ' ' + f.nom, tel: f.tel, email: f.email, contact: d.contact || 'tel', message: d.msg, page: '/', recu_le: le }, i === 3 ? 'telephone' : 'site');
    Object.assign(r.client, { ville: f.ville, tags: f.tags, notes: '' }); if (i === 3) r.client.source = 'bouche';
    C[i] = r.client;
  });

  /* 6-10 : en échange / devis */
  [[-4, 5], [-6, 20], [-9, 30], [-12, 26], [-15, 60]].forEach(([off, hRep], k) => {
    const i = 6 + k; const cree = J(off, entre(8, 20), entre(0, 59)); const f = fiche(i, cree);
    const c = creerClient(f); C[i] = c;
    const p = pick([1, 2, 2, 3]); const o = creerOpp({ clientId: c.id, pecheurs: p, jours: k === 2 ? 2 : 1, dateSouhaitee: plusJours(auj, entre(15, 90)), canal: c.source === 'site' ? 'site' : 'telephone', creeLe: cree, message: k === 0 ? 'Sortie à offrir à mon père pour ses 60 ans, possible fin mars ?' : '' });
    interagir(c.id, c.source === 'site' ? 'formulaire' : 'appel', 'Demande pour une sortie (' + formule(o) + ', estimation ' + euros(o.montant) + ')', { sens: 'entrant', oppId: o.id, le: cree });
    const d = new Date(new Date(cree).getTime() + hRep * 36e5); const leRep = iso(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    parcours(o, [['echange', leRep]]);
    interagir(c.id, 'appel', pick(appelsTxt), { oppId: o.id, le: leRep });
    if (k === 2 || k === 3) { const t = S.taches.find((x) => x.cle === 'relance:' + o.id); t.faite = true; t.faiteLe = t.echeance + 'T17:20'; journaliser('tache', 'Relance faite : ' + t.titre, c.id, XP.tache, t.faiteLe); creerTache({ titre: 'Rappeler ' + nomC(c) + ' : réponse promise sur la date', type: 'appel', clientId: c.id, oppId: o.id, echeance: plusJours(auj, k === 2 ? 1 : 3), auto: 'echange', creeLe: t.faiteLe }); }
  });

  /* 11-17 : sorties confirmées à venir */
  [4, 11, 19, 33, 52, 75, 110].forEach((off, k) => {
    const i = 11 + k; const cree = J(-entre(10, 40), entre(8, 20)); const f = fiche(i, cree); const c = creerClient(f); C[i] = c;
    const p = pick([1, 2, 2, 3, 4]); const o = creerOpp({ clientId: c.id, pecheurs: p, accomp: R() < 0.2 ? 1 : 0, canal: c.source === 'site' ? 'site' : 'telephone', creeLe: cree });
    interagir(c.id, c.source === 'site' ? 'formulaire' : 'appel', 'Demande pour une sortie (' + formule(o) + ')', { sens: 'entrant', oppId: o.id, le: cree });
    const e1 = plusJours(cree.slice(0, 10), 1) + 'T18:10'; const e2 = plusJours(cree.slice(0, 10), entre(2, 5)) + 'T11:30';
    parcours(o, [['echange', e1], ['confirmee', e2, { dateSortie: plusJours(auj, off), lieu: pick(LIEUX) }]]);
    interagir(c.id, 'appel', pick(appelsTxt), { oppId: o.id, le: e1 });
    interagir(c.id, 'mail', 'E-mail de confirmation : rendez-vous à 7 h 30 à la mise à l’eau de ' + o.lieu + '.', { oppId: o.id, le: e2 });
  });

  /* 18-28 : sorties réalisées */
  const realisee = (c, off, extra = {}) => {
    const dS = plusJours(auj, off); const cree = plusJours(dS, -entre(10, 40)) + 'T' + pad(entre(8, 21)) + ':' + pad(entre(0, 59));
    const o = creerOpp({ clientId: c.id, pecheurs: extra.p || pick([1, 2, 2, 2, 3, 4]), accomp: R() < 0.15 ? 1 : 0, jours: R() < 0.08 ? 2 : 1, canal: pick(['site', 'site', 'telephone', 'mail']), creeLe: cree });
    interagir(c.id, o.canal === 'site' ? 'formulaire' : o.canal === 'mail' ? 'mail' : 'appel', 'Demande pour une sortie (' + formule(o) + ')', { sens: 'entrant', oppId: o.id, le: cree });
    const e1 = plusJours(cree.slice(0, 10), 1) + 'T19:00';
    parcours(o, [['echange', e1], ['confirmee', plusJours(cree.slice(0, 10), 3) + 'T12:00', { dateSortie: dS, lieu: pick(LIEUX) }], ['realisee', dS + 'T18:30']]);
    interagir(c.id, 'note', pick(prisesTxt), { oppId: o.id, le: dS + 'T19:00' });
    if (!extra.sansAvis && off <= -4) { demanderAvis(o, plusJours(dS, 1) + 'T09:30'); if (off <= -25 && R() < 0.7) { const le = plusJours(dS, entre(2, 6)) + 'T20:15'; appliquerEtape(o, 'fidelisation', { le }); recevoirAvis(o, le); } }
    return o;
  };
  [-3, -9, -14, -24, -38, -52, -75, -100, -130, -160, -200].forEach((off, k) => {
    const i = 18 + k; const f = fiche(i, J(off - 45)); const c = creerClient(f); C[i] = c;
    realisee(c, off, { sansAvis: off === -3 || off === -14 });
  });

  /* 29-32 : fidèles (dont deux « à réveiller » : leur dernière sortie remonte à environ un an) */
  [[-410, -335], [-300, -120, -45], [-380, -200], [-350, -318]].forEach((offs, k) => {
    const i = 29 + k; const c = creerClient(fiche(i, J(offs[0] - 30))); C[i] = c; c.tags = ['Fidèle'];
    offs.forEach((off) => realisee(c, off));
    if (k === 2) { const o = creerOpp({ clientId: c.id, pecheurs: 2, canal: 'telephone', creeLe: J(-6, 9) }); parcours(o, [['echange', J(-6, 9, 20)], ['confirmee', J(-5, 14), { dateSortie: plusJours(auj, 20), lieu: 'Moissac' }]]); }
  });

  /* 33-35 : dossiers perdus */
  [['Prix', -22], ['Météo ou crue', -38], ['Plus de nouvelles', -55]].forEach(([motif, off], k) => {
    const i = 33 + k; const c = creerClient(fiche(i, J(off))); C[i] = c;
    const o = creerOpp({ clientId: c.id, pecheurs: pick([2, 3, 4]), canal: 'site', creeLe: J(off, 11) });
    parcours(o, [['echange', J(off + 1, 18)], ['perdue', J(off + 9, 10), { motifPerte: motif }]]);
  });

  /* 36-39 : offreuses de bons cadeaux */
  for (let i = 36; i < 40; i++) { const f = fiche(i, J(-entre(20, 380))); f.tags = ['Offre des bons']; C[i] = creerClient(f); }

  /* Historique de saison : plus de sorties au printemps et en été (le silure se pêche toute l'année, la demande non) */
  const poids = [0.2, 0.3, 0.55, 0.85, 1, 1, 1, 0.95, 0.85, 0.65, 0.35, 0.2];
  const habitues = [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30, 31];
  for (let k = 0; k < 26; k++) {
    let off; do { off = -entre(30, 355); } while (R() > poids[parse(plusJours(auj, off)).getMonth()]);
    realisee(C[pick(habitues)], off);
  }
  const prospects = ['Gilles Ferrand', 'Karim Benali', 'Loïc Daurat', 'Steve Malet', 'Jordan Pradal', 'Cyril Gaubert', 'Tony Rességuier', 'Marc-Antoine Py', 'Dylan Ournac', 'Jean Auriol', 'Fred Soulié', 'Bruno Escudié', 'Axel Boyer', 'William Cance'];
  prospects.forEach((nm, k) => {
    const off = -entre(20, 340); const [prenom, ...reste] = nm.split(' ');
    const c = creerClient({ prenom, nom: reste.join(' '), email: slug(prenom) + '.' + slug(reste.join('')) + '@' + pick(domaines), tel: tel(), ville: pick(['Toulouse', 'Albi', 'Montauban', 'Castres', 'Bordeaux', 'Paris']), source: pick(sources), creeLe: J(off, 12) });
    const o = creerOpp({ clientId: c.id, pecheurs: pick([1, 2, 3, 4]), canal: 'site', creeLe: J(off, 12) });
    interagir(c.id, 'formulaire', 'Demande pour une sortie (' + formule(o) + ')', { sens: 'entrant', oppId: o.id, le: J(off, 12) });
    parcours(o, [['echange', J(off + 1, 18)], ['perdue', J(off + entre(6, 15), 10), { motifPerte: pick(['Prix', 'Prix', 'Date indisponible', 'Plus de nouvelles', 'Plus de nouvelles', 'Météo ou crue', 'A choisi un autre guide']) }]]);
  });

  /* Bons cadeaux, par fête */
  const benefs = ['Marc Delmas', 'Paul Rigal', 'Louis Bastide', 'Alain Teulier', 'Gérard Cassagne', 'Bruno Lafon', 'Hervé Combes', 'Jacques Vergnes', 'Philippe Albouy', 'Christophe Maury', 'Denis Raynal', 'Serge Calmels', 'Michel Escande', 'Rémi Tournier', 'Léo Granier', 'Enzo Batut', 'Jules Bories', 'Théo Puech', 'Simon Bru', 'Adrien Salvan', 'Mathis Rouquette', 'Bastien Viguier', 'Tom Carles', 'Yves Pagès'];
  let nb = 0;
  const acheteurs = [36, 37, 38, 39, 20, 24, 30, 9, 13, 26];
  const derniere = (id) => { const y = parse(auj).getFullYear(); const d = EVENEMENTS[id].date(y); return d <= auj ? d : EVENEMENTS[id].date(y - 1); };
  const mkBon = (ev, emis, utilise, p = pick([1, 1, 2, 2, 3])) => {
    if (emis > auj) return;
    const ach = C[acheteurs[nb % acheteurs.length]]; const nomB = benefs[nb % benefs.length]; nb++;
    const b = emettreBon({ evenement: ev, acheteurId: ach.id, beneficiaire: nomB, pecheurs: p, emisLe: emis, journalLe: emis + 'T10:00', message: ev === 'noel' ? 'Joyeux Noël, à toi le silure !' : '' });
    if (utilise && utilise < plusJours(auj, -3) && utilise < b.expireLe) utiliserBon(b, { dateSortie: utilise, lieu: pick(LIEUX), beneficiaire: nomB, realisee: true }, utilise + 'T18:00');
  };
  const ln = derniere('noel');
  [[-28, 95], [-21, 130], [-17, 160], [-12, 190], [-9, 250], [-6, null], [-4, null], [-2, null]].forEach(([e, u]) => mkBon('noel', plusJours(ln, e), u === null ? null : plusJours(ln, u)));
  const lp = derniere('paques'); mkBon('paques', plusJours(lp, -12), plusJours(lp, 40)); mkBon('paques', plusJours(lp, -5), null);
  const lf = derniere('fete-peres'); [[-15, 20], [-9, 60], [-6, null], [-2, null]].forEach(([e, u]) => mkBon('fete-peres', plusJours(lf, e), u === null ? null : plusJours(lf, u), 1));
  const lv = derniere('saint-valentin'); mkBon('saint-valentin', plusJours(lv, -10), plusJours(lv, 70), 2); mkBon('saint-valentin', plusJours(lv, -3), null, 2);
  mkBon('anniversaire', plusJours(auj, -430), null); mkBon('anniversaire', plusJours(auj, -120), plusJours(auj, -30)); mkBon('anniversaire', plusJours(auj, -40), null);
  const lr = derniere('octobre-rose'); mkBon('octobre-rose', plusJours(lr, 3), null); mkBon('octobre-rose', plusJours(lr, 15), null);
  const pn = prochaineFete('noel');
  if (ecart(auj, pn) <= 75) [-11, -6, -2].forEach((e) => { const d = plusJours(auj, e); if (d >= plusJours(pn, -75)) mkBon('noel', d, null); });

  /* Avis : demandé pour toutes les sorties anciennes (sauf les deux laissées en suspens pour l'exemple) */
  for (const o of S.opps) if (o.sujet === 'sortie' && ['realisee'].includes(o.etape) && !o.avisDemande && o.dateSortie <= plusJours(auj, -8)) demanderAvis(o, plusJours(o.dateSortie, 1) + 'T09:30');

  /* Tâches manuelles et historique de relances faites (la série en cours) */
  creerTache({ titre: 'Appeler l’office de tourisme de Gaillac (partenariat bons cadeaux)', type: 'appel', echeance: plusJours(auj, -1), creeLe: J(-5) });
  creerTache({ titre: 'Déposer les flyers « bons cadeaux de Noël » chez les détaillants pêche', type: 'autre', echeance: plusJours(auj, 2), creeLe: J(-3) });
  creerTache({ titre: 'Envoyer les photos de la sortie à ' + nomC(C[18]), type: 'mail', clientId: C[18].id, echeance: auj, creeLe: J(-2) });
  creerTache({ titre: 'Vérifier l’ouverture des ventes des cartes de pêche 2027', type: 'autre', echeance: plusJours(auj, 12), creeLe: J(-1) });
  [[-1, 'Rappeler ' + nomC(C[3]) + ' (demande téléphonique)', C[3]], [-2, 'Confirmer le rendez-vous de ' + nomC(C[11]), C[11]], [-3, 'Envoyer le devis 2 jours à ' + nomC(C[8]), C[8]], [-4, 'Remercier ' + nomC(C[19]) + ' pour son avis', C[19]], [-5, 'Relancer ' + nomC(C[7]), C[7]], [-7, 'Préparer le matériel de la semaine', null], [-8, 'Relancer ' + nomC(C[10]), C[10]]].forEach(([off, titre, c]) => {
    const t = creerTache({ titre, type: 'appel', clientId: c?.id, echeance: plusJours(auj, off), creeLe: J(off - 1) });
    t.faite = true; t.faiteLe = J(off, 17, 40); journaliser('tache', 'Relance faite : ' + titre, c?.id || null, XP.tache, t.faiteLe);
  });

  /* L'outil est « en service » depuis 7 semaines : seul ce journal compte pour l'XP (l'historique antérieur est importé). */
  const debut = plusJours(auj, -24);
  S.journal = S.journal.filter((j) => j.le.slice(0, 10) >= debut);
  S.meta.creeLe = debut + 'T09:00';
  S.meta.badges = badges().filter((b) => b.gagne).map((b) => b.id);
  S.meta.niveau = niveauDe(xpTotal()).i;
  return S;
}
