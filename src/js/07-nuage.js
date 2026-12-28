/* ──────────────────────────────────────────────────────────────
   Mode « en ligne » (GitHub Pages + Supabase).
   - Connexion par e-mail et mot de passe (Supabase Auth) ; seuls les comptes listés
     dans la table « membres » ouvrent le carnet.
   - Le carnet (tout l'état S) vit dans la table « carnet », versionnée : un appareil
     n'écrase jamais en silence ce qu'un autre a enregistré entre-temps.
   - Le site dépose ses demandes et ventes dans « evenements_site » ; le CRM les relève
     à l'ouverture et à chaque retour sur l'onglet (même import que le fichier JSON).
   - Copie locale conservée (localStorage) : l'outil s'ouvre même sans réseau.
   ────────────────────────────────────────────────────────────── */
const NUAGE = window.DS_NUAGE && window.DS_NUAGE.url && window.DS_NUAGE.cle ? window.DS_NUAGE : null;
let sb = null;
const nuage = { version: 0, enCours: false, enAttente: false, minuteur: 0, etat: 'ok', relevePrevue: false, modifs: 0, envoyees: 0, utilisateur: null, releve: false, modifsReleve: 0, aRefaire: false };

function etatNuage(etat, texte) {
  nuage.etat = etat;
  let p = $('#etat-nuage');
  if (!p) {
    const barre = $('.barre'); if (!barre) return;
    p = document.createElement('span'); p.id = 'etat-nuage'; p.className = 'etat-nuage'; p.setAttribute('role', 'status');
    barre.insertBefore(p, barre.querySelector('.recherche'));
  }
  p.dataset.etat = etat; p.textContent = texte;
}

/** Appelée par sauver() : envoie le carnet en ligne peu après la dernière modification. */
function nuagePlanifier() {
  if (!sb || !nuage.utilisateur) return;
  nuage.modifs++;
  clearTimeout(nuage.minuteur);
  etatNuage('attente', 'Enregistrement…');
  nuage.minuteur = setTimeout(pousser, 900);
}

async function pousser() {
  if (nuage.enCours) { nuage.enAttente = true; return; }
  nuage.enCours = true; nuage.enAttente = false; const n = nuage.modifs;
  try {
    const { data, error } = await sb.rpc('enregistrer_carnet', { p_activite: ACTIVITE, p_donnees: S, p_version: nuage.version });
    if (error) throw error;
    if (data === -1) {
      // Seul le relevé du site est en jeu (aucune saisie du guide) : rien à arbitrer, relever() relit le carnet et recommence.
      if (nuage.releve && nuage.modifs === nuage.modifsReleve) { nuage.aRefaire = true; return; }
      await conflit(); return;
    }
    nuage.version = data; nuage.envoyees = n; etatNuage('ok', 'Enregistré');
  } catch (e) {
    etatNuage('erreur', navigator.onLine ? 'Non enregistré, nouvel essai…' : 'Hors ligne');
    clearTimeout(nuage.minuteur); nuage.minuteur = setTimeout(pousser, 15000);
  } finally {
    nuage.enCours = false;
    if (nuage.enAttente) pousser();
  }
}

/** Quelqu'un a enregistré depuis un autre appareil pendant qu'on modifiait ici. */
async function conflit() {
  etatNuage('erreur', 'Modifié ailleurs');
  const garder = await confirmer({ titre: 'Le carnet a changé sur un autre appareil', texte: 'Pendant que vous travailliez ici, une autre modification a été enregistrée (téléphone, autre ordinateur). « Garder cet appareil » remplace l’autre version par celle-ci ; « Annuler » recharge la version la plus récente.', ok: 'Garder cet appareil' });
  if (garder) {
    const { data, error } = await sb.rpc('forcer_carnet', { p_activite: ACTIVITE, p_donnees: S });
    if (!error) { nuage.version = data; nuage.envoyees = nuage.modifs; etatNuage('ok', 'Enregistré'); return; }
  }
  await recharger(true);
}

