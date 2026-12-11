# Vols pas chers France → La Réunion

Site statique (même principe que le site Cameroun) qui liste les meilleurs prix de vols depuis la France vers **Saint-Denis (RUN)** et **Saint-Pierre (ZSE)**, jusqu'à **18 mois à l'avance**, classés par prix, avec :

- un choix simple : ville de départ + mois (chaque mois affiche son prix le plus bas) ;
- des options cachées derrière « Plus de choix » : aller-retour / aller simple, séjour, escales, prix max ;
- une appli installable sur Android (PWA) ;
- des données rafraîchies **toutes les 4 heures** par GitHub Actions, puis déployées sur GitHub Pages.

## Mise en route

1. Récupère ton **API token** Travelpayouts (Profil → API token).
2. `Settings → Secrets and variables → Actions` : ajoute `TRAVELPAYOUTS_TOKEN` (et `TRAVELPAYOUTS_MARKER`, optionnel).
3. `Settings → Pages → Source : GitHub Actions`.
4. Lance le workflow une première fois (`Actions → Run workflow`). Ensuite il tourne toutes les 4 h.

## Développement local

```powershell
node scripts/make-demo.mjs      # données FICTIVES (bandeau d'avertissement affiché)
node scripts/serve.mjs          # http://localhost:8080
```

## Personnaliser

`scripts/config.mjs` : villes de départ, destinations, horizon (`MONTHS_AHEAD`), noms de compagnies.

## À savoir

Les prix sont des **prix en cache** (recherches récentes d'utilisateurs Aviasales), pas des tarifs temps réel : certaines dates lointaines peuvent avoir peu d'offres. Toujours revérifier via le bouton « Voir ce vol ».

## Pourquoi ces fonctionnalités
Version « La Réunion » du site de vols (même base que `cameroun-bons-plans`), pensée pour un voyage en amoureux : peu de choix, vite lisibles.
- **Villes de départ + mois, prix le plus bas par mois** : l'essentiel d'abord ; les options (aller simple, séjour, escales, prix max) sont cachées derrière « Plus de choix ».
- **Filtres dates/prix/compagnie et boutons de réservation (Google Flights, Aviasales, Skyscanner, Kayak)** : comparer sans retaper la recherche ; le bouton principal ouvre le vol exact.
- **Prix indicatifs (cache Aviasales)** + bouton « prix actuel » : transparence sur la fraîcheur des prix.
- **Logo drapeau réunionnais + avion** : identité propre au site, distincte du site Cameroun.
- **PWA Android, refresh toutes les 4 h par GitHub Actions** : utilisable au quotidien sur téléphone, sans serveur.
