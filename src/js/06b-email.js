/* ──────────────────────────────────────────────────────────────
   E-mails aux clients : confirmation d'une sortie, puis remerciement avec demande d'avis.
   Le CRM (page statique) n'envoie rien lui-même : il demande au site de l'activité, qui vérifie que la personne
   connectée est bien membre du CRM puis envoie depuis son adresse contact@.
   Mise en page : gabaritMail() ci-dessous sert à l'aperçu ; ds_crm_message_html() du site produit le même e-mail.
   Toute retouche de l'un doit être faite dans l'autre (l’essai automatique compare les deux).
   ────────────────────────────────────────────────────────────── */
const URL_MAIL = { carnassier: 'https://guidage-carnassier.com/wp-json/ds-crm/v1/message', silure: 'https://new.guidage-silure.com/wp-json/ds-crm/v1/message' }[ACTIVITE] || '';
const NOMS_MAILS = { confirmation: 'Confirmation', avis: 'Remerciement et avis' };
const COULEURS_MAIL = ['fond', 'carte', 'texte', 'accent', 'bouton', 'boutonTexte'];
/** Modèles d'origine. Seuls les champs modifiés dans Réglages sont enregistrés, dans S.reglages.mails. */
const MAILS_DEFAUT = {
  carnassier: {
    style: { fond: '#25393d', carte: '#38565c', texte: '#f5ede0', accent: '#a7f0e6', bouton: '#ff6a1a', boutonTexte: '#0a0a0b', logo: 'site', largeur: 110 },
    lienAvis: '', lienSite: 'https://guidage-carnassier.com/', expediteur: '', pied: '[guidage-carnassier.com]({site})',
    confirmation: {
      objet: 'Votre séjour de pêche est confirmé, {dates}', titre: 'Votre séjour de pêche est confirmé', titre2: '{dates}',
      corps: `Bonjour {prenom},

Votre séjour de pêche avec {guide} est confirmé.

Jours de pêche : {dates}
Pêcheurs : {pecheurs}
Accompagnants : {accompagnants}
Nuits en plus : {nuits}
Montant du séjour : {prix}

Les permis de pêche ne sont pas compris dans ce montant. Le point de rendez-vous vous sera communiqué par téléphone avant votre départ.

Une question ? Répondez à cet e-mail ou appelez le {tel}.

À bientôt,
{guide}
{entreprise}`, bouton: 'Appeler le {tel}', lien: '{appel}'
    },
    avis: {
      envoi: 'auto', objet: 'Merci pour votre séjour de pêche, {prenom}', titre: 'Merci pour votre séjour de pêche', titre2: 'Votre avis compte',
      corps: `Bonjour {prenom},

Merci d’avoir pêché avec nous {dates}.

Votre avis aide d’autres pêcheurs à choisir leur séjour, et il me dit ce que je peux encore améliorer. Quelques lignes suffisent : l’accueil, le bateau, les conseils, vos prises.

Un petit service : ne citez pas le nom du lac et choisissez des photos où l’on ne reconnaît pas les lieux. C’est ce qui le garde aussi tranquille.

À bientôt au bord de l’eau,
{guide}
{entreprise}`, bouton: 'Donner mon avis sur Google', lien: '{avis}'
    }
  },
  silure: {
    style: { fond: '#1d352c', carte: '#2a4a3e', texte: '#f3f5f1', accent: '#c3d8c7', bouton: '#e9b872', boutonTexte: '#0f1416', logo: 'site', largeur: 110 },
    lienAvis: 'https://search.google.com/local/writereview?placeid=ChIJ9xAFvVTvlYYRVVJbu2AOi8E', lienSite: 'https://guidage-silure.com/', expediteur: '', pied: '[guidage-silure.com]({site})',
    confirmation: {
      objet: 'Votre sortie de pêche est confirmée, {dates}', titre: 'Votre sortie de pêche est confirmée', titre2: '{dates}',
      corps: `Bonjour {prenom},

Votre sortie de pêche au silure avec {guide} est confirmée.

Date : {dates}
Secteur : {lieu}
Pêcheurs : {pecheurs}
Accompagnants : {accompagnants}
Montant : {prix}

La carte de pêche est obligatoire et n’est pas comprise dans ce montant : pensez à la prendre en ligne avant la sortie. Le point de rendez-vous exact vous sera communiqué par téléphone.

Une question ? Répondez à cet e-mail ou appelez le {tel}.

À bientôt,
{guide}
{entreprise}`, bouton: 'Appeler le {tel}', lien: '{appel}'
    },
    avis: {
      envoi: 'auto', objet: 'Merci pour cette sortie de pêche, {prenom}', titre: 'Merci pour cette sortie de pêche', titre2: 'Votre avis compte',
      corps: `Bonjour {prenom},

Merci d’avoir pêché le silure avec nous {dates}.

Votre avis aide d’autres pêcheurs à se décider, et il me dit ce que je peux encore améliorer. Quelques lignes suffisent : l’accueil, le bateau, les conseils, vos prises.

À bientôt au bord de l’eau,
{guide}
{entreprise}`, bouton: 'Donner mon avis sur Google', lien: '{avis}'
    }
  }
}[ACTIVITE];
/** Réglages en vigueur : modèles d'origine, complétés par ce que le guide a modifié. */
function reglagesMails() {
  const m = S.reglages.mails || {}; const d = MAILS_DEFAUT; const style = { ...d.style, ...m.style };
  for (const k of COULEURS_MAIL) if (!/^#[0-9a-f]{6}$/i.test(style[k])) style[k] = d.style[k];
  if (!/^(site|aucun|data:image\/(png|jpeg);base64,[\w+/=]+)$/.test(style.logo)) style.logo = 'site';
  style.largeur = clamp(Math.round(+style.largeur) || 110, 60, 260);
  return { ...d, ...m, style, confirmation: { ...d.confirmation, ...m.confirmation }, avis: { ...d.avis, ...m.avis } };
}

/* ── Balises ── */
const BALISES = [['prenom', 'Prénom'], ['nom', 'Nom'], ['client', 'Prénom et nom'], ['dates', 'Dates'], ['date_debut', 'Premier jour'], ['date_fin', 'Dernier jour'], ['jours', 'Nombre de jours'],
  ['pecheurs', 'Pêcheurs'], ['accompagnants', 'Accompagnants'], ...(SECTEURS.length ? [['lieu', 'Secteur']] : [['nuits', 'Nuits en plus']]), ['prix', 'Prix'],
  ['guide', 'Guide'], ['entreprise', 'Entreprise'], ['tel', 'Votre téléphone'], ['appel', 'Lien pour appeler'], ['avis', 'Lien d’avis Google'], ['site', 'Lien du site']];
const CLIENT_EXEMPLE = { prenom: 'Camille', nom: 'Martin', email: '' };
const dossierExemple = () => ({ dateSortie: plusJours(AUJ(), 30), jours: SECTEURS.length ? 1 : 3, pecheurs: 2, accomp: SECTEURS.length ? 1 : 0, lieu: SECTEURS[0] || '', montant: SECTEURS.length ? 440 : 1200, devis: SECTEURS.length ? null : { nuits: 'la veille' } });

function datesSejour(date, jours) {
  if (!date) return '';
  const an = ' ' + date.slice(0, 4); if (!(jours > 1)) return 'le ' + dateLongue(date) + an;
  const fin = plusJours(date, jours - 1);
  return 'du ' + dateLongue(date) + (fin.slice(0, 4) !== date.slice(0, 4) ? an : '') + ' au ' + dateLongue(fin) + ' ' + fin.slice(0, 4);
}
function valeursBalises(o, c, R) {
  const r = S.reglages; const jour = (d) => (d ? dateLongue(d) + ' ' + d.slice(0, 4) : '');
  const civilite = /^(m|mr|mme|mlle|monsieur|madame)?\.?$/i.test(c.prenom || ''); const t = normTel(r.tel);
  return { prenom: civilite ? [c.prenom, c.nom].filter(Boolean).join(' ') : c.prenom, nom: c.nom || nomC(c), client: nomC(c), dates: datesSejour(o.dateSortie, o.jours),
    date_debut: jour(o.dateSortie), date_fin: o.dateSortie ? jour(plusJours(o.dateSortie, (o.jours || 1) - 1)) : '', jours: String(o.jours || 1),
    pecheurs: String(o.pecheurs || 1), accompagnants: o.accomp ? String(o.accomp) : '', lieu: SECTEURS.length ? o.lieu || '' : '', nuits: o.devis?.nuits || '', montant: o.bonId ? '' : euros(o.montant), prix: o.bonId ? '' : euros(o.montant),
    guide: r.guide, entreprise: r.entreprise, tel: r.tel, appel: t ? 'tel:' + t.replace(/^0/, '+33') : '', avis: R.lienAvis, site: R.lienSite };
}
const RE_BALISE = /\{([a-z_]+)\}/g;
/** Remplit un texte. Une ligne dont toutes les balises sont vides disparaît (accompagnants, nuits en plus…) ; la salutation reste toujours. */
const remplir = (t, v) => t.split('\n').filter((l) => { const k = [...l.matchAll(RE_BALISE)].map((m) => m[1]); return !k.length || k.includes('prenom') || k.some((x) => v[x] || !(x in v)); })
  .join('\n').replace(RE_BALISE, (m, k) => (k in v ? v[k] : m)).replace(/ ,/g, ',').trim();
const balisesInconnues = (...textes) => { const l = new Set([...BALISES.map((b) => b[0]), 'montant', 'lieu', 'nuits']); return [...new Set(textes.join('\n').match(/\{[^{}\n]{1,30}\}/g) || [])].filter((b) => !l.has(b.slice(1, -1))); };
/** Compose un e-mail complet pour un dossier. `relu` : objet et corps relus par le guide, sinon ceux du modèle. */
function composerMail(type, o, c, { relu = null, R = reglagesMails() } = {}) {
  const m = R[type]; const v = valeursBalises(o, c, R); const ligne = (t) => remplir(t || '', v).replace(/\s+/g, ' ');
  const lien = ligne(m.lien).replace(/^tel:.*/, (t) => 'tel:' + t.slice(4).replace(/[^\d+]/g, ''));
  return { objet: relu ? relu.objet : ligne(m.objet), message: relu ? relu.message : remplir(m.corps, v), titre: ligne(m.titre), titre2: ligne(m.titre2),
    bouton: lien ? ligne(m.bouton) : '', lien, pied: ligne(R.pied), style: { ...R.style }, expediteur: R.expediteur || '' };
}

/* ── Mise en page ── */
const melange = (a, b, p) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('');
/** Texte échappé, puis : [texte](lien), adresse https, **gras**, mots composés et téléphones insécables. */
const RE_TEXTE = /\[([^\]\n]{1,200})\]\((https:\/\/[^\s()]+|tel:\+?\d+|mailto:[^\s()]+)\)|https:\/\/[^\s<]*[^\s<.,;:!?)]|\*\*(.+?)\*\*|\p{L}+-\p{L}+|\d{2}(?: \d{2}){4}/gu;
const enrichir = (t, accent) => esc(t).replace(RE_TEXTE, (m, txt, url, gras) => (gras ? `<strong>${gras}</strong>` : url || m.startsWith('https://') ? `<a href="${url || m}" style="color:${accent};text-decoration:underline">${txt || m}</a>` : `<span style="white-space:nowrap">${m}</span>`));
const LOGO_SITE = ACTIVITE === 'carnassier' ? 'https://guidage-carnassier.com/wp-content/uploads/2026/12/logo.webp' : $('link[rel=icon]')?.href || ''; // les mêmes images que sur les deux sites
function gabaritMail(m) {
  const s = m.style; const doux = melange(s.texte, s.carte, 0.8), trait = melange(s.texte, s.carte, 0.17);
  const police = "font-family:Poppins,'Helvetica Neue',Helvetica,Arial,sans-serif"; let corps = '';
  for (const bloc of m.message.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lignes = bloc.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lignes.length > 1 && lignes.every((l) => /^[^:]{2,40} : .+$/u.test(l))) {
      corps += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;border-top:1px solid ${trait}">`;
      for (const l of lignes) {
        const i = l.indexOf(' : '); const cel = `padding:13px 0;border-bottom:1px solid ${trait};vertical-align:top;${police};line-height:1.45;`;
        corps += `<tr><td width="20" style="${cel}color:${s.bouton};font-size:11px;line-height:21px">&#9670;</td><td style="${cel}color:${doux};font-size:14px;padding-right:14px">${esc(l.slice(0, i))}</td><td align="right" style="${cel}color:${s.texte};font-size:15px;font-weight:600">${esc(l.slice(i + 3))}</td></tr>`;
      }
      corps += '</table>';
    } else if (lignes.length) corps += `<p style="margin:0 0 20px">${lignes.map((l) => enrichir(l, s.accent)).join('<br>')}</p>`;
  }
  const titre = esc(m.titre) + (m.titre2 ? `${m.titre ? '<br>' : ''}<span style="color:${s.accent}">${esc(m.titre2)}</span>` : '');
  const src = s.logo === 'aucun' ? '' : s.logo === 'site' ? LOGO_SITE : s.logo;
  const entete = src ? `<tr><td style="padding:0 6px 22px"><img src="${src}" width="${s.largeur}" alt="" style="display:block;width:${s.largeur}px;height:auto;border:0"></td></tr>` : '';
  const bouton = m.bouton && m.lien ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 0"><tr><td bgcolor="${s.bouton}" style="background:${s.bouton};border-radius:99px"><a href="${esc(m.lien)}" style="display:inline-block;padding:13px 26px;color:${s.boutonTexte};font-size:15px;font-weight:600;text-decoration:none;${police}">${esc(m.bouton.replace(/\d{2}(?: \d{2}){4}/g, (t) => t.replace(/ /g, '\u00A0')))}</a></td></tr></table>` : '';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(m.objet)}</title></head>`
    + `<body bgcolor="${s.fond}" style="margin:0;padding:0;background:${s.fond}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${s.fond}" style="background:${s.fond}"><tr><td align="center" style="padding:30px 14px 36px">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;${police}">${entete}`
    + `<tr><td bgcolor="${s.carte}" style="background:${s.carte};border:1px solid ${trait};border-radius:22px;padding:34px 28px;color:${s.texte};font-size:15px;line-height:1.65;${police}">`
    + (titre ? `<h1 style="margin:0 0 24px;color:${s.texte};font-size:25px;line-height:1.22;font-weight:700;letter-spacing:-.02em;${police}">${titre}</h1>` : '') + corps + bouton + '</td></tr>'
    + (m.pied ? `<tr><td style="padding:22px 6px 0;color:${melange(s.texte, s.fond, 0.8)};font-size:13px;line-height:1.6;${police}">${enrichir(m.pied, s.accent)}</td></tr>` : '')
    + '</table></td></tr></table></body></html>';
}
/** Affiche l'e-mail dans un cadre isolé (aucun script, liens inactifs), à sa hauteur réelle. */
function montrerMail(cadre, m) {
  const d = cadre.contentDocument; if (!d) return;
  d.open(); d.write(gabaritMail(m)); d.close();
  const ajuster = () => { if (d.body) cadre.style.height = d.body.scrollHeight + 'px'; };
  ajuster(); d.querySelector('img')?.addEventListener('load', ajuster); setTimeout(ajuster, 120);
}
const cadreMail = (cls = '') => `<iframe class="cadre-mail ${cls}" sandbox="allow-same-origin" title="Aperçu de l’e-mail" tabindex="-1"></iframe>`;

