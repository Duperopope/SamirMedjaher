"""Render the static catalogue and French presentations. Media import is explicit."""
from pathlib import Path
import argparse
import html
import json
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / 'scripts/application-copy.json').read_text())
BASE = 'https://duperopope.github.io/SamirMedjaher/'
def esc(s): return html.escape(s, quote=True)
def demo(app): return app.get('url', 'https://github.com/Duperopope/' + app.get('repo', '')) + '#demo'
def release(app): return 'https://github.com/Duperopope/' + app['repo'] + '/releases/latest'
def transcript(vtt):
    chunks = re.split(r'\n\s*\n', vtt.strip().replace('\r\n', '\n'))
    result, sentence = [], []
    for chunk in chunks:
        lines = chunk.splitlines()
        for i, line in enumerate(lines):
            if '-->' in line:
                words = ' '.join(lines[i+1:]).strip()
                words = html.unescape(re.sub(r'<[^>]+>', '', words))
                if words:
                    sentence.append(words)
                    if re.search(r'[.!?…][»”\"]?$', words):
                        result.append('<p>' + esc(' '.join(sentence)) + '</p>')
                        sentence = []
                break
    if sentence: result.append('<p>' + esc(' '.join(sentence)) + '</p>')
    if not result: raise ValueError('Missing VTT transcript')
    return '\n'.join(result)

def card(app, lang):
    t=app[lang]; download='url' not in app; name=esc(app['name']); fr=lang=='fr'
    brand=f'<img src="assets/{app["icon"]}" width="64" height="64" alt="">' if app.get('icon') else f'<span class="app-monogram" aria-hidden="true">{app["mark"]}</span>'
    main_url=release(app) if download else app['url']
    main_label=('Télécharger ' if fr else 'Download ') + name if download else ('Ouvrir ' if fr else 'Open ') + name
    if app['id']=='artisans-comores': main_label='Ouvrir la maquette' if fr else 'Open the demo'
    actions=f'<a class="button primary" href="{main_url}">{main_label} <span aria-hidden="true">↗</span></a>'
    actions+=f'<a class="demo-link" href="{demo(app)}">{esc(t["trial"])}</a>'
    video_label=('Présentation de '+name+' en vidéo') if fr else (name+' video · in French')
    actions+=f'<a class="presentation-link" href="presentation-{app["id"]}.html">{video_label}</a>'
    if app.get('install'): actions+=f'<a href="{app["url"]}#installer">'+('Installer sur mon appareil' if fr else 'Install on my device')+'</a>'
    if app['id']=='colispret': actions+='<a href="https://github.com/Duperopope/colispret/releases">'+('APK pour Android' if fr else 'Android APK')+'</a>'
    note=f'<p class="app-note">{esc(t["note"])}</p>' if t.get('note') else ''
    req=f'<p class="app-requirements"><strong>{"À prévoir" if fr else "What you need"}</strong> — {esc(t["requirements"])}</p>' if download else ''
    return f'''<article class="app-item" id="{app['id']}">
  <div class="app-brand">{brand}<h3>{name}</h3><span>{'Gratuit' if fr else 'Free'}</span></div>
  <div class="app-description"><p class="app-kicker">{esc(t['audience'])}</p><h4>{esc(t['title'])}</h4><p>{esc(t['text'])}</p><p class="try-task">{esc(t['example'])}</p>{req}{note}</div>
  <div class="app-actions">{actions}</div>
</article>'''