/** Relit le carnet en ligne s'il est plus récent que celui affiché. */
async function recharger(forcer = false) {
  const { data, error } = await sb.from('carnet').select('donnees, version').eq('id', ACTIVITE).maybeSingle();
  if (error || !data) return false;
  if (forcer || data.version > nuage.version) {
    S = normaliser(data.donnees); nuage.version = data.version; nuage.envoyees = nuage.modifs;
    try { localStorage.setItem(CLE, JSON.stringify(S)); } catch (e) { /* copie locale facultative */ }
    rafraichir(); etatNuage('ok', 'À jour');
    return true;
  }
  return false;
}

/**
 * Relève la boîte aux lettres du site et importe les nouveautés (sans doublon).
 * Si une autre fenêtre du CRM enregistre au même moment, on relit le carnet et on réimporte. Un élément n'est
 * marqué « traité » qu'une fois présent dans le carnet enregistré : une demande ne peut pas se perdre.
 */
async function relever() {
  if (S.meta.demo || nuage.releveEnCours) return;
  nuage.releveEnCours = true;
  try {
    if (nuage.modifs !== nuage.envoyees || nuage.enCours) await attendreEnregistrement(); // d'abord les saisies du guide
    for (let k = 0; k < 5; k++) {
      const { data, error } = await sb.from('evenements_site').select('id, type, donnees').eq('activite', ACTIVITE).is('traite_le', null).order('recu_le').limit(500);
      if (error || !data?.length) return;
      const d = { format: FORMAT_IMPORT, version: 1, source: 'site', demandes: [], bons: [], paiements: [] };
      for (const e of data) (d[e.type + 's'] || []).push(e.donnees);
      const libre = nuage.modifs === nuage.envoyees; // pas de saisie arrivée entre-temps
      await importerFichierSite(d, true);
      Object.assign(nuage, { releve: libre, modifsReleve: nuage.modifs, aRefaire: false });
      const version = nuage.version;
      await attendreEnregistrement(); nuage.releve = false;
      if (nuage.aRefaire) { nuage.aRefaire = false; if (nuage.modifs !== nuage.modifsReleve) return; await recharger(true); continue; }
      if (nuage.version !== version + 1) continue; // conflit arbitré par le guide : on vérifie que l'import y est bien
      await sb.from('evenements_site').update({ traite_le: new Date().toISOString() }).eq('activite', ACTIVITE).in('id', data.map((e) => e.id));
      return;
    }
  } catch (e) { /* hors ligne ou carnet occupé : les éléments restent dans la boîte et seront relevés au prochain retour */ }
  finally { nuage.releve = false; nuage.releveEnCours = false; }
}
/** Envoie tout de suite ce qui attend. Sans modification en attente, rien n'est envoyé : sinon un simple changement d'onglet créerait de faux conflits ailleurs. */
async function pousserMaintenant() { clearTimeout(nuage.minuteur); if (nuage.modifs !== nuage.envoyees || nuage.enCours) await pousser(); }

/** Attend que ce qui est affiché soit bien enregistré en ligne ; échoue sinon. */
async function attendreEnregistrement() {
  await pousserMaintenant();
  for (let k = 0; k < 50 && !nuage.aRefaire && (nuage.enCours || nuage.etat === 'attente'); k++) await new Promise((r) => setTimeout(r, 200));
  if (nuage.aRefaire) return; // relevé du site à recommencer : voir relever()
  if (nuage.etat !== 'ok' || nuage.enCours) throw new Error('carnet non enregistré');
}

/**
 * Exécute fn() sur le carnet de l'AUTRE activité, puis l'enregistre. fn est synchrone et utilise S comme d'habitude :
 * S est remplacé le temps de l'appel, puis remis. Si un autre appareil enregistre au même moment, on relit et on recommence.
 */
