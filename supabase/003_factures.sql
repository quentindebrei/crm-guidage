-- CRM : factures et avoirs (29/12/2026)
-- Règles tenues PAR LA BASE, pas par l'écran :
--   · une seule suite de numéros pour l'entreprise (Silure et Carnassier), continue, sans trou ni doublon ;
--   · le numéro est donné au moment de l'émission (verrou sur le compteur : deux téléphones ne prennent jamais le même) ;
--   · une pièce émise ne se modifie ni ne se supprime (déclencheur), même avec la clé d'un membre ;
--   · une erreur se corrige par un avoir qui cite la facture ; une facture ne reçoit qu'un seul avoir.
-- À lancer dans Supabase › SQL Editor AVANT de publier le CRM qui l'utilise. Sans danger si relancé.

-- 1. Compteurs (un par type de pièce et par année) : table sans politique, illisible par l'API
create table if not exists public.compteurs_factures (
  serie text not null check (serie in ('F', 'A')),
  annee int not null,
  dernier int not null default 0,
  primary key (serie, annee)
);
alter table public.compteurs_factures enable row level security;

-- 2. Pièces émises
create table if not exists public.factures (
  numero text primary key,                                   -- F-2027-0001, A-2027-0001
  serie text not null check (serie in ('F', 'A')),
  annee int not null,
  rang int not null,
  activite text not null check (activite in ('silure', 'carnassier')),
  emise_le timestamptz not null default now(),
  date_piece date not null default (now() at time zone 'Europe/Paris')::date,
  total_centimes bigint not null,                            -- négatif pour un avoir
  client_id text,                                            -- id de la fiche du carnet (lien, pas une copie de vérité)
  dossier_id text,
  cite text references public.factures (numero),             -- facture annulée par cet avoir
  donnees jsonb not null,                                    -- la pièce telle qu'émise : vendeur, client, lignes, mentions, gabarit
  empreinte text not null,                                   -- SHA-256 du contenu, pour prouver qu'elle n'a pas bougé
  emise_par uuid references auth.users (id),
  unique (serie, annee, rang)
);
create unique index if not exists factures_un_seul_avoir on public.factures (cite) where cite is not null;
create index if not exists factures_activite_date on public.factures (activite, date_piece);
alter table public.factures enable row level security;
drop policy if exists "factures: lire" on public.factures;
create policy "factures: lire" on public.factures for select to authenticated using (public.est_membre());
-- Aucune politique d'écriture : on passe par emettre_piece().

-- Pièce figée : refus de toute modification ou suppression, quel que soit l'appelant
create or replace function public.factures_figees() returns trigger language plpgsql as $$
begin
  raise exception 'Une facture émise ne se modifie pas : faites un avoir.' using errcode = '42501';
end $$;
drop trigger if exists factures_figees on public.factures;
create trigger factures_figees before update or delete on public.factures
  for each row execute function public.factures_figees();

