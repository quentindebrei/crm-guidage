"""Assemble le CRM en un seul fichier index.html (polices, logo et images intégrés) pour GitHub Pages.
Configuration en ligne : config.json (url et clé publique Supabase), jamais de clé secrète ici."""
import base64, json, pathlib, re
ici = pathlib.Path(__file__).parent
b64 = lambda p, t: f"data:{t};base64," + base64.b64encode((ici / 'assets' / p).read_bytes()).decode()
html = (ici / 'index.html').read_text()
fonts = '\n'.join(f"@font-face{{font-family:'Poppins';font-style:normal;font-weight:{w};font-display:swap;src:url({b64(f'poppins-latin-{w}-normal.woff2','font/woff2')}) format('woff2')}}" for w in (300, 400, 500, 600, 700, 800))
js = '\n'.join(p.read_text() for p in sorted((ici / 'js').glob('*.js')))
icones = dict(re.findall(r"^\s+'?([a-z-]+)'?: '(<.*?)',?$", (ici / 'js' / '01-base.js').read_text(), re.M))
html = re.sub(r'__I_([a-z]+)__', lambda m: f'<svg class="i" viewBox="0 0 24 24" aria-hidden="true">{icones[m.group(1)]}</svg>', html)
js = js.replace('__SILURE__', b64('silure.webp', 'image/webp'))
js = js.replace('__LOGO_CARNASSIER__', b64('logo-carnassier.webp', 'image/webp')).replace("'__LOGO__'", repr(b64('logo.webp', 'image/webp')))
conf_f = ici.parent / 'config.json'
conf = json.loads(conf_f.read_text()) if conf_f.exists() else {}
nuage = ''
if conf.get('url') and conf.get('cle'):
    assert not conf['cle'].startswith('sb_secret') and 'service_role' not in conf['cle'], 'clé secrète interdite dans le site public'
    nuage = ('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js" '
             'integrity="__SRI__" crossorigin="anonymous"></script>\n'
             f'<script>window.DS_NUAGE={json.dumps({"url": conf["url"], "cle": conf["cle"]})};</script>')
    sri = conf.get('sri_supabase', '')
    nuage = nuage.replace(' integrity="__SRI__"', f' integrity="{sri}"' if sri else '')
html = (html.replace('__FONTS__', fonts).replace('__CSS__', (ici / 'style.css').read_text())
        .replace('__LOGO__', b64('logo.webp', 'image/webp')).replace('__NUAGE__', nuage).replace('__JS__', "(() => {\n" + js + "\n})();"))
sortie = ici.parent / 'index.html'
sortie.write_text(html)
print(sortie, round(len(html) / 1024), 'Ko', '(en ligne)' if nuage else '(local)')
