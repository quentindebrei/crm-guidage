# Relier les sites au CRM (une fois par site)

Le CRM (https://crm.guidage-silure.com) a deux espaces : **Silure** et **Carnassier**.
Chaque site a son propre secret : il ne peut déposer ses demandes et ventes que dans son espace.

## 1. Générer le secret du site (Supabase › SQL Editor)
Remplacer `silure` par `carnassier` pour le second site.

```sql
with s as (select encode(extensions.gen_random_bytes(24), 'hex') as secret),
     i as (insert into public.secret_site (id, empreinte)
           select 'silure', extensions.crypt(secret, extensions.gen_salt('bf')) from s
           on conflict (id) do update set empreinte = excluded.empreinte
           returning 1)
select secret as a_copier_dans_wp_config from s, i;
```

## 2. wp-config.php du site concerné (au-dessus de « That's all, stop editing »)

```php
define('DS_CRM_SUPABASE_URL', 'https://ihtujffbqrqrzvqckoqk.supabase.co');
define('DS_CRM_SUPABASE_CLE', 'sb_publishable_wHIH3P3FPB-jMQ1FxQIUWg_kHtda1CG');
define('DS_CRM_SECRET', 'LA_VALEUR_AFFICHEE');
```

## 3. Extension
Installer l'extension **destination-crm** (0.3.0 ou plus) sur le site et l'activer : elle fonctionne aussi sur
guidage-carnassier.com (même format d'export des demandes).

## 4. Vérifier
WordPress › **CRM** › « Envoyer maintenant » → « ✅ … élément(s) transmis ». Puis, dans le CRM, choisir l'espace et
regarder les demandes arriver (« Reçu du site : … »).

Fermer l'onglet SQL sans enregistrer la requête : le secret n'est écrit nulle part ailleurs que dans wp-config.
