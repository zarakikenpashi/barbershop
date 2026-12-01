# Interface Beaufort

Direction demandée : une application web inspirée des interfaces Apple/iOS, avec l’accent or de Beaufort. Ce n’est pas une application iOS native.

## Système visuel

- Police système : -apple-system, BlinkMacSystemFont, SF Pro Text, Segoe UI, sans-serif. Aucun téléchargement de police.
- Thème sombre tiré du logo : fond #0b0b0b, surfaces #1b1b1b / #242424, texte blanc, secondaire #b0b0b0, séparateurs #2c2c2c.
- Or Beaufort : dégradé métallique #f6d878 → #e0b030 → #b8861b pour les boutons, la progression et la carte ; #f0c552 pour les libellés, liens et contours de sélection. Texte noir #0a0a0a sur or.
- Sélection : fond #2b2208 avec contour or. Erreur #ff8a7a, succès #7fd69a.
- Raretés des lots : OR (dégradé or), ARGENT (gris clair), BRONZE (cuivre).
- Grands titres 34px, 800, tracking -0.035em ; corps 17px ; légendes 13px. Contrôles au moins 44px.
- Cartes de choix séparées, coins 16px. Boutons principaux 56px, coins 16px. Une seule transition brève entre étapes, désactivée avec prefers-reduced-motion.

## Composition et états

Règle : aucun écran ne défile. Chaque étape tient dans la hauteur du téléphone (testé en 390×844 et 375×667). Les tailles utilisent des clamp() sur dvh, les choix de source sont des pastilles, les lots de l’accueil sont groupés en 3 raretés, et le résultat est découpé en 3 écrans : prix, coordonnées, partage.

Application mobile sans fausse barre de statut ni faux cadre iPhone. Sur grand écran, une seule fenêtre de 460px au centre d’un fond neutre ; sur petit écran, pleine largeur et safe areas. Accueil : photographie du salon plein écran, logo, grand titre, lots à gagner par rareté et bouton « Jouer maintenant ». Écrans suivants : retour, progression, titre, contenu groupé et action en bas du formulaire. Jauge « carte chargée » pendant le questionnaire, carte à gratter or avec grille de 9 symboles (3 ciseaux identiques = gagné), carte de prix avec badge de rareté et code à copier.

Conserver toute la logique de participation, les erreurs, la reprise, les codes et les probabilités. Le grattage est aussi accessible par un bouton. Champs correctement associés à leur libellé, focus clavier visible, états sélectionnés annoncés et erreurs accessibles.