def render_catalogue(lang):
    file='applications.html' if lang=='fr' else 'apps.html'; fr=lang=='fr'
    old=(ROOT/file).read_text(); start=old[:old.index('<main ')]; end=old[old.index('<footer '):]
    description=('Des outils gratuits pour préparer un trajet, imprimer une étiquette ou relire un projet. Exemples guidés, vidéos et téléchargements.' if fr else 'Free tools to plan a journey, print a label or review a project. Guided examples, French videos and downloads.')
    start=re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]*(">)',lambda m:m[1]+esc(description)+m[2],start)
    title='Un trajet, un envoi,<br><em>un projet à préparer.</em>' if fr else 'A journey, a parcel,<br><em>a project to prepare.</em>'
    intro=('Choisissez ce que vous voulez faire. Regardez la présentation, essayez un exemple ou ouvrez directement l’outil : vous gardez la main sur vos données.' if fr else 'Choose what you need to do. Watch a French presentation, try an example or open the tool directly. You stay in control of your data.')
    web='À utiliser dans le navigateur' if fr else 'Use in your browser'; dl='À télécharger sur votre ordinateur' if fr else 'Download to your computer'
    install_old=re.search(r'<section id="install".*?</section>',old,re.S).group()
    main=f'''<main id="profil" class="apps-main wrap">
<div class="apps-heading"><p class="label">Samir Medjaher · {'Applications gratuites' if fr else 'Free apps'}</p><h1>{title}</h1><p>{intro}</p><a class="text-link" href="#install">{'Comment les installer' if fr else 'How to install'} ↓</a></div>
<section aria-labelledby="browser-title"><h2 id="browser-title" class="catalogue-title">{web}</h2><div class="app-list">{''.join(card(a,lang) for a in DATA[:6])}</div></section>
<section class="download-guides" aria-labelledby="guides-title"><h2 id="guides-title">{dl}</h2><p>{'Trois usages plus spécialisés. Chaque fiche précise ce qu’il faut pour démarrer, le résultat de l’essai et où télécharger le logiciel.' if fr else 'Three more specialised tasks. Each entry explains what you need, what the trial produces and where to download the software.'}</p><div class="app-list download-list">{''.join(card(a,lang) for a in DATA[6:])}</div></section>
{install_old}<a class="text-link" href="{'projets.html' if fr else 'projects.html'}">{'Voir tous mes projets' if fr else 'See all my projects'} →</a></main>'''
    (ROOT/file).write_text(start+main+end)


def presentation(app):
    t=app['fr']; slug=app['id']; name=esc(app['name']); file=f'presentation-{slug}.html'; root=ROOT/'assets/presentations'; ready=all((root/f'{slug}.{ext}').is_file() for ext in ('mp4','jpg','vtt'))
    catalogue=(ROOT/'applications.html').read_text(); header=catalogue[catalogue.index('<header '):catalogue.index('<main ')]; footer=catalogue[catalogue.index('<footer '):]
    content=f'<p class="media-pending">La présentation vidéo est en préparation. Vous pouvez déjà essayer l’exemple avec le lien ci-dessous.</p>'
    if ready:
        content=f'''<details id="video" class="video-panel"><summary>Lire la vidéo de {name} <span>Voix de synthèse en français · Sous-titres disponibles</span></summary>
<video controls preload="none" playsinline poster="assets/presentations/{slug}.jpg" aria-label="Présentation de {name}" aria-describedby="video-help">
<source src="assets/presentations/{slug}.mp4" type="video/mp4">
<track kind="captions" src="assets/presentations/{slug}.vtt" srclang="fr" label="Français" default>
Votre navigateur ne lit pas cette vidéo. <a href="assets/presentations/{slug}.mp4">Télécharger la vidéo MP4</a>.
</video><p id="video-help">Les commandes permettent de lire, mettre en pause, régler le volume et afficher les sous-titres. Pour refermer le lecteur, utilisez son titre ou la touche Échap.</p></details>
<section id="transcription" class="transcript" aria-labelledby="transcript-title"><h2 id="transcript-title">La présentation, en texte</h2>{transcript((root/f'{slug}.vtt').read_text(encoding='utf-8-sig'))}</section>'''
    page=f'''<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#0b2427">
<title>{name} : présentation en français | Samir Medjaher</title><meta name="description" content="{esc(t['text'])}"><link rel="canonical" href="{BASE+file}">
<meta property="og:title" content="{name} : {esc(t['title'])}"><meta property="og:description" content="{esc(t['example'])}"><meta property="og:type" content="website"><meta property="og:url" content="{BASE+file}"><meta property="og:image" content="{BASE+'assets/presentations/'+slug+'.jpg' if ready else BASE+'assets/apps-share.png'}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="portfolio.css?v=3"><link rel="stylesheet" href="profiles.css?v=3"><link rel="stylesheet" href="presentations.css"><script defer src="presentations.js"></script></head>
<body id="top"><a class="skip" href="#presentation">Aller au contenu</a>{header}
<main id="presentation" class="presentation-main wrap"><a class="text-link" href="applications.html#{slug}">← Retour aux applications</a><p class="label">{name} · Présentation en français</p><h1>{esc(t['title'])}</h1><p class="presentation-intro">{esc(t['text'])}</p>{content}
<div id="essayer" class="presentation-next"><h2>À vous d’essayer</h2><p>{esc(t['example'])}</p><a class="button primary" href="{demo(app)}">{esc(t['trial'])} <span aria-hidden="true">↗</span></a></div>
<div class="presentation-links"><a class="text-link" href="{BASE+file}#presentation">Lien permanent vers cette présentation</a><a class="text-link" href="apps.html#{slug}" lang="en">Back to the English catalogue</a></div></main>{footer}'''
    (ROOT/file).write_text('\n'.join(line.rstrip() for line in page.splitlines())+'\n')
    return [file]+([f'assets/presentations/{slug}.{ext}' for ext in ('mp4','jpg','vtt')] if ready else [])


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--media-dir',type=Path);args=parser.parse_args()
    if args.media_dir:
        sources=[args.media_dir/f'{a["id"]}.{ext}' for a in DATA for ext in ('mp4','jpg','vtt')]
        if any(not p.is_file() for p in sources): raise ValueError('All nine new narrated videos, posters and captions must be present')
        for app in DATA: transcript((args.media_dir/f'{app["id"]}.vtt').read_text(encoding='utf-8-sig'))
        target=ROOT/'assets/presentations';target.mkdir(parents=True,exist_ok=True)
        for source in sources: shutil.copyfile(source,target/source.name)
    for lang in ('fr','en'): render_catalogue(lang)
    manifest=ROOT/'scripts/public-files.txt';files=manifest.read_text().splitlines();extra=['presentations.css','presentations.js']
    for app in DATA: extra+=presentation(app)
    manifest.write_text('\n'.join(dict.fromkeys(files+extra))+'\n')
if __name__=='__main__': main()
