# Catalogue et présentations

Les textes FR/EN sont dans `application-copy.json`. Les neuf pages de présentation sont françaises ; les liens du catalogue anglais l’indiquent. Aucun service vidéo externe ni suivi n’est utilisé.

Après validation des **nouveaux** médias sonores, importer les neuf lots MP4/JPG/VTT en une fois :

```sh
python scripts/build_application_pages.py --media-dir ../voix/release/Videos
```

La commande exige les 27 fichiers, extrait une transcription HTML des sous-titres VTT, copie les médias dans `assets/presentations/` et complète la liste des fichiers publics. Les transcriptions ne dépendent pas de JavaScript. Ne pas importer d’anciennes vidéos muettes. Sans argument, la commande régénère les pages à partir des médias déjà intégrés ; en leur absence, elle produit une page d’attente qui ne doit pas être publiée.

Démarrer un serveur local puis exécuter avec Playwright et axe-core dans le chemin Node :

```sh
python -m http.server 38487 --bind 127.0.0.1
NODE_PATH=../fimo/node_modules node tests/apps.cjs http://127.0.0.1:38487/
NODE_PATH=../fimo/node_modules node tests/presentations.cjs http://127.0.0.1:38487/
```

Les tests de présentation refusent les pages d’attente. Ils vérifient les neuf lecteurs sur mobile et ordinateur, les sous-titres et transcriptions, l’absence de requête MP4 avant lecture, l’ouverture au clavier, la lecture réelle, la pause à la fermeture par Échap, l’absence d’appel externe et les règles axe. Ils vérifient aussi les neuf transcriptions et ouvertures/fermetures sans JavaScript.

La CI exécute ces contrôles sur Chromium en complément des trois navigateurs habituels. Le lecteur natif fonctionne sans JavaScript ; avec JavaScript, fermer le panneau arrête aussi la lecture et Échap ramène le focus au titre du lecteur.

Pour rafraîchir uniquement les images de partage du catalogue, utiliser `GENERATE_SHARE=1` avec `tests/apps.cjs` sur le serveur local. Ne jamais activer cette option lors d’une vérification du site public.
