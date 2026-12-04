[English](./security.md) | **Français**

# Sécurité — @raiton/i18n

## Multi-tenant

- En mode multi-tenant, le tenant effectif est toujours résolu côté serveur.
- Les filtres d'adaptateur sont fail-closed : une requête tenantée ne retourne jamais le
  catalogue ou la surcharge d'un autre tenant.
- Un tenant absent, inconnu ou étranger produit le même refus sans révéler l'existence d'un
  enregistrement.

## Surcharges et données personnelles

- Les surcharges peuvent contenir des noms, adresses ou numéros. Utilisez `maskForExport`
  avant d'écrire une surcharge dans les logs, exports ou dossiers de support.
- Les hooks de classification et de rétention peuvent être délégués à `@raiton/compliance`.
- Les valeurs de surcharge sont validées ICU avant persistance ; une valeur mal formée
  n'atteint jamais le runtime.

## Rendu

- En mode strict, une clé ou une variable manquante échoue explicitement.
- Un ICU mal formé est rejeté à la publication.
- Aucune valeur utilisateur n'est évaluée comme du code ; le renderer ne substitue que les
  variables déclarées.

## Secrets

- Ne stockez jamais de jeton TMS ou fournisseur dans un catalogue, une surcharge, une fixture
  ou un log.
- Référencez les secrets via `@raiton/vault` et ne conservez qu'une référence en configuration.
- Les événements et erreurs n'incluent jamais de jeton, cookie ou corps de requête brut.

## Surfaces

- REST, GraphQL et MCP délèguent aux mêmes handlers et scopes.
- Les outils MCP déclarent leurs scopes et annotations d'audit ; ils ne contournent jamais
  l'autorisation HTTP.
- La sortie JSON de la CLI n'inclut aucun secret et utilise des codes de sortie stables.

## Audit

La publication de catalogue, l'enregistrement de locale, la déclaration/suppression de
surcharge et les contrôles CI sont audités avec acteur, tenant, corrélateur et résultat.
