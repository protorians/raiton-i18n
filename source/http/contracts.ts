import {t} from "raiton/contracts"

const actor = {
  actorId: t.optional(t.string()),
  correlationId: t.optional(t.string()),
}

const tenant = {tenantId: t.optional(t.string())}

export const RegisterLocaleBody = t.object({
  code: t.string().min(1),
  name: t.optional(t.string()),
  nativeName: t.optional(t.string()),
  direction: t.optional(t.string()),
  enabled: t.optional(t.boolean()),
  fallback: t.optional(t.array(t.string())),
  ...tenant,
  ...actor,
})

export const PublishCatalogBody = t.object({
  namespace: t.string().min(1),
  locale: t.string().min(1),
  version: t.optional(t.string()),
  status: t.optional(t.string()),
  source: t.optional(t.string()),
  messages: t.array(t.object({
    key: t.string().min(1),
    value: t.string(),
    description: t.optional(t.string()),
    context: t.optional(t.string()),
    status: t.optional(t.string()),
  })),
  ...tenant,
  ...actor,
})

export const TranslateBody = t.object({
  key: t.string().min(1),
  locale: t.string().min(1),
  namespace: t.optional(t.string()),
  variables: t.optional(t.any()),
  strict: t.optional(t.boolean()),
  scope: t.optional(t.string()),
  scopeId: t.optional(t.string()),
  ...tenant,
  ...actor,
})

export const NegotiateBody = t.object({
  acceptLanguage: t.optional(t.string()),
  preferred: t.optional(t.array(t.string())),
  strategy: t.optional(t.string()),
  ...tenant,
})

export const OverrideBody = t.object({
  tenantId: t.string().min(1),
  scope: t.optional(t.string()),
  scopeId: t.optional(t.string()),
  namespace: t.string().min(1),
  key: t.string().min(1),
  locale: t.string().min(1),
  value: t.string().min(1),
  priority: t.optional(t.number()),
  validFrom: t.optional(t.string()),
  validUntil: t.optional(t.string()),
  ...actor,
})

export const CiCheckBody = t.object({
  namespace: t.optional(t.string()),
  locale: t.optional(t.string()),
  keys: t.optional(t.array(t.string())),
  obsoleteAfterDays: t.optional(t.number()),
  ...tenant,
})

export const ExtractBody = t.object({
  namespace: t.string().min(1),
  files: t.array(t.object({path: t.string(), content: t.string()})),
  patterns: t.optional(t.array(t.string())),
  ...tenant,
})

export const LocaleOutput = t.object({
  code: t.string(),
  name: t.string(),
  nativeName: t.string(),
  direction: t.string(),
  enabled: t.boolean(),
  fallback: t.array(t.string()),
  formats: t.any(),
  createdAt: t.string(),
  updatedAt: t.string(),
})

export const CatalogOutput = t.object({
  id: t.string(),
  tenantId: t.optional(t.string()),
  namespace: t.string(),
  locale: t.string(),
  version: t.string(),
  status: t.string(),
  checksum: t.string(),
  messageCount: t.number(),
  publishedAt: t.optional(t.string()),
  createdAt: t.string(),
  updatedAt: t.string(),
})

export const MessageOutput = t.object({
  id: t.string(),
  namespace: t.string(),
  key: t.string(),
  source: t.string(),
  description: t.optional(t.string()),
  variables: t.array(t.string()),
  formats: t.array(t.string()),
  createdAt: t.string(),
  updatedAt: t.string(),
})

export const RenderOutput = t.object({
  key: t.string(),
  namespace: t.string(),
  value: t.string(),
  locale: t.string(),
  trace: t.any(),
  missing: t.array(t.string()),
})

export const OverrideOutput = t.object({
  id: t.string(),
  tenantId: t.string(),
  scope: t.string(),
  scopeId: t.string(),
  namespace: t.string(),
  key: t.string(),
  locale: t.string(),
  value: t.string(),
  priority: t.number(),
  version: t.string(),
  status: t.string(),
  createdAt: t.string(),
  updatedAt: t.string(),
})

export const HealthOutput = t.object({
  status: t.string(),
  mode: t.string(),
  adapter: t.string(),
  defaultLocale: t.string(),
  capabilities: t.array(t.string()),
  contractVersion: t.string(),
  migrations: t.any(),
  counts: t.any(),
  checks: t.array(t.any()),
})

export interface I18nHttpContract {
  method: "GET" | "POST" | "DELETE"
  path: string
  scopes: readonly string[]
  body?: unknown
  output?: unknown
}

export const I18N_HTTP_CONTRACTS = {
  health: {method: "GET", path: "/i18n/health", scopes: ["i18n:read"], output: HealthOutput},
  locales: {method: "GET", path: "/i18n/locales", scopes: ["i18n:read"], output: t.array(LocaleOutput)},
  registerLocale: {method: "POST", path: "/i18n/locales", scopes: ["i18n:locale:write"], body: RegisterLocaleBody, output: LocaleOutput},
  namespaces: {method: "GET", path: "/i18n/namespaces", scopes: ["i18n:catalog:read"]},
  catalogs: {method: "GET", path: "/i18n/catalogs", scopes: ["i18n:catalog:read"], output: t.array(CatalogOutput)},
  publishCatalog: {method: "POST", path: "/i18n/catalogs/publish", scopes: ["i18n:catalog:write"], body: PublishCatalogBody, output: t.any()},
  messages: {method: "GET", path: "/i18n/messages", scopes: ["i18n:catalog:read"], output: t.array(MessageOutput)},
  translate: {method: "POST", path: "/i18n/translate", scopes: ["i18n:translate"], body: TranslateBody, output: RenderOutput},
  negotiate: {method: "POST", path: "/i18n/negotiate", scopes: ["i18n:read"], body: NegotiateBody, output: t.any()},
  overrides: {method: "GET", path: "/i18n/overrides", scopes: ["i18n:override:read"], output: t.array(OverrideOutput)},
  declareOverride: {method: "POST", path: "/i18n/overrides/declare", scopes: ["i18n:override:write"], body: OverrideBody, output: OverrideOutput},
  deleteOverride: {method: "DELETE", path: "/i18n/overrides/delete", scopes: ["i18n:override:write"]},
  ciCheck: {method: "POST", path: "/i18n/ci/check", scopes: ["i18n:ci:run"], body: CiCheckBody, output: t.any()},
  ciExtract: {method: "POST", path: "/i18n/ci/extract", scopes: ["i18n:ci:run"], body: ExtractBody, output: t.any()},
} as const satisfies Record<string, I18nHttpContract>
