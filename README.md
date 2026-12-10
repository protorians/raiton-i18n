**English** | [Français](./README.fr.md)

# @raiton/i18n — Internationalisation

> Typed catalogs, ICU messages, locale negotiation, tenant overrides and translation CI.

**Family**: Application Services & DX  
**Target framework**: Raiton `6.20.1-beta.42`

## Quick start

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
// rendered.value === "3 messages"; rendered.trace.fallbackUsed === true
```

## Artifact Bridge

The Bolt is consumed through the Raiton **Artifact Bridge**, the default integration path. Its `package.json` declares:

```json
"raiton": { "artifacts": "./source/artifacts.ts" }
```

The bridge discovers and mounts `I18nPlugin`, the CQRS handlers, events, HTTP contracts, `I18nMcpServer`, agent tools, Studio resources and job descriptors. Application code does not call `app.register(new I18nPlugin())` or wire a surface manually. The programmatic plugin stays available through `@raiton/i18n/plugin` for integrations outside the bridge.

## Objective

`@raiton/i18n` is the internationalisation layer of the Raiton ecosystem. It owns typed
catalogs, ICU rendering, locale negotiation, tenant/organisation/brand overrides and the
translation CI used before deployment. It feeds `@raiton/notify`, error messages, Studio
screens and business kits.

It is **not** a translation agency, a multilingual CMS, a notification template engine, a
business date/currency format or a search engine.

## Capabilities

| Capability | What it provides | Requires | Surfaces |
|---|---|---|---|
| `catalogs` | Catalogs by namespace, locale and version, with generated types. | — | REST, CLI |
| `icu` | ICU messages: plurals, select/gender, dates, numbers and formats. | catalogs | REST, MCP |
| `negotiation` | Accept-Language, user preferences, fallback and traceable decisions. | catalogs | REST, MCP |
| `tenant-overrides` | Tenant, organisation and brand overrides with priority and validation. | catalogs | REST, MCP, CLI |
| `ci` | Key extraction, missing/invalid/obsolete detection and CI validation. | catalogs | REST, CLI |

Every capability can be enabled or disabled independently. A disabled capability mounts no
route, command, MCP tool or consumer.

## Public API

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

- `I18nKernel` — configuration, adapter, services, health and lifecycle events.
- `CatalogService` — locales, namespaces, catalogs, messages and translations.
- `IcuService` — template analysis, ICU rendering and number/date/currency formatting.
- `NegotiationService` — quality-aware Accept-Language and preference negotiation.
- `TenantOverrideService` — validated overrides, priority resolution and export masking.
- `TranslationService` — the single rendering path used by every surface.
- `CiService` — extraction and CI checks with stable finding codes.
- `MemoryI18nAdapter` — deterministic, tenant-aware adapter for tests and agent evaluations.

## Contracts and surfaces

- **REST** — schema-first contracts in `source/http/contracts.ts`, with method, path and scopes.
- **GraphQL** — optional field metadata delegating to the same handlers.
- **MCP** — `i18n.translate`, `i18n.catalog`, `i18n.locales`, `i18n.negotiate`, `i18n.override`.
- **CLI** — `raiton i18n init|doctor|capabilities|sync|extract|check|translate|negotiate|override|generate`.
- **CQRS** — one command/query per action, reused by REST, GraphQL, MCP, Studio and the CLI.
- **Persistence** — ORM-agnostic `I18nAdapter`, in-memory adapter and SQL/adapter generator.
- **Events** — typed lifecycle events with UTC timestamp, actor and tenant envelope.

## Responsibilities with Raiton

| Concern | Owner |
|---|---|
| Routing, DI, CQRS bus, queues, events, cache, scheduler | Raiton |
| Auth, users, tenants, preferences | `@raiton/auth` |
| Notification templates and delivery | `@raiton/notify` |
| Catalog editing and preview UI | `@raiton/studio` |
| Translation suggestions | `@raiton/ai` (optional, human review required) |
| Classification and retention of overrides | `@raiton/compliance` (optional) |
| Catalogs, ICU, negotiation, overrides, translation CI | `@raiton/i18n` |

`@raiton/i18n` consumes Raiton primitives and never reimplements them.

## Configuration

The module reads `raiton-i18n.config.json` (or the `i18n` key of `raiton.config.*`).
Defaults are safe and fail closed:

- `defaultLocale: "fr"`, `supportedLocales: ["fr", "en"]`
- `missing: "error"` and `strict: true`
- `overrides.enabled: true`, with priority bounded by `overrides.maxPriority`
- `ci.failOnMissing: true` and `ci.failOnInvalid: true`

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

## Error model

Every public error exposes a stable code, a French default message, an HTTP status and a
documentation link. See [docs/errors.md](./docs/errors.md). Examples:

- `I18N_VARIABLE_MISSING` — a required ICU variable is absent in strict mode.
- `I18N_MESSAGE_INVALID` — malformed ICU is rejected at load time.
- `I18N_CATALOG_CONFLICT` — the same active catalog version has a different checksum.
- `I18N_OVERRIDE_INVALID` — a tenant override is incomplete or invalid.
- `I18N_CI_FAILED` — the translation check reported blocking findings.

## Implementation delivered

- Capability registry, validated configuration and fail-closed adapter checks.
- Typed catalog publishing, checksums, messages, translations and locale fallback chains.
- ICU parser/renderer for variables, plurals, selectordinal, select/gender, numbers, currency
  and dates, with strict and tolerant modes.
- Accept-Language negotiation with quality factors and user preference precedence.
- Tenant/organisation/brand overrides with priority, validity windows, versioning and PII
  masking for exports.
- Key extraction and CI checks for missing, invalid and obsolete keys.
- CQRS contracts and handlers, REST contracts, MCP server, agent tools, Studio resources,
  GraphQL metadata and queue job descriptors.
- Canonical persistence model, SQL generation and ORM adapter skeleton.
- CLI with human and JSON output and stable exit codes.
- Tests covering the public API, ICU, negotiation, overrides, CI and the CLI.

## Tests

```bash
bun install
bun run typecheck
bun test tests
```

The suite is deterministic (injectable clock, in-memory adapter, fixed catalogs) and covers
the public exports and a versioned contract snapshot.

## Deployment modes

- **Single tenant** — default; catalogs and overrides are global.
- **Multi-tenant** — server-resolved tenant; overrides are isolated and never leak across
  tenants.
- **Cached** — optional bounded TTL cache for loaded catalogs.

The module works in-process for Raiton applications and as a standalone CLI package.

## Principles

- Fail closed: invalid configuration, malformed ICU and missing variables never degrade
  silently.
- One source of truth: a single handler per action across REST, GraphQL, MCP, CLI and Studio.
- No secret in logs, events, errors, fixtures or snapshots.
- English is the reference language for public documentation; French is the reference for
  product messages and specs.

## License

MIT © Protorians
