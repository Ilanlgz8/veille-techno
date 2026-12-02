# VEILLE//TECH

Site perso de veille techno : agrège des flux RSS (Web, IA, Mobile, Sécurité, Général), mis à jour automatiquement toutes les 2 h. **0 €, aucun serveur.**

- **Récupération** : `scripts/fetch-feeds.mjs` lit `sources.json` et écrit `public/data/feed.json`
- **Automatisation** : GitHub Action (`.github/workflows/fetch-feeds.yml`) toutes les 2 h, commit seulement s'il y a du nouveau
- **Front** : React + Vite, hébergé sur Vercel (redéployé à chaque commit)
- **Perso** : lu / non lu, favoris, période, mise en page → stockés dans le navigateur (`localStorage`)

## Lancer en local

```bash
npm install
npm run fetch   # récupère les vrais articles (remplace les données de démo)
npm run dev     # http://localhost:5173
```

## Mettre en ligne

```bash
git init && git add . && git commit -m "init veille techno"
gh repo create veille-techno --public --source=. --push
```

1. **Dépôt public** → minutes GitHub Actions illimitées.
2. Sur GitHub : **Actions → Mise à jour de la veille → Run workflow** pour un premier passage immédiat.
3. Sur Vercel : **Add New → Project → importer le dépôt**. Vite est détecté automatiquement, rien à configurer.

Ensuite, chaque commit de l'Action redéploie le site avec les nouveaux articles.

## Traduction en français

Les articles des sources anglaises (`"lang": "en"` dans `sources.json`) sont traduits automatiquement, une seule fois chacun. Le bouton **FR / VO** du site permet de basculer entre la traduction et la version originale.

- **Par défaut : Google Traduction gratuit, sans compte ni clé.** Service non officiel : s'il est indisponible ou limite les requêtes, les articles restent en VO et sont retraduits au passage suivant.
- **Option : DeepL** (meilleure qualité, 500 000 caractères / mois gratuits). Crée un compte DeepL API Free, puis sur GitHub : **Settings → Secrets and variables → Actions → New repository secret** → Name `DEEPL_API_KEY`, Secret = ta clé (finit par `:fx`). Le script l'utilise automatiquement à la place de Google.

## Ajouter / retirer une source

Édite `sources.json` :

```json
{ "id": "monblog", "name": "Mon Blog", "category": "web", "url": "https://exemple.com/feed.xml", "site": "https://exemple.com" }
```

Catégories possibles : `web`, `ia`, `mobile`, `securite`, `general`.
Un flux en panne n'empêche pas les autres : il apparaît en rouge (« off ») dans la liste des sources, et le log de l'Action indique l'erreur.

## Onglet « Alertes » (mes alertes Google)

Onglet séparé du reste du site : il affiche les articles de mes alertes Google, rangés par axe.

- **Récupération** : `scripts/fetch-alerts.mjs` → `public/data/alerts.json` (fichier à part, le flux principal n'est pas touché)
- **Automatisation** : `.github/workflows/fetch-alerts.yml`, toutes les 2 h (décalée de 30 min par rapport à la veille principale)
- **Front** : `src/Alertes.jsx` + `src/alertes.css` (état « lu » séparé : `vt:alertes:read`)

Les adresses RSS des alertes ne sont **jamais dans le dépôt** (il est public) :

- **Sur GitHub** : **Settings → Secrets and variables → Actions → New repository secret** → Name `ALERT_FEEDS`, Secret = le contenu de `alerts.local.json`
- **En local** : fichier `alerts.local.json` (ignoré par git), puis `npm run fetch:alerts`

Format :

```json
[{ "id": "ia", "name": "IA", "url": "https://www.google.com/alerts/feeds/…" }]
```

Ajouter un axe : crée l'alerte sur Google Alertes avec **Envoyer à → Flux RSS**, ajoute une ligne dans `alerts.local.json`, puis remets à jour le secret `ALERT_FEEDS`. La couleur de chaque axe se règle dans `AXE_COLORS` (`src/Alertes.jsx`).

## Raccourcis

- `/` : rechercher
- `Échap` : effacer la recherche

## Limites à connaître

- Les favoris et le statut « lu » sont propres à chaque navigateur (pas de synchro PC ↔ téléphone).
- Les cron GitHub peuvent avoir quelques minutes de retard.
- GitHub désactive les cron d'un dépôt public inactif depuis 60 jours ; les commits automatiques de l'Action le gardent actif.
