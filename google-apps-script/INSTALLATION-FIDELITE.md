# Installer la carte de fidélité

La carte utilise son propre Google Sheets et son propre script. Ne pas les mélanger avec ceux du jeu.

1. Créer un nouveau Google Sheets, puis ouvrir **Extensions → Apps Script** et y coller `Fidelite.gs`.
2. Exécuter **setupFidelite** et autoriser le script. Il crée les onglets **Clients fidélité**, **Visites** et **Écran du salon**.
3. **Déployer → Nouveau déploiement → Application Web**, exécutée en tant que propriétaire, accessible à **Tout le monde**.
4. Dans Vercel, mettre l’URL `/exec` dans la variable **LOYALTY_WEBHOOK_URL**, puis redéployer.
5. Sur la tablette du salon, ouvrir `/fidelite/ecran` et saisir la clé de l’onglet **Écran du salon**. Elle reste enregistrée sur la tablette.
6. Limiter le partage du Google Sheets au patron : il contient les noms, les numéros et la clé.

## Fonctionnement

- L’écran affiche un QR code qui change chaque minute. Un code scanné reste valable 10 minutes, le temps de s’inscrire.
- Première visite : nom et numéro. Ensuite, le scan suffit sur le même téléphone. Sur un autre téléphone, le même numéro retrouve la carte.
- Un seul tampon par numéro et par jour.
- Tombola à chaque coupe, de la 5e à la 10e case. La coupe suivante ouvre une nouvelle carte, qui repart de 1.
- Une chance sur cinq de gagner, avec les mêmes lots que le jeu. Le lot est tiré à l’enregistrement de la coupe et affiché après le grattage.
- Pour remettre un lot : menu **Fidélité Beaufort → Vérifier / utiliser un code cadeau**. Un code ne sert qu’une fois.

Les règles se changent en haut de `Fidelite.gs`. Après chaque modification : **Gérer les déploiements → crayon → Nouvelle version**. Les textes « dès la 5e » de `src/Loyalty.jsx` et `src/LoyaltyScreen.jsx` sont à adapter si la règle change.

Si la clé a fuité : supprimer la propriété `SCREEN_KEY` du script, relancer **setupFidelite**, puis effacer les données du site sur la tablette et saisir la nouvelle clé.

## Limite

Une personne présente au salon peut scanner sans s’être fait coiffer, une fois par jour. Contrôler le nom et le nombre de coupes avant de remettre un lot.