/* ── Relecture avant envoi ── */
const mailPossible = (o, c = client(o.clientId)) => !!(URL_MAIL && NUAGE && c?.email && !c.anonymise && o.sujet === 'sortie');
function blocMailHTML(c, { coche = null } = {}) {
  if (!URL_MAIL || !NUAGE) return '<p class="discret">Aucun e-mail ne part au client : prévenez-le vous-même.</p>';
  if (!c.email) return '<p class="discret">Pas d’adresse e-mail dans la fiche : prévenez le client par téléphone.</p>';
  return `<div class="bloc-mail">${coche !== null ? `<label class="interrupteur"><input type="checkbox" name="mail"${coche ? ' checked' : ''}><i></i><span>Envoyer la confirmation à <b>${esc(c.email)}</b></span></label>` : `<p class="discret">Pour <b>${esc(c.email)}</b></p>`}
    <div class="form" data-mail>
      <div class="champ"><label for="m-objet">Objet</label><input id="m-objet" name="mailObjet" maxlength="180"></div>
      <div class="champ"><label for="m-corps">Message, à relire avant l’envoi</label><textarea id="m-corps" name="mailCorps" rows="11" maxlength="5000"></textarea></div>
      <div class="boutons"><button type="button" class="btn btn--verre btn--petit" data-voir aria-expanded="false"><span>Voir l’e-mail</span></button><button type="button" class="btn btn--verre btn--petit" data-essai><span>${I('mail')}M’envoyer un essai</span></button></div>
      <div data-rendu hidden>${cadreMail()}</div></div></div>`;
}
async function essayerMail(m, b) {
  b.disabled = true;
  try { const r = await envoyerMail({ ...m, essai: true }); toast('Essai envoyé à ' + r.a, { sous: 'Vérifiez aussi les indésirables', ic: 'mail', duree: 6000 }); }
  catch (x) { toast('Essai non envoyé', { sous: x.message, ic: 'alerte', duree: 8000 }); }
  b.disabled = false;
}
/** Branche la relecture : le texte suit le formulaire tant que le guide ne l'a pas retouché. lire() renvoie le dossier tel que saisi. */
function brancherMail(form, c, lire, type = 'confirmation') {
  const objet = $('#m-objet', form), corps = $('#m-corps', form); if (!corps) return { actif: () => false };
  let retouche = false; const caseMail = form.elements.mail; const actif = () => !caseMail || caseMail.checked; const rendu = $('[data-rendu]', form);
  const contenu = () => composerMail(type, lire(), c, { relu: { objet: objet.value.trim(), message: corps.value.trim() } });
  const voir = () => { if (!rendu.hidden) montrerMail($('iframe', rendu), contenu()); };
  const maj = () => {
    if (caseMail) $('[data-mail]', form).hidden = !actif();
    const ok = $('.fenetre-pied .btn--plein .lib', form); if (ok && caseMail) ok.textContent = actif() ? 'Confirmer et envoyer' : 'Confirmer sans e-mail';
    if (!retouche) { const m = composerMail(type, lire(), c); objet.value = m.objet; corps.value = m.message; }
    voir();
  };
  form.addEventListener('input', (e) => { if (e.target === objet || e.target === corps) { retouche = true; voir(); } else maj(); });
  form.addEventListener('change', maj); maj();
  $('[data-voir]', form).addEventListener('click', (e) => { rendu.hidden = !rendu.hidden; e.currentTarget.setAttribute('aria-expanded', String(!rendu.hidden)); e.currentTarget.firstElementChild.textContent = rendu.hidden ? 'Voir l’e-mail' : 'Masquer l’e-mail'; voir(); });
  $('[data-essai]', form).addEventListener('click', (e) => essayerMail(contenu(), e.currentTarget));
  return { actif, contenu };
}

