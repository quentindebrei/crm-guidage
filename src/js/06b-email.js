/* ──────────────────────────────────────────────────────────────
   E-mail de confirmation d'une sortie.
   Le CRM (page statique) n'envoie rien lui-même : il demande au site, qui vérifie que la personne
   connectée est bien membre du CRM puis envoie depuis son adresse contact@. Le guide relit toujours avant.
   ────────────────────────────────────────────────────────────── */
const URL_MAIL = { carnassier: 'https://guidage-carnassier.com/wp-json/ds-crm/v1/message' }[ACTIVITE] || '';
/** Une ligne dont la variable est vide disparaît (accompagnants, nuits en plus…). Le lieu n'y figure pas : le lac est tenu secret. */
const MODELE_MAIL = {
  objet: 'Votre séjour de pêche est confirmé, {dates}',
  corps: `Bonjour {prenom},

Votre séjour de pêche avec {guide} est confirmé.

Jours de pêche : {dates}
Pêcheurs : {pecheurs}
Accompagnants : {accompagnants}
Nuits en plus : {nuits}
Montant du séjour : {montant}

Les permis de pêche ne sont pas compris dans ce montant. Le point de rendez-vous vous sera communiqué par téléphone avant votre départ.

Une question ? Répondez à cet e-mail ou appelez le {tel}.

À bientôt,
{guide}
{entreprise}`
};
const modeleMail = () => ({ objet: S.reglages.mailObjet || MODELE_MAIL.objet, corps: S.reglages.mailCorps || MODELE_MAIL.corps });

function datesSejour(date, jours) {
  if (!date) return '';
  const an = ' ' + date.slice(0, 4); if (!(jours > 1)) return 'le ' + dateLongue(date) + an;
  const fin = plusJours(date, jours - 1);
  return 'du ' + dateLongue(date) + (fin.slice(0, 4) !== date.slice(0, 4) ? an : '') + ' au ' + dateLongue(fin) + ' ' + fin.slice(0, 4);
}
/** Remplit le modèle avec le dossier (o : champs du dossier, éventuellement modifiés dans la fenêtre). */
function remplirMail(o, c) {
  const r = S.reglages; const civilite = /^(m|mr|mme|mlle|monsieur|madame)?\.?$/i.test(c.prenom || '');
  const v = { prenom: civilite ? [c.prenom, c.nom].filter(Boolean).join(' ') : c.prenom, nom: nomC(c), guide: r.guide, entreprise: r.entreprise, tel: r.tel, dates: datesSejour(o.dateSortie, o.jours),
    pecheurs: String(o.pecheurs || 1), accompagnants: o.accomp ? String(o.accomp) : '', nuits: o.devis?.nuits || '', montant: o.bonId ? '' : euros(o.montant) };
  const rendre = (t) => t.split('\n').filter((l) => { const k = [...l.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]); return !k.length || k.includes('prenom') || k.some((x) => v[x] || !(x in v)); })
    .join('\n').replace(/\{([a-z]+)\}/g, (m, k) => (k in v ? v[k] : m)).replace(/ ,/g, ',');
  const m = modeleMail(); return { objet: rendre(m.objet).replace(/\s+/g, ' ').trim(), corps: rendre(m.corps).trim() };
}

