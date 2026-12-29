-- CRM : une suite de numéros PAR ACTIVITÉ (29/12/2026, choix de Quentin)
--   Silure : F-S-2027-0001, avoirs A-S-2027-0001 · Carnassier : F-C-2027-0001, avoirs A-C-2027-0001.
--   Chaque suite reste continue, sans trou ni doublon ; un avoir cite une facture de la même activité.
-- À lancer APRÈS 003 et AVANT de publier le CRM qui l'utilise. Refuse de tourner si des pièces existent déjà
-- (une suite déjà commencée ne se renumérote pas). Sans danger si relancé.

do $$
begin
  if exists (select 1 from public.factures where numero !~ '^[FA]-[SC]-') then
    raise exception 'Des pièces à l''ancien format existent : migration refusée.';
  end if;
end $$;

-- 1. Compteurs : un par type de pièce, activité et année
alter table public.compteurs_factures add column if not exists activite text;
delete from public.compteurs_factures where activite is null;   -- seulement des compteurs vides de l'ancien format
alter table public.compteurs_factures alter column activite set not null;
alter table public.compteurs_factures drop constraint if exists compteurs_factures_activite_check;
alter table public.compteurs_factures add constraint compteurs_factures_activite_check check (activite in ('silure', 'carnassier'));
alter table public.compteurs_factures drop constraint if exists compteurs_factures_pkey;
alter table public.compteurs_factures add primary key (serie, activite, annee);

-- 2. Unicité du rang dans chaque suite
alter table public.factures drop constraint if exists factures_serie_annee_rang_key;
alter table public.factures drop constraint if exists factures_serie_activite_annee_rang_key;
alter table public.factures add constraint factures_serie_activite_annee_rang_key unique (serie, activite, annee, rang);

-- 3. Émission : numéro dans la suite de l'activité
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
    if orig.numero is null or orig.serie <> 'F' or orig.activite <> p_activite then raise exception 'facture citée introuvable'; end if;
    if exists (select 1 from public.factures where cite = orig.numero) then raise exception 'cette facture a déjà un avoir'; end if;
    tot := -abs(orig.total_centimes);                      -- l'avoir annule la totalité, montant pris dans la base
  end if;
  a := extract(year from (now() at time zone 'Europe/Paris'))::int;
  insert into public.compteurs_factures (serie, activite, annee) values (s, p_activite, a) on conflict do nothing;
  update public.compteurs_factures set dernier = dernier + 1 where serie = s and activite = p_activite and annee = a returning dernier into r; -- verrou de ligne
  num := s || '-' || case p_activite when 'silure' then 'S' else 'C' end || '-' || a || '-' || lpad(r::text, 4, '0');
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
