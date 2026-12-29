# Gestion quincaillerie

Application web de stock, ventes et crédits clients pour une quincaillerie. Elle fonctionne sans connexion et n'a besoin d'aucun serveur.

## Essayer sur l'ordinateur

Double-cliquez sur `index.html`, puis choisissez « Charger l'exemple ».

## Mettre en ligne avec GitHub Pages

1. Envoyez ces fichiers à la racine d'un dépôt GitHub public.
2. Dans le dépôt : Settings, puis Pages, puis Deploy from a branch, branche `main`, dossier `/ (root)`.
3. L'adresse sera `https://VOTRE-COMPTE.github.io/NOM-DU-DEPOT/`.

Sur iPhone : ouvrez l'adresse dans Safari, puis Partager, puis « Sur l'écran d'accueil ». Installez l'application **avant** de saisir des données : l'application installée et Safari ne partagent pas leurs données.

## Quand le prix d'achat change

Dans la fiche du produit, « Entrée de stock » demande le prix payé. L'application compare avec le dernier achat, propose un prix de vente qui garde la même marge et enregistre l'historique. Le bénéfice est calculé avec le coût moyen du stock ; les anciennes ventes ne changent pas.

## Importer des produits depuis Excel

Stock, puis « Importer Excel ». Formats acceptés : `.xlsx` et CSV. Le nom et le prix de détail sont obligatoires. Un modèle à remplir se télécharge depuis cet écran (`modele-produits.xlsx`). L'import ne change jamais le stock d'un produit déjà enregistré.

## À savoir

- Les données restent sur un seul appareil et ne sont pas synchronisées.
- Il faut sauvegarder souvent (Réglages, Sauvegarder). Un appareil perdu ou un navigateur vidé efface tout.
- Le mode vendeur cache des informations, mais ce n'est pas un compte sécurisé.
- Un retour partiel n'est pas prévu : annulez la vente, puis refaites-la avec les bons articles.
- Le bénéfice ne tient pas compte des dépenses (loyer, salaires, transport).

## Code du gérant oublié

Sur ordinateur, ouvrez la console du navigateur sur la page de l'application, collez ceci, puis rechargez :

```js
const r = D => { const t = D.transaction('reglages', 'readwrite').objectStore('reglages'); t.get('boutique').onsuccess = e => t.put({ ...e.target.result, code: '' }); };
indexedDB.open('gestion-quincaillerie').onsuccess = e => r(e.target.result);
```

## Fichiers

| Fichier | Rôle |
|---|---|
| `logique.js` | Calculs : unités, coût moyen, soldes, bilan |
| `import.js` | Lecture des fichiers Excel et CSV |
| `stockage.js` | Enregistrement sur l'appareil (IndexedDB) |
| `app.js` | Écrans et actions |
| `exemple.js` | Données de démonstration inventées |
| `sw.js` | Fonctionnement sans connexion |

Police : Barlow, licence dans `polices/LICENCE.txt`.
