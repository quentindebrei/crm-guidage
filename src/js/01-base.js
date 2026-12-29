/* ──────────────────────────────────────────────────────────────
   DESTINATION SILURE · CRM — socle : utilitaires, icônes, constantes métier
   ────────────────────────────────────────────────────────────── */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (n) => String(n).padStart(2, '0');
const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const REDUIT = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Dates : toujours en heure locale, format AAAA-MM-JJ (jamais toISOString, qui passe en UTC). */
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parse(s) { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
const AUJ = () => iso(new Date());
function maintenant() { const d = new Date(); return iso(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function plusJours(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
function plusMois(s, n) { const d = parse(s); const j = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(j, fin)); return iso(d); }
/** Nombre de jours de a vers b (b - a). */
function ecart(a, b) { return Math.round((parse(b) - parse(a)) / 864e5); }
function heuresDepuis(dt) { const [d, h = '12:00'] = String(dt).split('T'); const [hh, mm] = h.split(':').map(Number); const t = parse(d); t.setHours(hh || 0, mm || 0); return (Date.now() - t) / 36e5; }
const fmtEuro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const euros = (n) => fmtEuro.format(Math.round(n || 0));
const nombre = (n) => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));
function dateCourte(s) { if (!s) return ''; const d = parse(s); const o = { day: 'numeric', month: 'short' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric'; return d.toLocaleDateString('fr-FR', o); }
function dateLongue(s) { return parse(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }
function jourSemaine(s) { return parse(s).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''); }
function relatif(s) {
  if (!s) return '';
  const n = ecart(AUJ(), s.slice(0, 10));
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  if (n === -1) return 'hier';
  if (n > 1 && n < 7) return 'dans ' + n + ' jours';
  if (n < 0 && n > -7) return 'il y a ' + -n + ' jours';
  if (n < 0 && n > -60) return 'il y a ' + Math.round(-n / 7) + ' sem.';
  return dateCourte(s);
}
const pluriel = (n, mot, pl) => n + ' ' + (n > 1 ? (pl || mot + 's') : mot);
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function normTel(t) { return String(t || '').replace(/\D/g, '').replace(/^33/, '0'); }
function telechargerFichier(nom, contenu, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([contenu], { type: type + ';charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ── Icônes (trait, 24 px) ── */
const ICONES = {
  accueil: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>',
  clients: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .6 3.2 2.3 3.5 5.2"/>',
  tunnel: '<path d="M3 4.5h18l-7 8v6l-4 2v-8z"/>',
  cadeau: '<rect x="3.5" y="8.5" width="17" height="12" rx="2"/><path d="M12 8.5v12M3.5 12.5h17M12 8.5S10.5 3.5 7.6 4C5.2 4.4 6 8.5 12 8.5zm0 0s1.5-5 4.4-4.5C18.8 4.4 18 8.5 12 8.5z"/>',
  relances: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  trophee: '<path d="M8 4h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 6H5.2a3 3 0 0 0 3 4.2M16 6h2.8a3 3 0 0 1-3 4.2M12 13.5V17M8.5 21h7M9.5 17h5v4h-5z"/>',
  reglages: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  recherche: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/>',
  tel: '<path d="M5.5 3.5h3.2l1.8 4.6-2.3 1.4a11 11 0 0 0 6.3 6.3l1.4-2.3 4.6 1.8v3.2a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3.5 5.5a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  fermer: '<path d="M6 6l12 12M18 6 6 18"/>',
  fleche: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  calendrier: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  lieu: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  etoile: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  serie: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.5.3 1.6 1.2 2.5 2 2.5-.6-2.6-.2-5.3 1-8z"/>',
  telecharger: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  importer: '<path d="M12 20V9M7 13l5-5 5 5M5 4h14"/>',
  corbeille: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  note: '<path d="M5.5 3.5h9l4 4v13h-13z"/><path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16.5h4.5"/>',
  horloge: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  alerte: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4M12 17v.01"/>',
  coche: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  vague: '<path d="M2.5 9c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 3.6-2.6 4.6-1M2.5 15c2.4-2.6 4.8-2.6 7.2 0s4.8 2.6 7.2 0 3.6-2.6 4.6-1"/>',
  poisson: '<path d="M2.5 12c3-4.8 9.2-6 13.5-2.8L21 6v12l-5-3.2C11.7 18 5.5 16.8 2.5 12z"/><circle cx="7.5" cy="11" r=".9" fill="currentColor"/>',
  personne: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c1-4 3.9-6 7.5-6s6.5 2 7.5 6"/>',
  message: '<path d="M4 5h16v11H9.5L5 20v-4H4z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3.4 3 13.6 0 17M12 3.5c-3 3.4-3 13.6 0 17"/>',
  copier: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1h3.5"/>',
  bouclier: '<path d="M12 3 4.5 6v5.5c0 4.7 3.2 7.9 7.5 9.5 4.3-1.6 7.5-4.8 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  lien: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  cible: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  eclair: '<path d="M13 2.5 4.5 14H11l-1 7.5L18.5 10H12z"/>',
  coeur: '<path d="M12 20s-8-4.6-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.4 12 20 12 20z"/>',
  points: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor"/>',
  crayon: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  annuler: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  ancre: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4.5 13.5a7.5 7.5 0 0 0 15 0"/>',
  fanion: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  facture: '<path d="M6.5 3h8l4 4v14h-12z"/><path d="M14.5 3v4h4M9.5 12h6M9.5 16h6"/>'
};
const I = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n] || ''}</svg>`;

/* ── Métier ── */
const ETAPES = [
  { id: 'demande', nom: 'Demande', court: 'Demande', c: '#E9B872', proba: 0.2 },
  { id: 'echange', nom: 'Échange / devis', court: 'Échange', c: '#C3D8C7', proba: 0.5 },
  { id: 'confirmee', nom: 'Sortie confirmée', court: 'Confirmée', c: '#87A28C', proba: 0.9 },
  { id: 'realisee', nom: 'Sortie réalisée', court: 'Réalisée', c: '#6FB39A', proba: 1 },
  { id: 'fidelisation', nom: 'Avis & fidélité', court: 'Fidélité', c: '#F3F5F1', proba: 1 }
];
const PERDUE = { id: 'perdue', nom: 'Perdue', court: 'Perdue', c: '#E58F7B', proba: 0 };
const etape = (id) => ETAPES.find((e) => e.id === id) || PERDUE;
const rangEtape = (id) => ETAPES.findIndex((e) => e.id === id);
const GAGNEES = ['confirmee', 'realisee', 'fidelisation'];
const MOTIFS = ['Prix', 'Date indisponible', 'Météo ou crue', 'Plus de nouvelles', 'A choisi un autre guide', 'Autre'];
const LIEUX = ['Gaillac', 'Albi', 'Montauban', 'Moissac', 'Saint-Nicolas-de-la-Grave'];
const SOURCES = { site: 'Formulaire du site', telephone: 'Téléphone', mail: 'E-mail', google: 'Google / avis', bouche: 'Bouche-à-oreille', reseaux: 'Réseaux sociaux', bon: 'Bon cadeau reçu', salon: 'Salon, événement', fichier: 'Ancien fichier clients' };
const SUJETS = { sortie: 'Sortie', bon: 'Bon cadeau', question: 'Question' };
const TYPES_INTER = {
  appel: { nom: 'Appel', ic: 'tel', c: '#C3D8C7' }, mail: { nom: 'E-mail', ic: 'mail', c: '#C3D8C7' }, sms: { nom: 'SMS', ic: 'message', c: '#C3D8C7' },
  note: { nom: 'Note', ic: 'note', c: '#87A28C' }, formulaire: { nom: 'Formulaire du site', ic: 'globe', c: '#E9B872' }, sortie: { nom: 'Sortie', ic: 'vague', c: '#6FB39A' },
  etape: { nom: 'Étape', ic: 'fleche', c: '#4D6252' }, paiement: { nom: 'Paiement en ligne', ic: 'coche', c: '#6FB39A' }, bon: { nom: 'Bon cadeau', ic: 'cadeau', c: '#E9B872' }, avis: { nom: 'Avis', ic: 'etoile', c: '#E9B872' }
};
const TYPES_TACHE = { appel: 'Appel', mail: 'E-mail', avis: 'Avis', preparation: 'Préparation', bon: 'Bon cadeau', autre: 'Autre' };

/* Fêtes : la date de l'année y. Pâques par l'algorithme grégorien anonyme. */
function paques(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return y + '-' + pad(mois) + '-' + pad(jour);
}
function feteDesPeres(y) { const d = new Date(y, 5, 1); const dim = (7 - d.getDay()) % 7; return iso(new Date(y, 5, 1 + dim + 14)); }
const EVENEMENTS = {
  noel: { nom: 'Noël', c: '#E58F7B', date: (y) => y + '-12-25', court: 'NOE' },
  'saint-valentin': { nom: 'Saint-Valentin', c: '#E7889C', date: (y) => y + '-02-14', court: 'VAL' },
  paques: { nom: 'Pâques', c: '#C3D8C7', date: paques, court: 'PAQ' },
  'fete-peres': { nom: 'Fête des pères', c: '#87A28C', date: feteDesPeres, court: 'PER' },
  'octobre-rose': { nom: 'Octobre Rose', c: '#F2A7C3', date: (y) => y + '-10-01', court: 'ROS' },
  anniversaire: { nom: 'Anniversaire', c: '#E9B872', date: null, court: 'ANN' },
  autre: { nom: 'Sans occasion', c: '#F3F5F1', date: null, court: 'DS' }
};
/** Prochaine occurrence (aujourd'hui compris) de chaque fête datée. */
function prochaineFete(id, depuis = AUJ()) {
  const ev = EVENEMENTS[id]; if (!ev?.date) return null;
  const y = parse(depuis).getFullYear();
  const d = ev.date(y); return d >= depuis ? d : ev.date(y + 1);
}
function fetesAVenir(depuis = AUJ()) {
  return Object.keys(EVENEMENTS).filter((k) => EVENEMENTS[k].date).map((k) => ({ id: k, date: prochaineFete(k, depuis), j: ecart(depuis, prochaineFete(k, depuis)) })).sort((a, b) => a.j - b.j);
}

/* Gamification : barème transparent (affiché dans « Progression »). */
const XP = { demande: 5, note: 3, tache: 10, echange: 15, confirmee: 40, realisee: 25, avis: 20, avisRecu: 20, bon: 35, bonUtilise: 15 };
const NIVEAUX = [
  { xp: 0, nom: 'Remous' }, { xp: 150, nom: 'Courant' }, { xp: 400, nom: 'Dérive' }, { xp: 800, nom: 'Veine d’eau' },
  { xp: 1400, nom: 'Fosse' }, { xp: 2200, nom: 'Grand bras' }, { xp: 3200, nom: 'Seigneur du Tarn' }, { xp: 4500, nom: 'Légende' }
];
