/**
 * Public contracts of @raiton/i18n.
 *
 * The module turns declared locales, catalogs and messages into a typed,
 * versioned rendering surface. It orchestrates the host Raiton runtime and
 * never reimplements auth, queues, cache or the schema-first contracts.
 */

// ---------------------------------------------------------------------------
// Capabilities
// ---------------------------------------------------------------------------

export const CAPABILITIES = [
  "foundation",
  "catalogs",
  "icu",
  "negotiation",
  "tenant-overrides",
  "ci",
] as const

export type CapabilityId = (typeof CAPABILITIES)[number]

export const CAPABILITY_CODES = {
  foundation: "001",
  catalogs: "002",
  icu: "003",
  negotiation: "004",
  "tenant-overrides": "005",
  ci: "006",
} as const

export type CapabilityCode = (typeof CAPABILITY_CODES)[CapabilityId]
export type CapabilityInput = CapabilityId | CapabilityCode | string

export interface CapabilityDefinition {
  id: CapabilityId
  code: CapabilityCode
  label: string
  summary: string
  requires: readonly CapabilityId[]
  aliases: readonly string[]
  service: string | null
  routes: readonly string[]
  commands: readonly string[]
  mcpTools: readonly string[]
  events: readonly string[]
}

export const CAPABILITY_DEFINITIONS: readonly CapabilityDefinition[] = [
  {
    id: "foundation",
    code: "001",
    label: "Socle et configuration",
    summary: "Noyau, configuration validée, adaptateur, plugin Raiton, diagnostic et cycle de vie.",
    requires: [],
    aliases: ["core", "socle", "base"],
    service: "I18nKernel",
    routes: ["/i18n/health"],
    commands: ["init", "doctor", "capabilities", "generate"],
    mcpTools: [],
    events: ["I18nStarted", "I18nInstallationCompleted"],
  },
  {
    id: "catalogs",
    code: "002",
    label: "Catalogues typés",
    summary: "Catalogues par namespace, locale et version, avec messages, traductions et types générés.",
    requires: ["foundation"],
    aliases: ["catalog", "messages", "translations"],
    service: "CatalogService",
    routes: ["/i18n/locales", "/i18n/namespaces", "/i18n/catalogs", "/i18n/catalogs/publish", "/i18n/messages"],
    commands: ["sync", "extract"],
    mcpTools: ["i18n.catalog", "i18n.locales"],
    events: ["I18nLocaleRegistered", "I18nNamespaceDeclared", "I18nCatalogPublished", "I18nMessageMissing"],
  },
  {
    id: "icu",
    code: "003",
    label: "Messages ICU",
    summary: "Pluriels, genres, dates, nombres et formats avec validation et mode strict.",
    requires: ["catalogs"],
    aliases: ["message-format", "plurals", "formatting"],
    service: "IcuService",
    routes: ["/i18n/translate", "/i18n/format"],
    commands: ["translate"],
    mcpTools: ["i18n.translate"],
    events: ["I18nMessageRendered", "I18nMessageInvalid", "I18nVariableMissing"],
  },
  {
    id: "negotiation",
    code: "004",
    label: "Négociation de locale",
    summary: "Accept-Language, préférences, fallback et traçabilité de la décision.",
    requires: ["catalogs"],
    aliases: ["locale-negotiation", "accept-language", "fallback"],
    service: "NegotiationService",
    routes: ["/i18n/negotiate"],
    commands: ["negotiate"],
    mcpTools: ["i18n.locales"],
    events: ["I18nLocaleNegotiated"],
  },
  {
    id: "tenant-overrides",
    code: "005",
    label: "Surcharges tenant",
    summary: "Surcharges par tenant, organisation ou marque, avec priorité, validation et traçabilité.",
    requires: ["catalogs"],
    aliases: ["overrides", "tenant", "branding"],
    service: "TenantOverrideService",
    routes: ["/i18n/overrides", "/i18n/overrides/declare", "/i18n/overrides/delete"],
    commands: ["override"],
    mcpTools: ["i18n.catalog"],
    events: ["I18nOverrideDeclared", "I18nOverrideRejected", "I18nOverrideDeleted"],
  },
  {
    id: "ci",
    code: "006",
    label: "Contrôle CI",
    summary: "Extraction des clés, détection des clés manquantes, invalides ou obsolètes.",
    requires: ["catalogs"],
    aliases: ["extract", "lint", "validation"],
    service: "CiService",
    routes: ["/i18n/ci/check", "/i18n/ci/extract"],
    commands: ["extract", "doctor"],
    mcpTools: ["i18n.catalog"],
    events: ["I18nCheckCompleted", "I18nCheckFailed"],
  },
]

