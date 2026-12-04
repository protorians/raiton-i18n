# AGENTS.md — @raiton/i18n

## Purpose

Executable internationalisation for Raiton: typed catalogs, ICU, locale negotiation, tenant
overrides and translation CI. The module orchestrates the host Raiton runtime and never
reimplements auth, queues, events, cache or schema-first contracts.

## Commands

```bash
bun install
bun run typecheck
bun test tests
```

## Invariants

- Each capability is independently enableable; disabled capabilities mount no route, command,
  MCP tool or consumer.
- Configuration is validated at startup and fails closed.
- Tenant-scoped reads and writes never cross tenants.
- Malformed ICU is rejected at publish time; strict rendering never silently drops variables.
- Public errors carry stable `I18N_*` codes and a French default message.
- Every action has one CQRS handler reused by REST, GraphQL, MCP, Studio and the CLI.
- The core never imports an ORM; persistence goes through `I18nAdapter`.
- No secret in logs, events, errors, fixtures or snapshots.

## Layout

- `source/types.ts` — capabilities, entities, configuration and adapter contract.
- `source/services/` — catalog, ICU, negotiation, overrides, rendering and CI.
- `source/cqrs/` — command/query contracts and handlers.
- `source/http/`, `source/mcp/`, `source/agents/`, `source/studio/`, `source/graphql/` — surfaces.
- `source/persistence/` — canonical model and SQL/adapter generator.
- `source/cli/`, `source/commands/`, `source/bin/` — CLI.
- `tests/` — deterministic suite and contract snapshot.

## Documentation

Every public document exists in English (`*.md`) and French (`*.fr.md`). `README.md` is the
English reference and `README.fr.md` its faithful translation. `README.en.md` is forbidden.