async function dansActivite(a, fn) {
  const appliquer = (etat) => {
    if (etat.meta.demo) throw new Error('données fictives dans l’autre carnet');
    const ici = S; try { S = etat; return fn(); } finally { S = ici; }
  };
  if (!sb) {
    const t = localStorage.getItem(cleDe(a)); const etat = t ? normaliser(JSON.parse(t), a) : etatVierge(a);
    const r = appliquer(etat); localStorage.setItem(cleDe(a), JSON.stringify(etat)); return r;
  }
  for (let k = 0; k < 5; k++) {
    const { data, error } = await sb.from('carnet').select('donnees, version').eq('id', a).maybeSingle();
    if (error) throw error;
    const etat = data ? normaliser(data.donnees, a) : etatVierge(a); const r = appliquer(etat);
    const { data: v, error: e2 } = await sb.rpc('enregistrer_carnet', { p_activite: a, p_donnees: etat, p_version: data ? data.version : 0 });
    if (e2) throw e2;
    if (v !== -1) { try { localStorage.setItem(cleDe(a), JSON.stringify(etat)); } catch (e) { /* copie locale facultative */ } return r; }
  }
  throw new Error('carnet occupé');
}

/* ── Sélecteur d'activité (Silure / Carnassier) ── */
async function changerActivite(a, fiche = null) {
  if (!ACTIVITES[a] || a === ACTIVITE) return;
  if (fiche) try { sessionStorage.setItem('ds-crm-fiche', fiche); } catch (e) { /* rien */ }
  if (sb) await pousserMaintenant().catch(() => {});
  try { localStorage.setItem('ds-crm-activite', a); } catch (e) { /* rien */ }
  location.hash = '#accueil'; location.reload();
}
function poserSelecteur() {
  const marque = $('.cote .marque'); if (!marque || $('#activites')) return;
  const n = document.createElement('div'); n.id = 'activites'; n.className = 'activites'; n.setAttribute('role', 'group'); n.setAttribute('aria-label', 'Activité');
  n.innerHTML = Object.entries(ACTIVITES).map(([k, v]) => `<button type="button" data-activite="${k}" aria-pressed="${k === ACTIVITE}">${v.nom}</button>`).join('');
  n.addEventListener('click', (e) => { const b = e.target.closest('[data-activite]'); if (b) changerActivite(b.dataset.activite); });
  marque.after(n);
  // Sur téléphone la colonne de gauche disparaît : même sélecteur, compact, dans la barre du haut.
  const m = n.cloneNode(true); m.id = 'activites-barre'; m.classList.add('activites--barre');
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-activite]'); if (b) changerActivite(b.dataset.activite); });
  const barre = $('.barre'); if (barre) barre.insertBefore(m, barre.querySelector('h1').nextSibling);
  const b = $('.cote .marque b'); if (b) b.textContent = ACTIVITES[ACTIVITE].entreprise;
  document.documentElement.dataset.activite = ACTIVITE;
  document.title = 'CRM ' + ACTIVITES[ACTIVITE].entreprise;
}

/* ── Écran de connexion ── */
function ecranConnexion(message = '', mode = 'connexion') {
  return new Promise((res) => {
    let fond = $('#connexion');
    if (!fond) { fond = document.createElement('div'); fond.id = 'connexion'; fond.className = 'connexion'; document.body.append(fond); }
    const nouveau = mode === 'nouveau';
    fond.innerHTML = `<form class="carte connexion-carte" novalidate>
      <img src="${$('.cote .marque img')?.src || ''}" alt="" width="56" height="56">
      <span class="sur-titre">Guidage Silure · Guidage Carnassier</span><h1>${nouveau ? 'Nouveau mot de passe' : 'Carnet de bord'}</h1>
      ${message ? `<p class="connexion-msg">${esc(message)}</p>` : ''}
      ${nouveau ? '' : `<div class="champ"><label for="cx-email">E-mail</label><input id="cx-email" name="email" type="email" autocomplete="username" required></div>`}
      <div class="champ"><label for="cx-mdp">${nouveau ? 'Choisissez un mot de passe (10 caractères ou plus)' : 'Mot de passe'}</label><input id="cx-mdp" name="mdp" type="password" autocomplete="${nouveau ? 'new-password' : 'current-password'}" required minlength="${nouveau ? 10 : 1}"></div>
      <button class="btn btn--plein" type="submit"><span>${nouveau ? 'Enregistrer' : 'Se connecter'}</span></button>
      ${nouveau ? '' : '<button class="lien-discret" type="button" data-oubli>Mot de passe oublié ?</button>'}
    </form>`;
    const form = fond.querySelector('form'); const msg = (t) => { let p = form.querySelector('.connexion-msg'); if (!p) { p = document.createElement('p'); p.className = 'connexion-msg'; form.querySelector('h1').after(p); } p.textContent = t; };
    form.querySelector('[data-oubli]')?.addEventListener('click', async () => {
      const email = form.email.value.trim(); if (!email) { msg('Saisissez d’abord votre e-mail.'); form.email.focus(); return; }
      await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      msg('Si ce compte existe, un e-mail de réinitialisation vient de partir.');
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const b = form.querySelector('[type=submit]'); b.disabled = true;
      try {
        if (nouveau) {
          if (form.mdp.value.length < 10) { msg('10 caractères au minimum.'); return; }
          const { error } = await sb.auth.updateUser({ password: form.mdp.value }); if (error) { msg('Échec : ' + error.message); return; }
        } else {
          const { error } = await sb.auth.signInWithPassword({ email: form.email.value.trim(), password: form.mdp.value });
          if (error) { msg('E-mail ou mot de passe incorrect.'); return; }
        }
        fond.remove(); res();
      } finally { b.disabled = false; }
    });
  });
}

