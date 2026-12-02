# AMAÏ COSMETICS

- Boutique : `index.html` (site public).
- Boutique : https://www.amaicosmetics.com (amaicosmetics.com redirige vers www)
- Gestionnaire : https://gestionnaire.amaicosmetics.com (et https://www.amaicosmetics.com/gestionnaire) — protégé par le code `ADMIN_CODE` (variable d'environnement Vercel), vérifié côté serveur.
- `api/` : fonctions Vercel — `gestionnaire` (connexion), `data` (catalogue partagé), `photo` (photos ajoutées), `reglages` (réglages privés).
- Stockage : Vercel Blob (variable `BLOB_READ_WRITE_TOKEN`). Aucune base Supabase n'est utilisée.
- `photos/` : photos publiques des produits d'origine (utilisées dans les e-mails de commande).

Variables d'environnement requises : `ADMIN_CODE`, `SESSION_SECRET`, `BLOB_READ_WRITE_TOKEN`.