/* ── Envoi ── */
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
/** Envoie l'e-mail d'un dossier et note le résultat. En cas d'échec, la fenêtre revient avec le texte déjà relu. */
async function envoyerAuClient(type, o, c, m) {
  const a = c.email; toast('Envoi de l’e-mail…', { ic: 'mail', duree: 2500 });
  try {
    await envoyerMail({ a, ...m, ref: o.id });
    const d = opp(o.id); // le carnet a pu être relu entre-temps
    if (d) {
      d[type === 'avis' ? 'mailAvis' : 'mailConfirme'] = maintenant();
      interagir(d.clientId, 'mail', (type === 'avis' ? 'E-mail de remerciement' : 'E-mail de confirmation') + ' envoyé à ' + a + ' : « ' + m.objet + ' »', { oppId: d.id });
      if (type === 'avis') demanderAvis(d);
      sauver(); rafraichir();
    }
    toast((type === 'avis' ? 'Remerciement envoyé à ' : 'Confirmation envoyée à ') + a, { sous: 'Une copie est partie sur la boîte du site', ic: 'mail', duree: 6000 });
  } catch (e) {
    toast('E-mail non envoyé', { sous: e.message, ic: 'alerte', duree: 9000 });
    const d = opp(o.id); if (d) ouvrirMail(type, d, m);
  }
}
/** Relire puis envoyer un e-mail depuis un dossier. */
function ouvrirMail(type, o, texte = null) {
  const c = client(o.clientId); const manque = type === 'avis' && !reglagesMails().lienAvis;
  fenetre(`<span class="sur-titre">${esc(nomC(c))}</span><h2>${type === 'avis' ? 'Remercier et <em>demander un avis</em>' : 'Écrire la <em>confirmation</em>'}</h2>
    <form id="f-mail" class="form">${manque ? `<p class="alerte-mail">${I('alerte')}<span>Le lien d’avis Google manque : l’e-mail partirait sans son bouton. Ajoutez-le dans <a href="#reglages" data-fermer>Réglages, E-mails aux clients</a>.</span></p>` : ''}${blocMailHTML(c)}
      <div class="fenetre-pied"><button type="button" class="btn btn--verre" data-fermer><span>Annuler</span></button>${mailPossible(o, c) ? `<button class="btn btn--plein"${manque ? ' disabled' : ''}><span>${I('mail')}Envoyer</span></button>` : ''}</div></form>`,
  { init: (f, fermer) => {
    const form = $('#f-mail', f); const mail = brancherMail(form, c, () => o, type);
    if (texte && $('#m-corps', form)) { $('#m-objet', form).value = texte.objet; $('#m-corps', form).value = texte.message; $('#m-corps', form).dispatchEvent(new Event('input', { bubbles: true })); }
    form.addEventListener('submit', (e) => {
      e.preventDefault(); const m = mail.contenu?.(); if (!m || !m.objet || !m.message) return;
      const x = balisesInconnues(m.objet, m.message, m.titre, m.titre2, m.bouton, m.pied); if (x.length) { toast('Balise inconnue : ' + x[0], { sous: 'Corrigez-la avant l’envoi', ic: 'alerte', duree: 7000 }); return; }
      fermer(); envoyerAuClient(type, o, c, m);
    });
  } });
}