async function deconnecter() {
  await pousserMaintenant().catch(() => {});
  await sb.auth.signOut();
  try { localStorage.removeItem(CLE); } catch (e) { /* rien */ }
  location.reload();
}

/* ── Démarrage en ligne ── */
async function demarrerNuage() {
  if (!window.supabase) { // bibliothèque non chargée (réseau coupé) : surtout ne pas ouvrir un carnet vide
    const f = document.createElement('div'); f.className = 'connexion';
    f.innerHTML = '<div class="carte connexion-carte"><span class="sur-titre">Destination Silure</span><h1>Pas de connexion</h1><p class="connexion-msg">Le carnet n’a pas pu se charger. Vérifiez le réseau puis rechargez la page.</p><button class="btn btn--plein" type="button" onclick="location.reload()"><span>Recharger</span></button></div>';
    document.body.append(f); return;
  }
  sb = window.supabase.createClient(NUAGE.url, NUAGE.cle, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let recuperation = /type=(recovery|invite)/.test(location.hash); // lien d'invitation ou de réinitialisation : choisir son mot de passe
  sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') recuperation = true; });
  let { data: { session } } = await sb.auth.getSession();
  if (session && recuperation) { await ecranConnexion('', 'nouveau'); history.replaceState(null, '', location.pathname); }
  if (!session) { await ecranConnexion(); ({ data: { session } } = await sb.auth.getSession()); }
  nuage.utilisateur = session?.user || null;

  const { data: moi } = await sb.from('membres').select('user_id').eq('user_id', nuage.utilisateur?.id).maybeSingle();
  if (!moi) { await sb.auth.signOut(); await ecranConnexion('Ce compte n’a pas accès au carnet. Demandez à Quentin de l’ajouter.'); location.reload(); return; }

  const { data: ligne, error } = await sb.from('carnet').select('donnees, version').eq('id', ACTIVITE).maybeSingle();
  if (error) {
    S = charger(); // hors ligne : on travaille sur la copie locale, envoyée au retour du réseau
    if (!S) { S = etatVierge(); }
  } else if (ligne) {
    S = normaliser(ligne.donnees); nuage.version = ligne.version;
  } else {
    S = charger() || etatVierge(); nuage.version = 0; // premier lancement : la copie locale éventuelle devient le carnet
  }
  demarrer();
  etatNuage(error ? 'erreur' : 'ok', error ? 'Hors ligne' : 'À jour');
  if (error || !ligne) nuagePlanifier();
  setTimeout(relever, 600);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || nuage.enCours || nuage.etat === 'attente') return;
    await recharger(); relever();
  });
  addEventListener('online', () => { if (nuage.etat === 'erreur') pousserMaintenant(); });
}
