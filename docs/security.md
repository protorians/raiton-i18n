**English** | [Français](./security.fr.md)

# Security — @raiton/i18n

## Tenancy

- In multi-tenant mode, the effective tenant is always resolved server-side.
- Adapter filters fail closed: a tenant-scoped query never returns another tenant's catalog
  or override.
- A missing, unknown or foreign tenant produces the same refusal and never reveals whether a
  record exists.

## Overrides and personal data

- Overrides may contain names, addresses or phone numbers. Use `maskForExport` before writing
  an override to logs, exports or support bundles.
- Classification and retention hooks can be delegated to `@raiton/compliance` when enabled.
- Override values are validated as ICU before persistence; malformed values never reach
  runtime.

## Rendering

- In strict mode, missing keys and missing variables fail explicitly.
- Malformed ICU is rejected at publish time.
- No user value is evaluated as code; the renderer only substitutes declared variables.

## Secrets

- Never store TMS or provider tokens in a catalog, override, fixture or log.
- Reference secrets through `@raiton/vault` and keep only a reference in configuration.
- Events and errors never include tokens, cookies or raw request bodies.

## Surfaces

- REST, GraphQL and MCP delegate to the same handlers and scopes.
- MCP tools declare scopes and audit annotations; they never bypass HTTP authorization.
- CLI JSON output never includes secrets and uses stable exit codes.

## Audit

Catalog publishing, locale registration, override declaration/deletion and CI checks are
audited with actor, tenant, correlation id and outcome.
