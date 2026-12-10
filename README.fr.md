[English](./README.md) | **Français**

# @raiton/i18n — Internationalisation

> Catalogues typés, messages ICU, négociation de locale, surcharges tenant et CI de traduction.

**Famille** : Application Services & DX  
**Framework cible** : Raiton `6.20.1-beta.42`

## Démarrage rapide

```bash
bun add @raiton/i18n
bunx raiton i18n init --locales fr,en --default-locale fr
```

```ts
import {MemoryI18nAdapter, createI18nKernel} from "@raiton/i18n"

const kernel = await createI18nKernel(
  {defaultLocale: "fr", supportedLocales: ["fr", "en"], fallback: {fr: [], en: ["fr"]}},
  {adapter: new MemoryI18nAdapter()},
)

await kernel.catalog.publish({
  namespace: "app",
  locale: "fr",
  messages: [
    {key: "inbox", value: "{count, plural, one {# message} other {# messages}}"},
  ],
})

const rendered = await kernel.translations.translate("inbox", {
  locale: "en",
  namespace: "app",
  variables: {count: 3},
})
// rendered.value === "3 messages" ; rendered.trace.fallbackUsed === true
```

## Artifact Bridge

Le Bolt se consomme via l'**Artifact Bridge** Raiton, chemin d'intégration par défaut. Son `package.json` déclare :

```json
"raiton": { "artifacts": "./source/artifacts.ts" }
```

Le bridge découvre et monte `I18nPlugin`, les handlers CQRS, les événements, les contrats HTTP, `I18nMcpServer`, les outils d'agents, les ressources Studio et les descripteurs de jobs. Le code applicatif n'appelle pas `app.register(new I18nPlugin())` et ne câble aucune surface à la main. Le plugin programmatique reste disponible via `@raiton/i18n/plugin` pour les intégrations hors bridge.

## Objectif

`@raiton/i18n` est la couche d'internationalisation de l'écosystème Raiton. Il porte les
catalogues typés, le rendu ICU, la négociation de locale, les surcharges
tenant/organisation/marque et la CI de traduction utilisée avant déploiement. Il alimente
`@raiton/notify`, les messages d'erreur, les interfaces Studio et les kits métier.

Ce n'est **pas** une agence de traduction, un CMS multilingue, un moteur de templates de
notification, un format métier de date ou de devise, ni un moteur de recherche.

## Capacités

| Capacité | Ce qu'elle apporte | Dépend de | Surfaces |
|---|---|---|---|
| `catalogs` | Catalogues par namespace, locale et version, avec types générés. | — | REST, CLI |
| `icu` | Messages ICU : pluriels, select/genre, dates, nombres et formats. | catalogs | REST, MCP |
| `negotiation` | Accept-Language, préférences utilisateur, fallback et décisions traçables. | catalogs | REST, MCP |
| `tenant-overrides` | Surcharges tenant, organisation et marque avec priorité et validation. | catalogs | REST, MCP, CLI |
| `ci` | Extraction des clés, détection des clés manquantes, invalides ou obsolètes et validation CI. | catalogs | REST, CLI |

Chaque capacité peut être activée ou désactivée indépendamment. Une capacité désactivée ne
monte aucune route, commande, outil MCP ni consommateur.

## API publique

```ts
import {
  createI18nKernel,
  I18nRuntime,
  I18nPlugin,
  MemoryI18nAdapter,
  I18N_ERRORS,
  I18N_EVENTS,
  I18N_HTTP_CONTRACTS,
  I18N_AGENT_TOOLS,
  I18N_STUDIO_RESOURCES,
  planPersistence,
} from "@raiton/i18n"
```

- `I18nKernel` — configuration, adaptateur, services, diagnostic et événements de cycle de vie.
- `CatalogService` — locales, namespaces, catalogues, messages et traductions.
- `IcuService` — analyse de templates, rendu ICU et formatage nombre/date/devise.
- `NegotiationService` — négociation Accept-Language avec facteurs de qualité et préférences.
- `TenantOverrideService` — surcharges validées, résolution par priorité et masquage à l'export.
- `TranslationService` — le chemin de rendu unique utilisé par toutes les surfaces.
- `CiService` — extraction et contrôles CI avec codes de constat stables.
- `MemoryI18nAdapter` — adaptateur déterministe et tenant-aware pour les tests et évaluations d'agents.

## Contrats et surfaces