function blocMailHTML(c, { coche = true } = {}) {
  if (!URL_MAIL || !NUAGE) return '<p class="discret">Aucun e-mail ne part au client : prévenez-le vous-même.</p>';
  if (!c.email) return '<p class="discret">Pas d’adresse e-mail dans la fiche : prévenez le client par téléphone.</p>';
  return `<div class="bloc-mail">${coche ? `<label class="interrupteur"><input type="checkbox" name="mail" checked><i></i><span>Envoyer la confirmation à <b>${esc(c.email)}</b></span></label>` : `<p class="discret">Pour <b>${esc(c.email)}</b></p>`}
    <div class="form" data-mail>
      <div class="champ"><label for="m-objet">Objet</label><input id="m-objet" name="mailObjet" maxlength="180"></div>
      <div class="champ"><label for="m-corps">Message, à relire avant l’envoi</label><textarea id="m-corps" name="mailCorps" rows="11" maxlength="5000"></textarea></div>
      <button type="button" class="btn btn--verre btn--petit" data-essai style="justify-self:start"><span>${I('mail')}M’envoyer un essai</span></button></div></div>`;
}
/** Branche l'aperçu : il suit le formulaire tant que le guide n'a pas retouché le texte. lire() renvoie le dossier tel que saisi. */
function brancherMail(form, c, lire) {
  const objet = $('#m-objet', form), corps = $('#m-corps', form); if (!corps) return { actif: () => false };
  let retouche = false; const caseMail = form.elements.mail; const actif = () => !caseMail || caseMail.checked;
  const maj = () => {
    if (caseMail) $('[data-mail]', form).hidden = !actif();
    const ok = $('.fenetre-pied .btn--plein .lib', form); if (ok && caseMail) ok.textContent = actif() ? 'Confirmer et envoyer' : 'Confirmer sans e-mail';
    if (!retouche) { const m = remplirMail(lire(), c); objet.value = m.objet; corps.value = m.corps; }
  };
  form.addEventListener('input', (e) => { if (e.target === objet || e.target === corps) retouche = true; else maj(); });
  form.addEventListener('change', maj); maj();
  $('[data-essai]', form).addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { const r = await envoyerMail({ objet: objet.value, message: corps.value, essai: true }); toast('Essai envoyé à ' + r.a, { sous: 'Vérifiez aussi les indésirables', ic: 'mail', duree: 6000 }); }
    catch (x) { toast('Essai non envoyé', { sous: x.message, ic: 'alerte', duree: 8000 }); }
    b.disabled = false;
  });
  return { actif, contenu: () => ({ objet: objet.value.trim(), message: corps.value.trim() }) };
}

/** Demande l'envoi au site. Contenu en texte brut : pas de requête préalable du navigateur, que l'hébergeur pourrait bloquer. */
async function envoyerMail(d) {
  const { data } = await sb.auth.getSession(); const jeton = data?.session?.access_token;
  if (!jeton) throw new Error('Reconnectez-vous au CRM');
  const stop = new AbortController(); const t = setTimeout(() => stop.abort(), 25000);
  try {
    const rep = await fetch(URL_MAIL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ ...d, jeton }), signal: stop.signal, credentials: 'omit' });
    const r = await rep.json().catch(() => ({}));
    if (!rep.ok || !r.ok) throw new Error(r.message || 'Le site a répondu ' + rep.status);
    return r;
  } catch (e) { throw e.name === 'AbortError' || e instanceof TypeError ? new Error('Le site ne répond pas') : e; }
  finally { clearTimeout(t); }
}
/** Envoie la confirmation d'un dossier et note le résultat. En cas d'échec, la fenêtre revient avec le texte déjà relu. */
async function envoyerConfirmation(o, c, m) {
  const a = c.email; toast('Envoi de l’e-mail…', { ic: 'mail', duree: 2500 });
  try {
    await envoyerMail({ a, ...m, ref: o.id });
    const d = S.opps.find((x) => x.id === o.id); // le carnet a pu être relu entre-temps
    if (d) { d.mailConfirme = maintenant(); interagir(d.clientId, 'mail', 'E-mail de confirmation envoyé à ' + a + ' : « ' + m.objet + ' »', { oppId: d.id }); sauver(); rafraichir(); }
    toast('Confirmation envoyée à ' + a, { sous: 'Une copie est partie sur la boîte du site', ic: 'mail', duree: 6000 });
  } catch (e) {
    toast('E-mail non envoyé', { sous: e.message, ic: 'alerte', duree: 9000 });
    const d = S.opps.find((x) => x.id === o.id); if (d) ouvrirMailConfirmation(d, m);
  }
}
/** Écrire la confirmation d'une sortie déjà confirmée. */
function ouvrirMailConfirmation(o, texte = null) {
  const c = client(o.clientId);
  fenetre(`<span class="sur-titre">${esc(nomC(c))}</span><h2>Écrire la <em>confirmation</em></h2>
    <form id="f-mail" class="form">${blocMailHTML(c, { coche: false })}
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button>${c.email && URL_MAIL && NUAGE ? `<button class="btn btn--plein"><span>${I('mail')}Envoyer</span></button>` : ''}</div></form>`,
  { init: (f, fermer) => {
    const form = $('#f-mail', f); const mail = brancherMail(form, c, () => o);
    if (texte && $('#m-corps', form)) { $('#m-objet', form).value = texte.objet; $('#m-corps', form).value = texte.message; $('#m-corps', form).dispatchEvent(new Event('input', { bubbles: true })); }
    form.addEventListener('submit', (e) => { e.preventDefault(); const m = mail.contenu?.(); if (!m || !m.objet || !m.message) return; fermer(); envoyerConfirmation(o, c, m); });
  } });
}
