# Un mois à La Réunion — vols pas chers

Site statique centré sur **un seul voyage** : environ **30 jours sur place en juillet-août**, depuis la France vers **Saint-Denis (RUN)** ou **Saint-Pierre (ZSE)**. L'été visé est choisi tout seul (le prochain été qui n'a pas commencé).

- **Le meilleur plan trouvé** en haut de page, avec le prix par personne et le total pour le nombre de voyageurs (2 par défaut).
- **Calendrier des prix** : pour chaque jour de départ, le prix le plus bas pour la durée choisie (vert = moins cher). Un appui sur un jour filtre la liste.
- **Aller-retour** ou **2 allers simples combinés** (un billet pour l'aller, un autre pour le retour, parfois moins cher en plein été).
- **Prix du jour sur 12 sites pour n'importe quel jour** : toucher un jour du calendrier (même sans prix repéré) règle la recherche, en haut de page, sur ces dates, retour à 30 jours (réglable).
- **Comparaison sur 12 sites** pour chaque option, mêmes dates et même nombre de voyageurs : Google Flights, Skyscanner, Kayak, Momondo, Aviasales, Opodo, eDreams, Expedia, plus Air Austral, Corsair, French Bee et Air France (dates à ressaisir sur ces 4).
- Réglages toujours visibles : ville de départ, voyageurs, durée (30 j pile / ≈ 30 j / souple), période (juillet-août ou élargie de mi-juin à fin septembre), arrivée, vols directs.
- **Budget indicatif** pour juillet et août (moyennes Kayak relevées à la main, `REFERENCE_PRICES` dans `scripts/config.mjs`), affiché même quand aucun prix n'est repéré.
- Données rafraîchies **toutes les 4 heures** par GitHub Actions, puis déployées sur GitHub Pages.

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

`scripts/config.mjs` : villes de départ, destinations, durée visée (`TRIP_NIGHTS`) et fenêtre de dates (`tripWindow`).

## Sources de prix

Le collecteur (`scripts/fetch-deals.mjs`) croise 4 sources de l'API Travelpayouts/Aviasales, uniquement sur la fenêtre de l'été :

1. `v3/prices_for_dates` aller-retour, mois de départ × mois de retour, avec et sans le marché « fr » ;
2. `v3/prices_for_dates` allers simples dans les deux sens (pour les combinaisons) ;
3. `v1/prices/calendar` : séjour de 30 jours pile, prix par jour de départ ;
4. `v2/prices/latest` : derniers prix trouvés.

Le journal du workflow affiche le nombre d'offres brutes et gardées par source. Ce sont des **prix en cache** (recherches récentes d'utilisateurs Aviasales), pas des tarifs en direct : toujours revérifier sur le site de réservation.

## Pourquoi ces choix
- **Un seul voyage (≈ 30 j, juillet-août)** : c'est le voyage voulu ; tout le reste a été retiré pour aller droit au but.
- **Calendrier des prix** : en été, le jour de départ change le prix de plusieurs centaines d'euros ; le voir d'un coup d'œil vaut mieux qu'une liste.
- **2 allers simples** : en haute saison, combiner deux compagnies (ex. aller Corsair, retour French Bee) peut être moins cher ; l'avertissement rappelle le risque de deux billets séparés.
- **12 sites** : le cache Aviasales ne voit pas tout ; chaque option s'ouvre en un geste sur les autres comparateurs et chez les compagnies qui desservent La Réunion en direct.
- **Total pour 2** : voyage en amoureux, le budget réel est le prix × 2.
- **Prix « repérés »** avec leur âge : transparence sur la fraîcheur des prix.