/* ── Remerciement au passage dans « Avis & fidélité » ── */
const DELAI_AVIS = 10; // secondes pendant lesquelles le guide peut relire ou renoncer
function lancerAvis(id) {
  const o = opp(id); const c = o && client(o.clientId); const R = reglagesMails();
  if (!o || !c || o.sujet !== 'sortie' || o.mailAvis || o.avisRecu || R.avis.envoi === 'non' || !URL_MAIL || !NUAGE) return;
  if (!mailPossible(o, c)) { if (!o.avisDemande) toast('Aucun e-mail de remerciement', { sous: 'Pas d’adresse dans la fiche : demandez l’avis par téléphone', ic: 'alerte', duree: 7000 }); return; }
  if (!R.lienAvis) { toast('Remerciement non envoyé', { sous: 'Le lien d’avis Google manque dans Réglages', ic: 'alerte', duree: 9000 }); return; }
  const m = composerMail('avis', o, c, { R });
  if (R.avis.envoi === 'apercu' || !m.objet || !m.message || balisesInconnues(m.objet, m.message, m.titre, m.titre2, m.bouton, m.pied).length) { ouvrirMail('avis', o); return; }
  // Si le dossier change d'étape entre-temps (ou si le déplacement est annulé), rien ne part.
  const t = setTimeout(() => { const d = opp(id); const k = d && client(d.clientId); if (d?.etape === 'fidelisation' && !d.mailAvis && k?.email) envoyerAuClient('avis', d, k, composerMail('avis', d, k)); }, DELAI_AVIS * 1000);
  toast(`Le remerciement part dans ${DELAI_AVIS} secondes`, { sous: 'À ' + c.email, ic: 'mail', duree: DELAI_AVIS * 1000 - 300, action: [
    { lib: 'Relire', fn: () => { clearTimeout(t); const d = opp(id); if (d) ouvrirMail('avis', d); } },
    { lib: 'Ne pas envoyer', fn: () => { clearTimeout(t); toast('E-mail non envoyé', { sous: 'Le dossier garde l’étoile pour l’envoyer plus tard', ic: 'annuler' }); } }] });
}
