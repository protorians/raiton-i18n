**English** | [Français](./migration.fr.md)

# Migration guide — @raiton/i18n

## Compatibility

- Raiton: `>=6.20.1-beta.42 <7.0.0`
- Config version: `1`
- Contract version: `1.0.0`

The module refuses to start when the config version is incompatible or when the framework
range is not satisfied. The refusal is explicit and references this guide.

## Upgrade checklist

1. Read `CHANGELOG.md` and identify breaking changes.
2. Run `raiton i18n doctor` on a copy of the project.
3. Regenerate the persistence plan with `raiton i18n generate` when the canonical model
   changed.
4. Publish catalogs again with an incremented version when the checksum changes.
5. Run `bun run typecheck` and `bun test tests`.

## Contract changes

Breaking changes to the adapter contract, configuration keys, event schemas or public REST
routes are major. When possible, a codemod or a compatibility shim is shipped with the
migration guide.

## Catalog versions

A published catalog is identified by `namespace + locale + version + tenant`. Re-publishing
the same version with a different checksum is refused (`I18N_CATALOG_CONFLICT`). Increment
the version and let consumers migrate at their own pace.
