# Pi Roam Quota — guide en français

Affiche le quota d’un compte local dans le pied de la zone de saisie de Pi Roam. Clique sur la jauge pour consulter les pourcentages consommé et restant, le prochain renouvellement et la date du relevé. La jauge suit la langue choisie dans Pi Roam (français ou anglais).

## Installation

**Mise à jour depuis la v0.1.x :** retire d’abord l’ancienne source Git dans **Plugins**, puis ajoute la nouvelle. Les clés des préférences restent les mêmes. Inutile de réinstaller le collecteur Claude.

Dans **Plugins → Add plugin**, colle `git:github.com/nstfn/pi-roam-quota@v0.2.0`. Ou, si ton serveur est démarré :

```sh
pi-roam plugin install git:github.com/nstfn/pi-roam-quota@v0.2.0
```

1. Ouvre une conversation avec un modèle OpenAI, Anthropic ou Google intégré à Pi Roam.
2. Clique sur **Quota** près du modèle. Vérifie que le compte du CLI local est bien celui que tu souhaites suivre. L'association n’est pas vérifiable automatiquement.
3. Active la source pour cette connexion. Sous **Jauge à côté du modèle**, choisis une période, puis **Consommé** ou **Restant**. En mode **Consommé**, la jauge se remplit de gauche à droite. En mode **Restant**, elle se vide de gauche à droite.

La jauge suit le fournisseur choisi. Les seuils de couleur sont fixés à 80 % et 95 % consommés. Si plusieurs groupes correspondent, celui dont la consommation relative est la plus élevée est affiché. Une mesure absente ou expirée ne devient jamais 0 %.

## Les trois sources

- **Codex** : installe le CLI sur la machine du serveur Pi et connecte-le à ChatGPT. Vérifie avec `codex login status`. Les fenêtres disponibles dépendent du forfait.
- **Claude Code (bêta)** : [installe le collecteur facultatif](claude.md). Il lit les données de la barre d’état sans envoyer de prompt. Le relevé n’est mis à jour que par l’activité de Claude Code. Les données de Pi seul ne suffisent pas.
- **Google Antigravity (expérimental)** : le CLI ≥ 1.5.22 doit prendre en charge [`agy usage --json`](antigravity.md) avec un compte éligible. Ce quota n’est ni celui d’une clé Gemini API ni celui de l’application Gemini. Certaines versions du CLI lancent aussi des serveurs MCP configurés.

Pour Codex et Antigravity, le relevé se fait normalement toutes les cinq minutes. Si le serveur ne trouve pas le CLI, configure le chemin absolu de son exécutable via `PI_QUOTA_CODEX_BIN` ou `PI_QUOTA_AGY_BIN` dans l’environnement du serveur Pi, puis redémarre-le. Sous Windows, utilise un fichier `.exe`.

## Confidentialité et suppression

Seuls les propriétaires de Pi ont accès aux mesures. Ils partagent les mêmes comptes CLI côté serveur. Un compte local peut différer de la connexion à Pi, notamment avec une clé API. La préférence d’activation est propre au navigateur et à la connexion, pas au compte sous-jacent du CLI. Aucune télémétrie du plugin.

Choisis **Désactiver la jauge** pour déconnecter la source, ou désactive le plugin depuis **Plugins**. Si tu as installé le collecteur Claude, restaure aussi ta configuration de barre d’état et supprime le collecteur et son cache.

[Guide principal](../README.md) · [Sécurité](../SECURITY.md)
