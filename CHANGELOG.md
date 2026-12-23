# Changelog

All notable changes to `@raiton/i18n` are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses SemVer.

## 0.1.0-beta.3 — 2026-12-23

### Added

- Decorated mountable artifacts (controllers, CQRS handlers, GraphQL resolvers, MCP servers, schedulers and queue processors) with `@Hookable()` so host applications can observe them with `@HookFor` hooks, plus `tests/hookable.test.ts`.

### Changed

- Raised the Raiton target framework range to `6.23.2-beta.51` across the manifest, configuration and documentation.
- Aligned bilingual documentation with English as the default version.

## [0.1.0-beta.2] — 2026-12-21

### Changed

- Raised the Raiton target framework range to `^6.22.0-beta.48` across the manifest, configuration and documentation.

## [0.1.0-beta.1] — 2026-12-04

### Added

- Capability foundation: validated configuration, fail-closed adapter checks, kernel runtime,
  plugin, health report and lifecycle events.
- Typed catalogs by namespace, locale and version, with checksums and duplicate detection.
- ICU rendering for variables, plurals, selectordinal, select/gender, numbers, currencies and
  dates, in strict and tolerant modes.
- Locale negotiation from Accept-Language and user preferences with traceable fallback.
- Tenant, organisation and brand overrides with priority, validity windows, versioning and PII
  masking for exports.
- Key extraction and CI checks for missing, invalid and obsolete keys.
- CQRS handlers, REST contracts, MCP tools, agent tools, Studio resources, GraphQL metadata
  and queue job descriptors.
- Canonical persistence model, SQL generation and ORM adapter generator.
- CLI commands: `init`, `doctor`, `capabilities`, `sync`, `extract`, `check`, `translate`,
  `negotiate`, `override`, `generate`.
- Bilingual documentation and deterministic tests with a contract snapshot.
