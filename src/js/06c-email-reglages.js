/* ──────────────────────────────────────────────────────────────
   Réglages › E-mails aux clients : textes, balises, boutons, liens, logo et couleurs, avec aperçu en direct.
   Chaque activité garde ses propres réglages (dans son carnet).
   ────────────────────────────────────────────────────────────── */
let ongletMail = 'confirmation', champMail = null; // champMail : dernier champ de texte utilisé, où s'insèrent les balises
const LIB_COULEURS = { fond: 'Fond de l’e-mail', carte: 'Fond du cadre', texte: 'Titre et texte', accent: 'Fin du titre et liens', bouton: 'Bouton et repères', boutonTexte: 'Texte du bouton' };
const CHAMPS_MAIL = ['objet', 'titre', 'titre2', 'corps', 'bouton', 'lien'];
const COMMUNS_MAIL = ['lienAvis', 'lienSite', 'expediteur', 'pied'];

function blocReglagesMails() {
  if (!URL_MAIL || !NUAGE) return '';
  const R = reglagesMails(); const s = R.style;
  const champ = (lib, nom, val, extra = '') => `<div class="champ"><label for="ml-${nom}">${lib}</label><input id="ml-${nom}" name="ml-${nom}" type="text" value="${esc(val)}" ${extra}></div>`;
  const panneau = (k) => { const m = R[k]; const n = (c) => k + '-' + c; return `<div class="form" data-panneau="${k}"${ongletMail === k ? '' : ' hidden'}>
      ${k === 'avis' ? `<div class="champ"><label for="ml-avis-envoi">Quand un dossier passe dans « Avis & fidélité »</label><select id="ml-avis-envoi" name="ml-avis-envoi">${[['auto', `Envoyer tout seul, après ${DELAI_AVIS} secondes pour annuler`], ['apercu', 'Me le faire relire avant l’envoi'], ['non', 'Ne rien envoyer']].map(([v, l]) => `<option value="${v}"${m.envoi === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      ${champ('Lien d’avis de la fiche Google <small>fiche Google › Demander des avis</small>', 'lienAvis', R.lienAvis, 'inputmode="url" placeholder="https://g.page/r/…/review" maxlength="400"')}<p class="alerte-mail" data-sans-lien${R.lienAvis ? ' hidden' : ''}>${I('alerte')}<span>Sans ce lien, aucun remerciement ne part.</span></p>` : ''}
      <div class="champ"><span class="etiq">Balises : cliquez pour les insérer dans le champ en cours</span><div class="balises">${BALISES.map(([b, l]) => `<button type="button" data-act="balise" data-b="${b}" title="${esc(l)}">{${b}}</button>`).join('')}</div></div>
      ${champ('Objet', n('objet'), m.objet, 'maxlength="180"')}
      <div class="form-2">${champ('Titre', n('titre'), m.titre, 'maxlength="140"')}${champ('Fin du titre, en couleur', n('titre2'), m.titre2, 'maxlength="140"')}</div>
      <div class="champ"><label for="ml-${n('corps')}">Message</label><textarea id="ml-${n('corps')}" name="ml-${n('corps')}" rows="15" maxlength="5000">${esc(m.corps)}</textarea></div>
      <p class="discret">Une ligne dont la balise est vide disparaît. Plusieurs lignes « Libellé : valeur » à la suite deviennent un tableau. **Texte** passe en gras, [texte](https://…) devient un lien.</p>
      <div class="form-2">${champ('Texte du bouton', n('bouton'), m.bouton, 'maxlength="80"')}${champ('Lien du bouton', n('lien'), m.lien, 'maxlength="400" placeholder="{avis}, {appel} ou https://…"')}</div>
      <div class="boutons"><button type="button" class="btn btn--verre btn--petit" data-act="mail-essai"><span>${I('mail')}M’envoyer un essai</span></button><button type="button" class="btn btn--verre btn--petit" data-act="mail-origine" data-v="${k}"><span>${I('annuler')}Texte d’origine</span></button></div></div>`; };
  return `<div class="carte" id="reglages-mails" style="grid-column:1/-1"><h2>${I('mail')} E-mails aux clients</h2><p>Ces réglages valent pour ${ACTIVITES[ACTIVITE].nom} seulement. L’aperçu utilise un client fictif.</p>
    <div class="segments-mail" role="tablist">${[...Object.entries(NOMS_MAILS), ['apparence', 'Logo et couleurs']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${ongletMail === k}" data-act="mail-onglet" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="editeur-mail"><div>${panneau('confirmation')}${panneau('avis')}
      <div class="form" data-panneau="apparence"${ongletMail === 'apparence' ? '' : ' hidden'}>
        <div class="champ"><span class="etiq">Logo</span><input type="hidden" name="ml-logo" value="${esc(s.logo)}"><div class="logo-mail"><span class="vignette"><img alt=""></span><div class="boutons"><button type="button" class="btn btn--verre btn--petit" data-act="mail-logo"><span>${I('importer')}Changer</span></button><button type="button" class="btn btn--verre btn--petit" data-act="mail-logo-val" data-v="site"><span>Logo du site</span></button><button type="button" class="btn btn--verre btn--petit" data-act="mail-logo-val" data-v="aucun"><span>Aucun</span></button></div></div></div>
        <div class="champ"><label for="ml-largeur">Taille du logo</label><input id="ml-largeur" name="ml-largeur" type="range" min="60" max="260" step="5" value="${s.largeur}"></div>
        <div class="couleurs-mail">${COULEURS_MAIL.map((k) => `<label><input type="color" name="ml-c-${k}" value="${esc(s[k])}"><span>${LIB_COULEURS[k]}<small>${esc(s[k])}</small></span></label>`).join('')}</div>
        <p class="alerte-mail" data-contraste hidden>${I('alerte')}<span></span></p>
        <div class="form-2">${champ('Nom de l’expéditeur <small>vide : nom du site</small>', 'expediteur', R.expediteur, 'maxlength="60"')}${champ('Adresse du site', 'lienSite', R.lienSite, 'inputmode="url" maxlength="200"')}</div>
        ${champ('Pied de page', 'pied', R.pied, 'maxlength="300"')}
        <div class="boutons"><button type="button" class="btn btn--verre btn--petit" data-act="mail-origine" data-v="apparence"><span>${I('annuler')}Logo et couleurs d’origine</span></button></div></div>
    </div><div class="apercu-mail"><p class="discret">Objet : <b data-objet></b></p><p class="alerte-mail" data-inconnues hidden>${I('alerte')}<span></span></p>${cadreMail()}</div></div>
    <div class="boutons" style="margin-top:18px;justify-content:flex-end"><button class="btn btn--plein"><span>${I('coche')}Enregistrer les réglages</span></button></div></div>`;
}

/** Réglages saisis dans le formulaire ; seuls ceux qui diffèrent du modèle d'origine sont gardés. */
function lireReglagesMails(f) {
  const D = MAILS_DEFAUT; const d = donnees(f); const v = (n) => String(d['ml-' + n] ?? '').replace(/\r\n/g, '\n').trim(); const r = {};
  const garder = (cible, k, val, origine) => { if (val !== origine) cible[k] = val; };
  for (const k of COMMUNS_MAIL) garder(r, k, v(k), D[k]);
  for (const t of Object.keys(NOMS_MAILS)) { const m = {}; for (const k of CHAMPS_MAIL) garder(m, k, v(t + '-' + k), D[t][k]); if (t === 'avis') garder(m, 'envoi', v('avis-envoi'), D.avis.envoi); if (Object.keys(m).length) r[t] = m; }
  const s = {}; for (const k of COULEURS_MAIL) garder(s, k, v('c-' + k).toLowerCase(), D.style[k]);
  garder(s, 'logo', v('logo'), D.style.logo); garder(s, 'largeur', +v('largeur') || D.style.largeur, D.style.largeur);
  if (Object.keys(s).length) r.style = s;
  return r;
}
/** Réglages en vigueur si l'on enregistrait le formulaire maintenant. */
function reglagesMailsSaisis(f) { const garde = S.reglages.mails; try { S.reglages.mails = lireReglagesMails(f); return reglagesMails(); } finally { S.reglages.mails = garde; } }
const problemesMail = (R, t) => balisesInconnues(...CHAMPS_MAIL.map((k) => R[t][k]), R.pied);
function reglagesMailsValides(f) {
  if (!f.elements['ml-logo']) return true;
  const R = reglagesMailsSaisis(f); let pb = null;
  for (const t of Object.keys(NOMS_MAILS)) {
    const x = problemesMail(R, t);
    if (x.length) pb = pb || [t, 'Balise inconnue : ' + x[0], 'Vérifiez l’orthographe, ou insérez-la d’un clic'];
    if (!R[t].objet || !R[t].corps) pb = pb || [t, NOMS_MAILS[t] + ' : objet ou message vide', '« Texte d’origine » le rétablit'];
    if (R[t].lien && !/^(\{(avis|appel|site)\}|https:\/\/\S+|tel:\+?[\d ]+|mailto:\S+@\S+)$/.test(R[t].lien)) pb = pb || [t, 'Lien du bouton à corriger', 'Il commence par https://, ou c’est {avis}, {appel} ou {site}'];
  }
  if (R.lienAvis && !/^https:\/\/\S+$/.test(R.lienAvis)) pb = pb || ['avis', 'Lien d’avis à corriger', 'Il commence par https://'];
  if (R.lienSite && !/^https:\/\/\S+$/.test(R.lienSite)) pb = pb || ['apparence', 'Adresse du site à corriger', 'Elle commence par https://'];
  if (pb) { changerOngletMail(pb[0]); $('#reglages-mails').scrollIntoView({ block: 'start', behavior: REDUIT ? 'auto' : 'smooth' }); toast(pb[1], { sous: pb[2], ic: 'alerte', duree: 8000 }); }
  return !pb;
}

/** Contraste entre deux couleurs (règle WCAG). */
function contraste(a, b) {
  const l = (h) => { const [r, v, bl] = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * v + 0.0722 * bl; };
  const [x, y] = [l(a), l(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05);
}
const typeApercu = () => (ongletMail === 'apparence' ? 'confirmation' : ongletMail);
function apercuReglages() {
  const f = $('#form-reglages'), z = $('#reglages-mails'); if (!z) return;
  const R = reglagesMailsSaisis(f); const t = typeApercu(); const m = composerMail(t, dossierExemple(), CLIENT_EXEMPLE, { R });
  $('[data-objet]', z).textContent = m.objet; montrerMail($('iframe', z), m);
  const x = problemesMail(R, t); const zi = $('[data-inconnues]', z); zi.hidden = !x.length; zi.lastElementChild.textContent = 'Balise inconnue : ' + x.join(', ');
  $('[data-sans-lien]', z).hidden = !!R.lienAvis;
  const s = R.style; const faible = [['le texte', s.texte, s.carte], ['la fin du titre', s.accent, s.carte], ['le bouton', s.boutonTexte, s.bouton]].filter(([, a, b]) => contraste(a, b) < 4.5).map((l) => l[0]);
  const zc = $('[data-contraste]', z); zc.hidden = !faible.length; zc.lastElementChild.textContent = 'Difficile à lire : ' + faible.join(', ') + '. Écartez davantage les deux couleurs.';
  const v = $('.vignette', z); const src = s.logo === 'aucun' ? '' : s.logo === 'site' ? LOGO_SITE : s.logo; v.style.background = s.fond; v.firstElementChild.hidden = !src; if (src) v.firstElementChild.src = src;
  for (const k of COULEURS_MAIL) f.elements['ml-c-' + k].nextElementSibling.lastElementChild.textContent = s[k];
}
function changerOngletMail(k) {
  ongletMail = k; champMail = null; const z = $('#reglages-mails');
  $$('[data-panneau]', z).forEach((p) => { p.hidden = p.dataset.panneau !== k; });
  $$('[data-act="mail-onglet"]', z).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.v === k)));
  apercuReglages();
}
function modifieReglages() { reglagesEnCours = true; apercuReglages(); }
/** Appelée à chaque affichage de la page Réglages. */
function brancherReglages() {
  champMail = null; const f = $('#form-reglages'); let t = 0;
  f.addEventListener('input', (e) => { reglagesEnCours = true; if (e.target.closest('#reglages-mails')) { clearTimeout(t); t = setTimeout(apercuReglages, 120); } });
  f.addEventListener('focusin', (e) => { if (/^ml-(confirmation|avis)-(?!envoi)|^ml-pied$/.test(e.target.name || '')) champMail = e.target; });
  apercuReglages();
}
/** Ramène l'image choisie à 320 px de large au plus : elle est jointe à chaque e-mail et gardée dans le carnet. */
async function preparerLogo(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image(); img.src = url; await img.decode();
    for (const max of [320, 240, 180, 120]) {
      const e = Math.min(1, max / img.naturalWidth, max / img.naturalHeight); const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * e)); c.height = Math.max(1, Math.round(img.naturalHeight * e)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/png'); if (d.length < 140000) return d;
    }
    throw new Error('Image trop lourde');
  } finally { URL.revokeObjectURL(url); }
}
Object.assign(ACTIONS, {
  'mail-onglet': (el) => changerOngletMail(el.dataset.v),
  balise: (el) => {
    const c = champMail?.isConnected && !champMail.closest('[hidden]') ? champMail : $('#ml-' + ongletMail + '-corps'); const b = '{' + el.dataset.b + '}';
    c.focus(); c.setRangeText(b, c.selectionStart, c.selectionEnd, 'end'); modifieReglages();
  },
  'mail-essai': (el) => { const R = reglagesMailsSaisis($('#form-reglages')); essayerMail(composerMail(typeApercu(), dossierExemple(), CLIENT_EXEMPLE, { R }), el); },
  'mail-origine': (el) => {
    const f = $('#form-reglages').elements, D = MAILS_DEFAUT, k = el.dataset.v;
    if (k === 'apparence') { for (const c of COULEURS_MAIL) f['ml-c-' + c].value = D.style[c]; f['ml-logo'].value = D.style.logo; f['ml-largeur'].value = D.style.largeur; f['ml-pied'].value = D.pied; }
    else for (const c of CHAMPS_MAIL) f['ml-' + k + '-' + c].value = D[k][c];
    modifieReglages(); toast('Version d’origine remise', { sous: 'Enregistrez pour la garder', ic: 'annuler' });
  },
  'mail-logo-val': (el) => { $('#form-reglages').elements['ml-logo'].value = el.dataset.v; modifieReglages(); },
  'mail-logo': () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/webp,image/svg+xml';
    i.addEventListener('change', async () => {
      try { const d = await preparerLogo(i.files[0]); const c = $('#form-reglages')?.elements['ml-logo']; if (c) { c.value = d; modifieReglages(); } }
      catch (e) { toast('Logo illisible', { sous: 'Choisissez une image PNG, JPG ou WebP', ic: 'alerte' }); }
    });
    i.click();
  }
});