- **REST** — contrats schema-first dans `source/http/contracts.ts`, avec méthode, chemin et scopes.
- **GraphQL** — métadonnées optionnelles déléguant aux mêmes handlers.
- **MCP** — `i18n.translate`, `i18n.catalog`, `i18n.locales`, `i18n.negotiate`, `i18n.override`.
- **CLI** — `raiton i18n init|doctor|capabilities|sync|extract|check|translate|negotiate|override|generate`.
- **CQRS** — une commande/requête par action, réutilisée par REST, GraphQL, MCP, Studio et la CLI.
- **Persistance** — contrat `I18nAdapter` ORM-agnostique, adaptateur en mémoire et générateur SQL/adaptateur.
- **Événements** — événements typés avec horodatage UTC, acteur et tenant.

## Répartition avec Raiton

| Responsabilité | Propriétaire |
|---|---|
| Routage, DI, bus CQRS, files, événements, cache, scheduler | Raiton |
| Auth, utilisateurs, tenants, préférences | `@raiton/auth` |
| Templates et livraison de notifications | `@raiton/notify` |
| Édition et prévisualisation des catalogues | `@raiton/studio` |
| Suggestions de traduction | `@raiton/ai` (optionnel, revue humaine obligatoire) |
| Classification et rétention des surcharges | `@raiton/compliance` (optionnel) |
| Catalogues, ICU, négociation, surcharges, CI de traduction | `@raiton/i18n` |

`@raiton/i18n` consomme les primitives Raiton et ne les réimplémente jamais.

## Configuration

Le module lit `raiton-i18n.config.json` (ou la clé `i18n` de `raiton.config.*`). Les valeurs
par défaut sont sûres et fail-closed :

- `defaultLocale: "fr"`, `supportedLocales: ["fr", "en"]`
- `missing: "error"` et `strict: true`
- `overrides.enabled: true`, avec priorité bornée par `overrides.maxPriority`
- `ci.failOnMissing: true` et `ci.failOnInvalid: true`

```json
{
  "configVersion": 1,
  "defaultLocale": "fr",
  "supportedLocales": ["fr", "en"],
  "fallback": {"fr": [], "en": ["fr"]},
  "missing": "error",
  "ci": {"failOnMissing": true, "failOnInvalid": true}
}
```

## Modèle d'erreur

Chaque erreur publique expose un code stable, un message français par défaut, un statut HTTP
et un lien de documentation. Voir [docs/errors.fr.md](./docs/errors.fr.md). Exemples :

- `I18N_VARIABLE_MISSING` — une variable ICU requise est absente en mode strict.
- `I18N_MESSAGE_INVALID` — un message ICU mal formé est rejeté au chargement.
- `I18N_CATALOG_CONFLICT` — la même version active de catalogue a un checksum différent.
- `I18N_OVERRIDE_INVALID` — une surcharge tenant est incomplète ou invalide.
- `I18N_CI_FAILED` — le contrôle de traduction a produit des constats bloquants.

## Implémentation livrée

- Registre de capacités, configuration validée et vérification fail-closed de l'adaptateur.
- Publication de catalogues typés, checksums, messages, traductions et chaînes de fallback.
- Parser/renderer ICU pour variables, pluriels, selectordinal, select/genre, nombres, devises
  et dates, avec modes strict et tolérant.
- Négociation Accept-Language avec facteurs de qualité et priorité des préférences.
- Surcharges tenant/organisation/marque avec priorité, fenêtres de validité, versionnement et
  masquage PII à l'export.
- Extraction de clés et contrôles CI des clés manquantes, invalides et obsolètes.
- Contrats et handlers CQRS, contrats REST, serveur MCP, outils d'agents, ressources Studio,
  métadonnées GraphQL et descripteurs de jobs.
- Modèle de persistance canonique, génération SQL et squelette d'adaptateur ORM.
- CLI avec sortie lisible et JSON, codes de sortie stables.
- Tests couvrant l'API publique, ICU, la négociation, les surcharges, la CI et la CLI.

## Tests

```bash
bun install
bun run typecheck
bun test tests
```

La suite est déterministe (horloge injectable, adaptateur en mémoire, catalogues fixes) et
couvre les exports publics ainsi qu'un snapshot versionné des contrats.

## Modes de déploiement

- **Mono-tenant** — par défaut ; catalogues et surcharges sont globaux.
- **Multi-tenant** — tenant résolu côté serveur ; les surcharges sont isolées et ne fuient
  jamais entre tenants.
- **Cache** — cache TTL borné optionnel pour les catalogues chargés.

Le module fonctionne en processus pour les applications Raiton et comme package CLI autonome.

## Principes

- Fail closed : une configuration invalide, un ICU mal formé ou une variable manquante ne se
  dégradent jamais silencieusement.
- Une seule source de vérité : un handler par action pour REST, GraphQL, MCP, CLI et Studio.
- Aucun secret dans les logs, événements, erreurs, fixtures ou snapshots.
- L'anglais est la langue de référence de la documentation publique ; le français reste la
  référence des messages produit et des specs.

## Licence

MIT © Protorians
