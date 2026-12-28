# CRM Destination Silure

Carnet de bord de Jean-Christophe (guide de pêche du silure) : demandes, tunnel de vente, clients, relances, bons cadeaux.

- **Application** : `index.html` (fichier unique, publié par GitHub Pages) — https://crm.guidage-silure.com (GitHub Pages, domaine personnalisé via le fichier CNAME)
- **Données** : Supabase (région UE), projet `crm-destination-silure`. Aucune donnée client dans ce dépôt.
- **Accès** : comptes créés dans Supabase › Authentication › Users, puis ajoutés à la table `membres`.
  Les inscriptions publiques sont désactivées.

## Structure
- `src/` : sources (`js/01…99`, `style.css`, `index.html`, `assets/`) ; `python3 src/build.py` régénère `index.html`.
- `config.json` : adresse du projet Supabase et **clé publique** (publishable). Jamais de clé secrète ici.
- `supabase/001_init.sql` : tables, sécurité (RLS) et fonctions.
- `supabase/002_activites.sql` : deux espaces (silure, carnassier), un carnet et un secret de dépôt par activité.

## Fonctionnement
- Le carnet (tout l'état du CRM) est un document JSON versionné (`carnet`) : un appareil ne peut pas écraser
  en silence ce qu'un autre vient d'enregistrer (`enregistrer_carnet`).
- Le site WordPress dépose demandes et ventes dans `evenements_site` via `deposer_evenements(secret, lot)` ;
  le CRM les relève à l'ouverture et à chaque retour sur l'application.

- **Étiquette Silure / Carnassier** : un client appartient à un seul carnet. On la choisit dans « Nouveau client »
  et on la change dans « Fiche & RGPD » : la fiche part dans l'autre carnet avec dossiers, relances, bons et échanges
  (`paquetClient`, `recevoirPaquet`, `retirerClient`, `dansActivite`). La copie est écrite avant le retrait.
- **Ancien fichier clients** : le format d'import accepte une liste `clients` (sans doublon, sans consentement supposé).
  Ne jamais ajouter ce fichier au dépôt, qui est public.

## Limites connues
- Offre gratuite Supabase : le projet se met en pause après 7 jours sans activité (réveil manuel dans le tableau de bord).
- E-mails d'authentification Supabase limités sans SMTP personnalisé.
