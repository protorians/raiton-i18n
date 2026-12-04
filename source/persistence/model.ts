/**
 * Canonical persistence model of @raiton/i18n.
 *
 * The core never imports an ORM. Generated adapters map these entities to the
 * host project's database through the I18nAdapter contract.
 */

export type ColumnType = "uuid" | "text" | "integer" | "real" | "json" | "timestamp" | "boolean"

export interface ColumnDefinition {
  name: string
  type: ColumnType
  nullable?: boolean
  primary?: boolean
  indexed?: boolean
  unique?: boolean
}

export interface EntityDefinition {
  entity: string
  table: string
  description: string
  columns: ColumnDefinition[]
  indexes?: string[][]
}

const base: ColumnDefinition[] = [
  {name: "id", type: "uuid", primary: true},
  {name: "created_at", type: "timestamp"},
  {name: "updated_at", type: "timestamp"},
]

const tenant: ColumnDefinition = {name: "tenant_id", type: "text", nullable: true, indexed: true}

export const CANONICAL_ENTITIES: EntityDefinition[] = [
  {
    entity: "Locale",
    table: "i18n_locales",
    description: "Locale supportée, direction, formats et chaîne de fallback.",
    columns: [
      {name: "code", type: "text", primary: true},
      {name: "name", type: "text"},
      {name: "native_name", type: "text"},
      {name: "direction", type: "text"},
      {name: "enabled", type: "boolean", indexed: true},
      {name: "fallback", type: "json"},
      {name: "formats", type: "json"},
      {name: "created_at", type: "timestamp"},
      {name: "updated_at", type: "timestamp"},
    ],
  },
  {
    entity: "Namespace",
    table: "i18n_namespaces",
    description: "Groupe de messages, propriétaire, version et politique de chargement.",
    columns: [
      ...base,
      {name: "name", type: "text", unique: true, indexed: true},
      {name: "owner", type: "text"},
      {name: "version", type: "text"},
      {name: "load_policy", type: "text"},
      {name: "description", type: "text", nullable: true},
      tenant,
    ],
  },
  {
    entity: "Catalog",
    table: "i18n_catalogs",
    description: "Catalogue par namespace, locale, version et statut.",
    columns: [
      ...base,
      {name: "namespace", type: "text", indexed: true},
      {name: "locale", type: "text", indexed: true},
      {name: "version", type: "text", indexed: true},
      {name: "status", type: "text", indexed: true},
      {name: "checksum", type: "text"},
      {name: "message_count", type: "integer"},
      {name: "source", type: "text", nullable: true},
      {name: "published_at", type: "timestamp", nullable: true},
      tenant,
    ],
    indexes: [["namespace", "locale", "version"], ["tenant_id", "status"]],
  },
  {
    entity: "Message",
    table: "i18n_messages",
    description: "Clé, message source ICU, variables, description et contexte.",
    columns: [
      ...base,
      {name: "namespace", type: "text", indexed: true},
      {name: "key", type: "text", indexed: true},
      {name: "source", type: "text"},
      {name: "description", type: "text", nullable: true},
      {name: "context", type: "text", nullable: true},
      {name: "variables", type: "json"},
      {name: "formats", type: "json"},
    ],
    indexes: [["namespace", "key"]],
  },
  {
    entity: "Translation",
    table: "i18n_translations",
    description: "Traduction d'un message pour une locale et une version de catalogue.",
    columns: [
      ...base,
      {name: "message_id", type: "uuid", indexed: true},
      {name: "namespace", type: "text", indexed: true},
      {name: "key", type: "text", indexed: true},
      {name: "locale", type: "text", indexed: true},
      {name: "value", type: "text"},
      {name: "status", type: "text", indexed: true},
      {name: "author", type: "text", nullable: true},
      {name: "catalog_version", type: "text"},
      tenant,
    ],
    indexes: [["message_id", "locale", "tenant_id"]],
  },
  {
    entity: "TenantOverride",
    table: "i18n_overrides",
    description: "Surcharge par tenant, organisation ou marque, avec priorité et version.",
    columns: [
      ...base,
      tenant,
      {name: "scope", type: "text", indexed: true},
      {name: "scope_id", type: "text", indexed: true},
      {name: "namespace", type: "text", indexed: true},
      {name: "key", type: "text", indexed: true},
      {name: "locale", type: "text", indexed: true},
      {name: "value", type: "text"},
      {name: "priority", type: "integer", indexed: true},
      {name: "version", type: "text"},
      {name: "status", type: "text", indexed: true},
      {name: "valid_from", type: "timestamp", nullable: true},
      {name: "valid_until", type: "timestamp", nullable: true},
      {name: "author", type: "text", nullable: true},
    ],
    indexes: [["tenant_id", "namespace", "key", "locale"], ["priority"]],
  },
  {
    entity: "I18nAuditEntry",
    table: "i18n_audit",
    description: "Journal append-only des actions du module.",
    columns: [
      ...base,
      tenant,
      {name: "action", type: "text", indexed: true},
      {name: "actor_id", type: "text", nullable: true, indexed: true},
      {name: "correlation_id", type: "text", nullable: true},
      {name: "resource", type: "text"},
      {name: "resource_id", type: "text", nullable: true, indexed: true},
      {name: "outcome", type: "text"},
      {name: "detail", type: "json", nullable: true},
    ],
  },
]