export const CAPABILITY_BY_ID: Readonly<Record<CapabilityId, CapabilityDefinition>> = Object.fromEntries(
  CAPABILITY_DEFINITIONS.map(definition => [definition.id, definition]),
) as Record<CapabilityId, CapabilityDefinition>

export const CAPABILITY_BY_CODE: Readonly<Record<string, CapabilityDefinition>> = Object.fromEntries(
  CAPABILITY_DEFINITIONS.map(definition => [definition.code, definition]),
) as Record<string, CapabilityDefinition>

/** Capabilities with a working implementation in this revision. */
export const IMPLEMENTED_CAPABILITIES: readonly CapabilityId[] = [...CAPABILITIES]

// ---------------------------------------------------------------------------
// Common value objects
// ---------------------------------------------------------------------------

export type I18nMode = "single" | "multi"
export type TextDirection = "ltr" | "rtl"
export type CatalogStatus = "draft" | "active" | "deprecated" | "archived"
export type TranslationStatus = "draft" | "reviewed" | "approved" | "stale"
export type OverrideScope = "tenant" | "organization" | "brand"
export type OverrideStatus = "active" | "disabled"
export type MissingPolicy = "error" | "fallback" | "key"
export type NegotiationStrategy = "header" | "preference" | "hybrid"

export interface I18nActor {
  actorId?: string
  tenantId?: string
  scopes?: readonly string[]
  correlationId?: string
}

export interface I18nEventContext {
  tenantId?: string
  actorId?: string
  correlationId?: string
}

export interface I18nFilterContext {
  tenantId?: string
  actor?: I18nActor
}

