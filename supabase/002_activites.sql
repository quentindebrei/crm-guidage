-- CRM commun guidage-silure / guidage-carnassier : un carnet et une boîte aux lettres PAR ACTIVITÉ.
-- Le carnet existant (id = 1) devient l'activité « silure ». Chaque site a son propre secret de dépôt
-- et ne peut déposer que dans son activité.

-- 1. Carnet : clé = activité
alter table public.carnet drop constraint if exists carnet_id_check;
alter table public.carnet alter column id drop default;
alter table public.carnet alter column id type text using (case when id::text = '1' then 'silure' else id::text end);
alter table public.carnet add constraint carnet_activite_check check (id in ('silure', 'carnassier'));

drop function if exists public.enregistrer_carnet(jsonb, bigint);
drop function if exists public.forcer_carnet(jsonb);

create or replace function public.enregistrer_carnet(p_activite text, p_donnees jsonb, p_version bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.est_membre() then raise exception 'non autorisé' using errcode = '42501'; end if;
  if p_activite not in ('silure', 'carnassier') then raise exception 'activité inconnue'; end if;
  if p_donnees is null or jsonb_typeof(p_donnees) <> 'object' then raise exception 'donnees invalides'; end if;
  if p_version = 0 then
    insert into public.carnet (id, donnees, version, maj_par) values (p_activite, p_donnees, 1, auth.uid())
    on conflict (id) do nothing returning version into v;
    return coalesce(v, -1);
  end if;
  update public.carnet set donnees = p_donnees, version = version + 1, maj_le = now(), maj_par = auth.uid()
   where id = p_activite and version = p_version returning version into v;
  return coalesce(v, -1);
end $$;

create or replace function public.forcer_carnet(p_activite text, p_donnees jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.est_membre() then raise exception 'non autorisé' using errcode = '42501'; end if;
  if p_activite not in ('silure', 'carnassier') then raise exception 'activité inconnue'; end if;
  insert into public.carnet (id, donnees, version, maj_par) values (p_activite, p_donnees, 1, auth.uid())
  on conflict (id) do update set donnees = excluded.donnees, version = public.carnet.version + 1, maj_le = now(), maj_par = auth.uid()
  returning version into v;
  return v;
end $$;
revoke all on function public.enregistrer_carnet(text, jsonb, bigint) from public, anon;
revoke all on function public.forcer_carnet(text, jsonb) from public, anon;
grant execute on function public.enregistrer_carnet(text, jsonb, bigint) to authenticated;
grant execute on function public.forcer_carnet(text, jsonb) to authenticated;

-- 2. Boîte aux lettres : activité dans la clé (les ids « demande-12 » des deux sites peuvent se croiser)
alter table public.evenements_site add column if not exists activite text not null default 'silure';
alter table public.evenements_site drop constraint if exists evenements_site_pkey;
alter table public.evenements_site add primary key (activite, id);
alter table public.evenements_site drop constraint if exists evenements_activite_check;
alter table public.evenements_site add constraint evenements_activite_check check (activite in ('silure', 'carnassier'));

-- 3. Un secret par site
alter table public.secret_site drop constraint if exists secret_site_id_check;
alter table public.secret_site alter column id drop default;
alter table public.secret_site alter column id type text using (case when id::text = '1' then 'silure' else id::text end);
alter table public.secret_site add constraint secret_activite_check check (id in ('silure', 'carnassier'));

-- Le secret désigne le site, donc l'activité : un site ne peut pas écrire chez l'autre.
create or replace function public.deposer_evenements(p_secret text, p_evenements jsonb)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare e jsonb; n integer := 0; act text;
begin
  if p_secret is null or length(p_secret) < 32 then raise exception 'secret invalide' using errcode = '42501'; end if;
  select id into act from public.secret_site where crypt(p_secret, empreinte) = empreinte limit 1;
  if act is null then raise exception 'secret invalide' using errcode = '42501'; end if;
  if jsonb_typeof(p_evenements) <> 'array' or jsonb_array_length(p_evenements) > 500 then raise exception 'lot invalide'; end if;
  for e in select * from jsonb_array_elements(p_evenements) loop
    if (e->>'type') not in ('demande', 'bon', 'paiement') or coalesce(e->'donnees'->>'id', '') = '' then continue; end if;
    insert into public.evenements_site as t (activite, id, type, donnees)
    values (act, left(e->'donnees'->>'id', 120), e->>'type', e->'donnees')
    on conflict (activite, id) do update set donnees = excluded.donnees, maj_le = now(), traite_le = null
      where t.donnees is distinct from excluded.donnees;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.deposer_evenements(text, jsonb) from public;
grant execute on function public.deposer_evenements(text, jsonb) to anon, authenticated;

select id as activite, version from public.carnet;
