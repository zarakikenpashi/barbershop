# Installer la carte de fidélité

La carte utilise son propre Google Sheets et son propre script. Ne pas les mélanger avec ceux du jeu.

1. Créer un nouveau Google Sheets, puis ouvrir **Extensions → Apps Script** et y coller `Fidelite.gs`.
2. Exécuter **setupFidelite** et autoriser le script. Il crée les onglets **Clients fidélité**, **Visites** et **Réglages**.
3. **Déployer → Nouveau déploiement → Application Web**, exécutée en tant que propriétaire, accessible à **Tout le monde**.
4. Dans Vercel, mettre l’URL `/exec` dans la variable **LOYALTY_WEBHOOK_URL**, puis redéployer.
5. Dans l’onglet **Réglages**, coller la position du salon : sur Google Maps, appui long sur le salon, puis copier les deux nombres (`latitude, longitude`). Sans elle, les tampons sont ajoutés sans contrôle de position.
6. Limiter le partage du Google Sheets au patron : il contient les noms, les numéros et les codes.
7. Ouvrir `/fidelite/affiche` **sur l’adresse définitive du site**, coller le **Code du QR imprimé** de l’onglet Réglages, puis imprimer. Si l’adresse change, il faut réimprimer.

## Fonctionnement

- Première visite : nom et numéro. Ensuite, le scan suffit sur le même téléphone. Sur un autre téléphone, le même numéro retrouve la carte.
- Un seul tampon par numéro et par jour.
- Position : à plus de 150 m du salon, le tampon est refusé. Si le client refuse de la partager ou si elle est imprécise, le tampon est ajouté et la visite est signalée dans la colonne **Position**. La position elle-même n’est pas enregistrée.
- Tombola à chaque coupe, de la 5e à la 10e case. La coupe suivante ouvre une nouvelle carte, qui repart de 1.
- Une chance sur cinq de gagner, avec les mêmes lots que le jeu. Le lot est tiré à l’enregistrement de la coupe et affiché après le grattage.
- Pour remettre un lot : menu **Fidélité Beaufort → Vérifier / utiliser un code cadeau**. La fenêtre affiche les dates des coupes sans position confirmée, à vérifier avec le client. Un code ne sert qu’une fois.

Les règles se changent en haut de `Fidelite.gs`. Après chaque modification : **Gérer les déploiements → crayon → Nouvelle version**. Les textes « dès la 5e » de `src/Loyalty.jsx` et `src/LoyaltyPoster.jsx` sont à adapter si la règle change.

Si une photo du QR code circule : changer le **Code du QR imprimé** dans Réglages et réimprimer l’affiche. L’ancien QR code ne marche plus.

## Limite

Une personne présente au salon peut scanner sans s’être fait coiffer, une fois par jour, et une position peut être falsifiée. Contrôler le nom et les coupes avant de remettre un lot.
