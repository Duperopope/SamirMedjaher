# Samir Medjaher

[CV français](https://duperopope.github.io/SamirMedjaher/) · [English CV](https://duperopope.github.io/SamirMedjaher/en.html) · [Projets](https://duperopope.github.io/SamirMedjaher/projets.html) · [Atelier interactif](https://duperopope.github.io/SamirMedjaher/interactif.html) · [Contact](https://duperopope.github.io/SamirMedjaher/contact.html)

Je travaille sur le support informatique, les réseaux et le développement web à Lyon. Ce dépôt contient mon site public, les CV imprimables et les contrôles de publication.

## Modifier le site

Les accueils `index.html` et `en.html` et les galeries `projets.html` et `projects.html` restent consultables sans JavaScript. Modifier les deux langues ensemble. Conserver les identifiants des projets pour les liens partagés. Les filtres sont dans `portfolio.js`. Les fiches métier sont dans `support-it.html` et `transport.html`. Le jeu et les expériences interactives sont regroupés dans `interactif.html`.

## Préparer une publication

Ajouter chaque nouveau fichier destiné au site à `scripts/public-files.txt`. Ne jamais ajouter au dépôt des coordonnées personnelles, secrets, documents individuels de candidature, notes ou exports de travail. Avant toute mise en ligne, contrôler aussi le contenu du commit avec `git diff --cached`. Le site et le dépôt sont publics. La vérification des coordonnées couvre les fichiers texte et PDF à la racine, dans `assets/` et dans la liste de publication. Les nouveaux PDF sont ignorés par défaut. Le contrôle automatique ne remplace pas la relecture du contenu et des images avant envoi.

Dans une copie propre, avec Python 3.12 et Node 22, lancer les commandes suivantes. Le dossier de sortie `_site` doit être absent pour garantir une préparation sans anciens fichiers.

```sh
python -m pip install pymupdf==1.26.4
npm install --no-save --no-package-lock playwright@1.63.0 axe-core@4.14.1
npx playwright install chromium firefox webkit
python -m unittest discover -s scripts -p 'test_*.py'
python scripts/redact_public_contacts.py --check
python scripts/package_site.py
python tests/links.py _site
python -m http.server 8734 --bind 127.0.0.1 --directory _site
```

Dans un autre terminal, vérifier le rendu des deux langues, les liens, le formulaire, les documents et la navigation au clavier.

```sh
for engine in chromium firefox webkit; do
  ENGINE="$engine" node tests/browser.cjs http://127.0.0.1:8734/ || exit 1
done
```

Les scénarios de navigateur bloquent les services externes et simulent les réponses du formulaire. Ils ne créent aucun message et ne valident pas la réception réelle. Les contrôles axe sur Chromium complètent l'inspection manuelle. Pour vérifier le site déployé, remplacer l’adresse locale par l’URL publique.

## Générer les CV

Modifier la maquette `cv-print.html` puis lancer `node scripts/generate-cvs.cjs`. Inspecter les quatre variantes A4, y compris les liens de contact. L’ancienne adresse du CV transport est maintenue comme copie du PDF actuel. Le script de confidentialité sans `--check` peut nettoyer les PDF en place. Effectuer l'audit avant tout commit.

## Distribution

GitHub Actions construit uniquement la liste approuvée. Le déploiement depuis `main` nécessite les contrôles Chromium, Firefox et WebKit. Une demande de fusion exécute les contrôles sans déployer. En cas d’échec, consulter la première étape signalée, corriger la cause et relancer les mêmes vérifications.