export interface LocaleFormats {
  date: string
  number: string
  currency: string
  timeZone: string
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------

export interface Locale {
  code: string
  name: string
  nativeName: string
  direction: TextDirection
  enabled: boolean
  fallback: string[]
  formats: LocaleFormats
  createdAt: string
  updatedAt: string
}

export interface Namespace {
  id: string
  name: string
  owner: string
  version: string
  loadPolicy: "eager" | "lazy"
  description?: string
  tenantId?: string
  createdAt: string
  updatedAt: string
}

export interface Catalog {
  id: string
  tenantId?: string
  namespace: string
  locale: string
  version: string
  status: CatalogStatus
  checksum: string
  messageCount: number
  source?: string
  publishedAt?: string
  createdAt: string
  updatedAt: string
}

export interface Message {
  id: string
  namespace: string
  key: string
  source: string
  description?: string
  context?: string
  variables: string[]
  formats: string[]
  createdAt: string
  updatedAt: string
}

export interface Translation {
  id: string
  messageId: string
  namespace: string
  key: string
  locale: string
  value: string
  status: TranslationStatus
  author?: string
  catalogVersion: string
  tenantId?: string
  createdAt: string
  updatedAt: string
}

export interface TenantOverride {
  id: string
  tenantId: string
  scope: OverrideScope
  scopeId: string
  namespace: string
  key: string
  locale: string
  value: string
  priority: number
  version: string
  status: OverrideStatus
  validFrom?: string
  validUntil?: string
  author?: string
  createdAt: string
  updatedAt: string
}

export interface I18nAuditEntry {
  id: string
  tenantId?: string
  action: string
  actorId?: string
  correlationId?: string
  resource: string
  resourceId?: string
  outcome: "success" | "failure" | "denied"
  detail?: Record<string, unknown>
  createdAt: string
}

// ---------------------------------------------------------------------------
// Filter contracts
// ---------------------------------------------------------------------------

export interface LocaleFilter {
  enabled?: boolean
}

export interface CatalogFilter {
  tenantId?: string
  namespace?: string
  locale?: string
  status?: CatalogStatus
  version?: string
}

export interface MessageFilter {
  namespace?: string
  key?: string
  search?: string
}

export interface TranslationFilter {
  tenantId?: string
  namespace?: string
  locale?: string
  messageId?: string
  key?: string
  status?: TranslationStatus
}

export interface OverrideFilter {
  tenantId?: string
  scope?: OverrideScope
  scopeId?: string
  namespace?: string
  key?: string
  locale?: string
  status?: OverrideStatus
}

export interface AuditFilter {
  tenantId?: string
  action?: string
  actorId?: string
  limit?: number
}

// ---------------------------------------------------------------------------
// Rendering and negotiation
// ---------------------------------------------------------------------------

export type MessageVariables = Record<string, unknown>

export interface RenderOptions {
  locale: string
  namespace?: string
  tenantId?: string
  scope?: OverrideScope
  scopeId?: string
  variables?: MessageVariables
  strict?: boolean
  fallback?: boolean
  actor?: I18nActor
}

export interface RenderTrace {
  requestedLocale: string
  effectiveLocale: string
  fallbackUsed: boolean
  chain: string[]
  source: "translation" | "override" | "source" | "missing"
  overrideId?: string
  version?: string
}

export interface RenderResult {
  key: string
  namespace: string
  value: string
  locale: string
  trace: RenderTrace
  missing: string[]
}

export interface NegotiationOptions {
  acceptLanguage?: string
  preferred?: string[]
  tenantId?: string
  strategy?: NegotiationStrategy
  fallback?: boolean
}

export interface NegotiationResult {
  locale: string
  requested: string[]
  supported: string[]
  matched: boolean
  source: "preference" | "header" | "default"
  reason: string
  chain: string[]
}

export interface FormattedValue {
  key: string
  locale: string
  kind: "number" | "date" | "currency" | "relative"
  value: string
  format: string
}

// ---------------------------------------------------------------------------
// CI and catalog payloads
// ---------------------------------------------------------------------------

export interface CatalogMessageInput {
  key: string
  value: string
  description?: string
  context?: string
  variables?: string[]
  status?: TranslationStatus
}

export interface CatalogInput {
  namespace: string
  locale: string
  version?: string
  status?: CatalogStatus
  source?: string
  messages: CatalogMessageInput[]
  tenantId?: string
}

export interface CatalogPublishResult {
  catalog: Catalog
  messages: number
  translations: number
  created: number
  updated: number
  warnings: I18nFinding[]
}

export interface ExtractInput {
  namespace: string
  /** Source files or raw snippets to scan. */
  files?: Array<{path: string; content: string}>
  patterns?: string[]
  tenantId?: string
}

export interface ExtractResult {
  keys: string[]
  byFile: Record<string, string[]>
  missing: I18nFinding[]
  invalid: I18nFinding[]
}

export type FindingSeverity = "error" | "warning" | "info"

export interface I18nFinding {
  code: string
  severity: FindingSeverity
  message: string
  namespace?: string
  locale?: string
  key?: string
  file?: string
  remediation?: string
}

export interface CiCheckInput {
  namespace?: string
  locale?: string
  keys?: string[]
  files?: Array<{path: string; content: string}>
  obsoleteAfterDays?: number
  tenantId?: string
}

export interface CiCheckResult {
  status: "pass" | "warn" | "fail"
  checked: number
  missing: I18nFinding[]
  invalid: I18nFinding[]
  obsolete: I18nFinding[]
  findings: I18nFinding[]
}

export interface OverrideInput {
  tenantId: string
  scope?: OverrideScope
  scopeId?: string
  namespace: string
  key: string
  locale: string
  value: string
  priority?: number
  version?: string
  status?: OverrideStatus
  validFrom?: string
  validUntil?: string
  actor?: I18nActor
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface I18nConfigInput {
  mode?: I18nMode
  capabilities?: CapabilityInput[]
  defaultLocale?: string
  supportedLocales?: string[]
  fallback?: Record<string, string[]>
  paths?: {
    catalogs?: string
    extraction?: string[]
    ignore?: string[]
  }
  missing?: MissingPolicy
  strict?: boolean
  negotiation?: {
    strategy?: NegotiationStrategy
    respectQuality?: boolean
    preferUser?: boolean
  }
  cache?: {
    enabled?: boolean
    ttlSeconds?: number
    maxEntries?: number
  }
  overrides?: {
    enabled?: boolean
    maxPriority?: number
    requireActiveWindow?: boolean
  }
  ci?: {
    failOnMissing?: boolean
    failOnInvalid?: boolean
    failOnObsolete?: boolean
    obsoleteAfterDays?: number
  }
  formats?: {
    date?: string
    number?: string
    currency?: string
    timeZone?: string
  }
  persistence?: {
    orm?: string | null
    dialect?: string
    directory?: string
  }
}

export interface I18nConfig {
  mode: I18nMode
  capabilities: CapabilityId[]
  defaultLocale: string
  supportedLocales: string[]
  fallback: Record<string, string[]>
  paths: {
    catalogs: string
    extraction: string[]
    ignore: string[]
  }
  missing: MissingPolicy
  strict: boolean
  negotiation: {
    strategy: NegotiationStrategy
    respectQuality: boolean
    preferUser: boolean
  }
  cache: {
    enabled: boolean
    ttlSeconds: number
    maxEntries: number
  }
  overrides: {
    enabled: boolean
    maxPriority: number
    requireActiveWindow: boolean
  }
  ci: {
    failOnMissing: boolean
    failOnInvalid: boolean
    failOnObsolete: boolean
    obsoleteAfterDays: number
  }
  formats: {
    date: string
    number: string
    currency: string
    timeZone: string
  }
  persistence: {
    orm: string | null
    dialect: string
    directory: string
  }
}

// ---------------------------------------------------------------------------
// Adapter contract (ORM-agnostic)
// ---------------------------------------------------------------------------

export interface I18nAdapter {
  readonly name: string
  readonly capabilities: readonly string[]

