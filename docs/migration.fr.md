[English](./migration.md) | **Français**

# Guide de migration — @raiton/i18n

## Compatibilité

- Raiton : `>=6.20.0-beta.41 <7.0.0`
- Version de configuration : `1`
- Version de contrat : `1.0.0`

Le module refuse de démarrer lorsque la version de configuration est incompatible ou que la
plage du framework n'est pas satisfaite. Le refus est explicite et renvoie à ce guide.

## Checklist de mise à jour

1. Lire `CHANGELOG.md` et identifier les ruptures.
2. Exécuter `raiton i18n doctor` sur une copie du projet.
3. Régénérer le plan de persistance avec `raiton i18n generate` si le modèle canonique a changé.
4. Republier les catalogues avec une version incrémentée lorsque le checksum change.
5. Exécuter `bun run typecheck` et `bun test tests`.

## Changements de contrat

Toute rupture du contrat d'adaptateur, des clés de configuration, des schémas d'événement ou
des routes REST publiques est majeure. Un codemod ou un shim de compatibilité est fourni avec
le guide lorsque c'est possible.

## Versions de catalogue

Un catalogue publié est identifié par `namespace + locale + version + tenant`. Republier la
même version avec un checksum différent est refusé (`I18N_CATALOG_CONFLICT`). Incrémentez la
version et laissez les consommateurs migrer à leur rythme.
