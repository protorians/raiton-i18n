**English** | [Français](./errors.fr.md)

# Error catalogue — @raiton/i18n

Every error has a stable code, an HTTP status, a French default message and a documentation
anchor. Codes never reveal whether a record or tenant exists.

| Code | Status | Meaning | Remediation |
|---|---|---|---|
| `I18N_CONFIG_INVALID` | 500 | Configuration is invalid. | Fix the reported field; run `raiton i18n doctor`. |
| `I18N_CONTRACT_INCOMPATIBLE` | 500 | Config or contract version is incompatible. | Follow `docs/migration.md`. |
| `I18N_CAPABILITY_UNKNOWN` | 500 | Unknown capability. | Use an id, code or alias from `CAPABILITIES`. |
| `I18N_CAPABILITY_DEPENDENCY` | 500 | A capability dependency is missing. | Enable the required capability; dependencies are pulled in automatically by `resolveCapabilities`. |
| `I18N_CAPABILITY_DISABLED` | 403 | Capability is disabled. | Enable it in configuration. |
| `I18N_ADAPTER_MISSING` | 500 | No persistence adapter. | Provide `MemoryI18nAdapter` or a generated adapter. |
| `I18N_ADAPTER_INCOMPLETE` | 500 | Adapter does not support an enabled capability. | Implement the missing adapter operations. |
| `I18N_TENANT_REQUIRED` | 403 | Tenant is required. | Resolve the tenant server-side. |
| `I18N_TENANT_FORBIDDEN` | 403 | Cross-tenant access refused. | Query with the effective tenant. |
| `I18N_LOCALE_INVALID` | 422 | Locale is malformed or unsupported. | Use a supported BCP 47 locale. |
| `I18N_LOCALE_NOT_FOUND` | 404 | Locale is not registered. | Register it or publish its catalog. |
| `I18N_DEFAULT_LOCALE_MISSING` | 500 | Default locale is absent from supported locales. | Add it to `supportedLocales`. |
| `I18N_NAMESPACE_NOT_FOUND` | 404 | Namespace is unknown. | Declare it or publish its catalog. |
| `I18N_CATALOG_NOT_FOUND` | 404 | Catalog is unknown. | Publish the namespace/locale/version. |
| `I18N_CATALOG_CONFLICT` | 409 | Active catalog version checksum changed. | Increment the version or publish a draft. |
| `I18N_CATALOG_INVALID` | 422 | Catalog payload is invalid. | Fix the reported field. |
| `I18N_MESSAGE_NOT_FOUND` | 404 | Message key is absent. | Add the key or enable tolerant fallback. |
| `I18N_MESSAGE_INVALID` | 422 | Malformed ICU message. | Fix braces, options or the mandatory `other` option. |
| `I18N_MESSAGE_DUPLICATE` | 409 | Duplicate key in a catalog. | Keep one definition per key. |
| `I18N_TRANSLATION_NOT_FOUND` | 404 | Translation is absent. | Publish the locale catalog. |
| `I18N_VARIABLE_MISSING` | 422 | Required ICU variable is absent. | Pass the variable or set strict mode off. |
| `I18N_OVERRIDE_INVALID` | 422 | Tenant override is invalid. | Fix tenant, priority, ICU or validity window. |
| `I18N_OVERRIDE_NOT_FOUND` | 404 | Override is unknown. | Check the override id and tenant. |
| `I18N_OVERRIDE_DISABLED` | 403 | Overrides are disabled. | Enable `overrides.enabled`. |
| `I18N_CI_FAILED` | 409 | Translation CI failed. | Fix missing, invalid or obsolete keys. |
| `I18N_EXTRACTION_FAILED` | 422 | No source input for extraction. | Provide files or snippets. |
| `I18N_BUDGET_EXCEEDED` | 429 | Quota or budget exceeded. | Inspect the reported dimension. |