-- 3. Émission
-- p_piece : { serie:'F'|'A', cite?, client_id?, dossier_id?, donnees:{ vendeur, client, lignes:[{designation, quantite, pu_centimes}], ... } }
-- Le total est recalculé ICI à partir des lignes (jamais repris de l'écran).
-- Renvoie la ligne émise (numéro, date, empreinte). La date de la pièce est celle du jour à Paris.
create or replace function public.emettre_piece(p_activite text, p_piece jsonb)
returns public.factures language plpgsql security definer set search_path = public, extensions as $$
declare s text; a int; r int; num text; d jsonb; tot bigint; f public.factures; orig public.factures;
begin
  if not public.est_membre() then raise exception 'non autorisé' using errcode = '42501'; end if;
  if p_activite not in ('silure', 'carnassier') then raise exception 'activité inconnue'; end if;
  s := p_piece->>'serie';
  if s not in ('F', 'A') then raise exception 'type de pièce inconnu'; end if;
  d := p_piece->'donnees';
  if d is null or jsonb_typeof(d) <> 'object' or jsonb_typeof(d->'lignes') <> 'array' or jsonb_array_length(d->'lignes') = 0 then
    raise exception 'pièce sans lignes';
  end if;
  if coalesce(d#>>'{vendeur,nom}', '') = '' or coalesce(d#>>'{vendeur,siren}', '') = '' or coalesce(d#>>'{vendeur,adresse}', '') = '' then
    raise exception 'coordonnées du vendeur incomplètes (Réglages › Factures)';
  end if;
  if coalesce(d#>>'{client,nom}', '') = '' then raise exception 'nom du client manquant'; end if;
  if exists (select 1 from jsonb_array_elements(d->'lignes') l
              where coalesce(l->>'designation', '') = '' or jsonb_typeof(l->'quantite') <> 'number' or jsonb_typeof(l->'pu_centimes') <> 'number'
                 or (l->>'quantite')::numeric <= 0 or (l->>'pu_centimes')::numeric <> trunc((l->>'pu_centimes')::numeric)) then
    raise exception 'ligne invalide (désignation, quantité, prix)';
  end if;
  select round(sum((l->>'quantite')::numeric * (l->>'pu_centimes')::numeric))::bigint into tot from jsonb_array_elements(d->'lignes') l;
  if s = 'F' and tot < 0 then raise exception 'total négatif : faites un avoir'; end if;
  if s = 'A' then
    select * into orig from public.factures where numero = p_piece->>'cite';
    if orig.numero is null or orig.serie <> 'F' then raise exception 'facture citée introuvable'; end if;
    if exists (select 1 from public.factures where cite = orig.numero) then raise exception 'cette facture a déjà un avoir'; end if;
    tot := -abs(orig.total_centimes);                      -- l'avoir annule la totalité, montant pris dans la base
  end if;
  a := extract(year from (now() at time zone 'Europe/Paris'))::int;
  insert into public.compteurs_factures (serie, annee) values (s, a) on conflict do nothing;
  update public.compteurs_factures set dernier = dernier + 1 where serie = s and annee = a returning dernier into r; -- verrou de ligne
  num := s || '-' || a || '-' || lpad(r::text, 4, '0');
  d := d || jsonb_build_object('numero', num, 'serie', s, 'total_centimes', tot, 'date_piece', (now() at time zone 'Europe/Paris')::date,
                               'cite', case when s = 'A' then orig.numero end, 'cite_le', case when s = 'A' then orig.date_piece end);
  insert into public.factures (numero, serie, annee, rang, activite, total_centimes, client_id, dossier_id, cite, donnees, empreinte, emise_par)
  values (num, s, a, r, p_activite, tot, left(p_piece->>'client_id', 80), left(p_piece->>'dossier_id', 80),
          case when s = 'A' then orig.numero end, d, encode(digest(d::text, 'sha256'), 'hex'), auth.uid())
  returning * into f;
  return f;
end $$;
revoke all on function public.emettre_piece(text, jsonb) from public, anon;
grant execute on function public.emettre_piece(text, jsonb) to authenticated;

-- 4. Totaux des ventes par jour (déclaration des ventes aux particuliers, à partir de septembre 2027)
create or replace view public.ventes_par_jour with (security_invoker = true) as
  select date_piece, activite, count(*) filter (where serie = 'F') as factures, count(*) filter (where serie = 'A') as avoirs,
         sum(total_centimes) as total_centimes
    from public.factures group by date_piece, activite;
grant select on public.ventes_par_jour to authenticated;

-- 5. Coordonnées de l'entreprise (vendeur), communes aux deux activités : une seule ligne
create table if not exists public.entreprise (
  id smallint primary key default 1 check (id = 1),
  donnees jsonb not null,
  maj_le timestamptz not null default now(),
  maj_par uuid references auth.users (id)
);
alter table public.entreprise enable row level security;
drop policy if exists "entreprise: lire" on public.entreprise;
create policy "entreprise: lire" on public.entreprise for select to authenticated using (public.est_membre());

create or replace function public.enregistrer_entreprise(p_donnees jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.est_membre() then raise exception 'non autorisé' using errcode = '42501'; end if;
  if p_donnees is null or jsonb_typeof(p_donnees) <> 'object' or length(p_donnees::text) > 20000 then raise exception 'donnees invalides'; end if;
  insert into public.entreprise (id, donnees, maj_par) values (1, p_donnees, auth.uid())
  on conflict (id) do update set donnees = excluded.donnees, maj_le = now(), maj_par = auth.uid();
end $$;
revoke all on function public.enregistrer_entreprise(jsonb) from public, anon;
grant execute on function public.enregistrer_entreprise(jsonb) to authenticated;

-- 6. Droits sur les tables (ce projet ne les donne pas par défaut, comme en 001) : lecture seule pour les membres connectés,
--    toute écriture passe par emettre_piece / enregistrer_entreprise.
revoke all on public.factures, public.entreprise, public.compteurs_factures from anon, authenticated;
grant select on public.factures, public.entreprise to authenticated;