  saveLocale(locale: Locale): Promise<void>
  getLocale(code: string): Promise<Locale | null>
  listLocales(filter?: LocaleFilter): Promise<Locale[]>
  deleteLocale(code: string): Promise<void>

  saveNamespace(namespace: Namespace): Promise<void>
  getNamespace(id: string): Promise<Namespace | null>
  findNamespace(name: string): Promise<Namespace | null>
  listNamespaces(): Promise<Namespace[]>

  saveCatalog(catalog: Catalog): Promise<void>
  getCatalog(id: string): Promise<Catalog | null>
  findCatalog(namespace: string, locale: string, tenantId?: string): Promise<Catalog | null>
  listCatalogs(filter?: CatalogFilter): Promise<Catalog[]>
  deleteCatalog(id: string): Promise<void>

  saveMessage(message: Message): Promise<void>
  getMessage(id: string): Promise<Message | null>
  findMessage(namespace: string, key: string): Promise<Message | null>
  listMessages(filter?: MessageFilter): Promise<Message[]>

  saveTranslation(translation: Translation): Promise<void>
  getTranslation(id: string): Promise<Translation | null>
  findTranslation(messageId: string, locale: string, tenantId?: string): Promise<Translation | null>
  listTranslations(filter?: TranslationFilter): Promise<Translation[]>

  saveOverride(override: TenantOverride): Promise<void>
  getOverride(id: string): Promise<TenantOverride | null>
  listOverrides(filter?: OverrideFilter): Promise<TenantOverride[]>
  deleteOverride(id: string): Promise<void>

  appendAudit(entry: I18nAuditEntry): Promise<void>
  listAudit(filter?: AuditFilter): Promise<I18nAuditEntry[]>
}

// ---------------------------------------------------------------------------
// Hooks, health and module surface
// ---------------------------------------------------------------------------

export type MissingTranslationHook = (input: {
  namespace: string
  key: string
  locale: string
  tenantId?: string
}) => void | Promise<void>

export interface I18nModuleHooks {
  onMissing?: MissingTranslationHook
  onCatalogPublished?: (catalog: Catalog) => void | Promise<void>
}

export interface I18nHealthCheck {
  name: string
  status: "pass" | "warn" | "fail"
  message: string
  remediation?: string
}

export interface I18nHealthReport {
  status: "healthy" | "degraded" | "unhealthy"
  mode: I18nMode
  adapter: string
  defaultLocale: string
  capabilities: CapabilityId[]
  contractVersion: string
  migrations: {applied: number; pending: string[]}
  counts: {
    locales: number
    namespaces: number
    catalogs: number
    messages: number
    translations: number
    overrides: number
  }
  checks: I18nHealthCheck[]
}
