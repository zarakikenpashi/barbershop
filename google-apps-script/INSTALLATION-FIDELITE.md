# Installer la carte de fidélité

La carte utilise son propre Google Sheets et son propre script. Ne pas les mélanger avec ceux du jeu.

1. Créer un nouveau Google Sheets, puis ouvrir **Extensions → Apps Script** et y coller `Fidelite.gs`.
2. Exécuter **setupFidelite** et autoriser le script. Il crée les onglets **Clients fidélité**, **Visites** et **Réglages**.
3. **Déployer → Nouveau déploiement → Application Web**, exécutée en tant que propriétaire, accessible à **Tout le monde**.
4. Dans Vercel, mettre l’URL `/exec` dans la variable **LOYALTY_WEBHOOK_URL**, puis redéployer.
5. Dans l’onglet **Réglages**, écrire une ligne par coiffeur : son nom et son code secret, d’au moins 8 caractères. Un premier code « Salon » est déjà créé. Chaque coiffeur ouvre `/fidelite/coiffeur` sur son téléphone et saisit son code une seule fois.
6. Limiter le partage du Google Sheets au patron : il contient les noms, les numéros et les codes.
7. Ouvrir `/fidelite/affiche` **sur l’adresse définitive du site**, coller le **Code du QR imprimé** de l’onglet Réglages, puis imprimer. Si l’adresse change, il faut réimprimer.

## Fonctionnement

- Le client scanne l’affiche une seule fois, donne son nom et son numéro, et reçoit sa carte. Il la garde en favori ou sur l’écran d’accueil.
- Après chaque coupe, il montre le QR code de sa carte. Le coiffeur le scanne depuis `/fidelite/coiffeur`, ou avec l’appareil photo de son téléphone, puis appuie sur **Ajouter la coupe**. La carte du client se met à jour seule.
- Une deuxième coupe le même jour demande une confirmation. Le nom du coiffeur est noté dans l’onglet **Visites**.
- Client sans sa carte ou nouveau téléphone : le coiffeur le cherche par nom ou numéro, puis **Rouvrir sa carte**. Vérifier le numéro avant.
- Tombola à chaque coupe, de la 5e à la 10e.
- À 10 tampons, le coiffeur remet le cadeau (`FULL_CARD_GIFT`, « Coupe offerte ») et une nouvelle carte commence.
- Une chance sur cinq de gagner, avec les mêmes lots que le jeu. Le lot est tiré à la validation de la coupe et affiché après le grattage.
- Les lots gagnés apparaissent quand le coiffeur scanne la carte. Il appuie sur **Remettre**. Un lot ne sert qu’une fois.

Les règles se changent en haut de `Fidelite.gs`. Après chaque modification : **Gérer les déploiements → crayon → Nouvelle version**. Le texte « dès la 5e » de `src/LoyaltyPoster.jsx` est à adapter si la règle change.

Si une photo du QR code circule : changer le **Code du QR imprimé** dans Réglages et réimprimer l’affiche. L’ancien QR code n’inscrit plus personne ; les cartes existantes continuent de marcher.

Pour retirer l’accès à un coiffeur : supprimer sa ligne dans Réglages.

## Apple Wallet et Google Wallet

La carte est une page web. Pour la mettre dans les portefeuilles des téléphones, il faut un compte Apple Developer payant (certificat « Pass Type ID ») et un compte émetteur Google Wallet approuvé par Google.
