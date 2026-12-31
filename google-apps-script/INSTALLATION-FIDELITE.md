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

- Le client scanne l’affiche. À la première visite, il donne son nom et son numéro. Ensuite, le scan suffit sur le même téléphone. Sur un autre téléphone, le même numéro retrouve la carte.
- Le coiffeur voit la demande sur `/fidelite/coiffeur` et appuie sur **Valider** ou **Refuser**. Le tampon et la tombola n’existent qu’après validation. Le nom du coiffeur est noté dans l’onglet **Visites**.
- Une demande non traitée disparaît le lendemain. Une seule coupe validée par numéro et par jour.
- Tombola à chaque coupe, de la 5e à la 10e case. La coupe suivante ouvre une nouvelle carte, qui repart de 1.
- Une chance sur cinq de gagner, avec les mêmes lots que le jeu. Le lot est tiré à la validation de la coupe et affiché après le grattage.
- Pour remettre un lot : sur `/fidelite/coiffeur`, saisir le code du client. Le menu **Fidélité Beaufort** du Google Sheets le fait aussi sur ordinateur. Un code ne sert qu’une fois.

Les règles se changent en haut de `Fidelite.gs`. Après chaque modification : **Gérer les déploiements → crayon → Nouvelle version**. Les textes « dès la 5e » de `src/Loyalty.jsx` et `src/LoyaltyPoster.jsx` sont à adapter si la règle change.

Si une photo du QR code circule : changer le **Code du QR imprimé** dans Réglages et réimprimer l’affiche. L’ancien QR code ne marche plus.

Pour retirer l’accès à un coiffeur : supprimer sa ligne dans Réglages.
