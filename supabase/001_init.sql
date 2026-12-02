-- CRM Destination Silure : base Supabase
-- Principe : un seul « carnet » partagé par l'équipe (Jean-Christophe, Quentin),
-- stocké comme un document JSON versionné ; le site WordPress dépose ses demandes
-- et ventes dans une boîte aux lettres que le CRM relève à l'ouverture.
-- Sécurité : RLS partout ; seuls les membres listés lisent/écrivent ; le site ne peut
-- QUE déposer des événements, via une fonction protégée par un secret (jamais la clé service_role).

create extension if not exists pgcrypto with schema extensions;

-- 1. Membres autorisés (ajoutés à la main : un compte Auth seul ne suffit pas)
create table if not exists public.membres (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nom text not null default '',
  cree_le timestamptz not null default now()
);
alter table public.membres enable row level security;

create or replace function public.est_membre()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membres where user_id = auth.uid());
$$;
revoke all on function public.est_membre() from public, anon;
grant execute on function public.est_membre() to authenticated;

drop policy if exists "membres: se voir" on public.membres;
create policy "membres: se voir" on public.membres for select to authenticated using (public.est_membre());

-- 2. Le carnet (état complet du CRM), une seule ligne, versionnée
create table if not exists public.carnet (
  id smallint primary key default 1 check (id = 1),
  donnees jsonb not null,
  version bigint not null default 1,
  maj_le timestamptz not null default now(),
  maj_par uuid references auth.users (id)
);
alter table public.carnet enable row level security;
drop policy if exists "carnet: lire" on public.carnet;
create policy "carnet: lire" on public.carnet for select to authenticated using (public.est_membre());
-- Pas de politique d'écriture directe : on passe par enregistrer_carnet() (contrôle de version).

-- Enregistre si personne n'a écrit entre-temps ; sinon renvoie -1 (conflit).
-- p_version = 0 : première écriture (carnet vide).
create or replace function public.enregistrer_carnet(p_donnees jsonb, p_version bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.est_membre() then raise exception 'non autorisé' using errcode = '42501'; end if;
  if p_donnees is null or jsonb_typeof(p_donnees) <> 'object' then raise exception 'donnees invalides'; end if;
  if p_version = 0 then
    insert into public.carnet (id, donnees, version, maj_par) values (1, p_donnees, 1, auth.uid())
    on conflict (id) do nothing returning version into v;
    return coalesce(v, -1);
  end if;
  update public.carnet set donnees = p_donnees, version = version + 1, maj_le = now(), maj_par = auth.uid()
   where id = 1 and version = p_version returning version into v;
  return coalesce(v, -1);
end $$;
revoke all on function public.enregistrer_carnet(jsonb, bigint) from public, anon;
grant execute on function public.enregistrer_carnet(jsonb, bigint) to authenticated;

-- Écrase sans contrôle (choix « garder cet appareil » après un conflit)
create or replace function public.forcer_carnet(p_donnees jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.est_membre() then raise exception 'non autorisé' using errcode = '42501'; end if;
  insert into public.carnet (id, donnees, version, maj_par) values (1, p_donnees, 1, auth.uid())
  on conflict (id) do update set donnees = excluded.donnees, version = public.carnet.version + 1, maj_le = now(), maj_par = auth.uid()
  returning version into v;
  return v;
end $$;
revoke all on function public.forcer_carnet(jsonb) from public, anon;
grant execute on function public.forcer_carnet(jsonb) to authenticated;

-- 3. Boîte aux lettres du site (demandes, bons, paiements) au format crm-import v1
create table if not exists public.evenements_site (
  id text primary key,                       -- demande-224, bon-DS-XXXX-XXXX, paiement-12
  type text not null check (type in ('demande', 'bon', 'paiement')),
  donnees jsonb not null,
  recu_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  traite_le timestamptz
);
create index if not exists evenements_site_a_traiter on public.evenements_site (recu_le) where traite_le is null;
alter table public.evenements_site enable row level security;
drop policy if exists "evenements: lire" on public.evenements_site;
create policy "evenements: lire" on public.evenements_site for select to authenticated using (public.est_membre());
drop policy if exists "evenements: marquer traite" on public.evenements_site;
create policy "evenements: marquer traite" on public.evenements_site for update to authenticated using (public.est_membre()) with check (public.est_membre());

-- Secret du site (haché), table sans aucune politique : illisible par l'API
create table if not exists public.secret_site (
  id smallint primary key default 1 check (id = 1),
  empreinte text not null
);
alter table public.secret_site enable row level security;

-- Dépôt par le site : appelée avec la clé publique (anon) + le secret du site.
-- Un événement modifié (ex. bon passé « utilisé ») est remis « à traiter ».
create or replace function public.deposer_evenements(p_secret text, p_evenements jsonb)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare e jsonb; n integer := 0; h text;
begin
  select empreinte into h from public.secret_site where id = 1;
  if h is null or p_secret is null or length(p_secret) < 32 or crypt(p_secret, h) <> h then
    raise exception 'secret invalide' using errcode = '42501';
  end if;
  if jsonb_typeof(p_evenements) <> 'array' or jsonb_array_length(p_evenements) > 500 then
    raise exception 'lot invalide';
  end if;
  for e in select * from jsonb_array_elements(p_evenements) loop
    if (e->>'type') not in ('demande', 'bon', 'paiement') or coalesce(e->'donnees'->>'id', '') = '' then continue; end if;
    insert into public.evenements_site as t (id, type, donnees)
    values (left(e->'donnees'->>'id', 120), e->>'type', e->'donnees')
    on conflict (id) do update set donnees = excluded.donnees, maj_le = now(), traite_le = null
      where t.donnees is distinct from excluded.donnees;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.deposer_evenements(text, jsonb) from public;
grant execute on function public.deposer_evenements(text, jsonb) to anon, authenticated;

-- Définir le secret du site (à lancer une fois dans l'éditeur SQL, puis effacer la requête) :
-- insert into public.secret_site (id, empreinte) values (1, extensions.crypt('LE_SECRET', extensions.gen_salt('bf')))
--   on conflict (id) do update set empreinte = excluded.empreinte;

-- 4. Droits API explicites (le projet n'accorde rien automatiquement aux nouvelles tables)
revoke all on public.membres, public.carnet, public.evenements_site, public.secret_site from anon, authenticated;
grant select on public.membres to authenticated;
grant select on public.carnet to authenticated;
grant select on public.evenements_site to authenticated;
grant update (traite_le) on public.evenements_site to authenticated;
