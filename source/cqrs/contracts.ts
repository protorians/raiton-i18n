import {defineCommand, defineQuery, t} from "raiton/contracts"

const ctx = {
  actorId: t.optional(t.string()),
  tenantId: t.optional(t.string()),
  correlationId: t.optional(t.string()),
}

export const RegisterLocaleCommand = defineCommand({
  name: "i18n.locale.register",
  version: 1,
  payload: t.object({
    code: t.string().min(1),
    name: t.optional(t.string()),
    nativeName: t.optional(t.string()),
    direction: t.optional(t.string()),
    enabled: t.optional(t.boolean()),
    fallback: t.optional(t.array(t.string())),
    formats: t.optional(t.any()),
    ...ctx,
  }),
})

export const DeclareNamespaceCommand = defineCommand({
  name: "i18n.namespace.declare",
  version: 1,
  payload: t.object({
    name: t.string().min(1),
    owner: t.optional(t.string()),
    version: t.optional(t.string()),
    loadPolicy: t.optional(t.string()),
    description: t.optional(t.string()),
    ...ctx,
  }),
})

export const PublishCatalogCommand = defineCommand({
  name: "i18n.catalog.publish",
  version: 1,
  payload: t.object({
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
      variables: t.optional(t.array(t.string())),
      status: t.optional(t.string()),
    })),
    ...ctx,
  }),
})

export const TranslateQuery = defineQuery({
  name: "i18n.translate",
  version: 1,
  payload: t.object({
    key: t.string().min(1),
    locale: t.string().min(1),
    namespace: t.optional(t.string()),
    scope: t.optional(t.string()),
    scopeId: t.optional(t.string()),
    variables: t.optional(t.any()),
    strict: t.optional(t.boolean()),
    ...ctx,
  }),
})

export const FormatQuery = defineQuery({
  name: "i18n.format",
  version: 1,
  payload: t.object({
    kind: t.string(),
    value: t.any(),
    locale: t.string().min(1),
    format: t.optional(t.string()),
  }),
})

export const NegotiateQuery = defineQuery({
  name: "i18n.negotiate",
  version: 1,
  payload: t.object({
    acceptLanguage: t.optional(t.string()),
    preferred: t.optional(t.array(t.string())),
    strategy: t.optional(t.string()),
    fallback: t.optional(t.boolean()),
    ...ctx,
  }),
})

export const ListLocalesQuery = defineQuery({
  name: "i18n.locale.list",
  version: 1,
  payload: t.object({enabled: t.optional(t.boolean())}),
})

export const ListMessagesQuery = defineQuery({
  name: "i18n.message.list",
  version: 1,
  payload: t.object({
    namespace: t.optional(t.string()),
    key: t.optional(t.string()),
    search: t.optional(t.string()),
  }),
})

export const ListCatalogsQuery = defineQuery({
  name: "i18n.catalog.list",
  version: 1,
  payload: t.object({
    namespace: t.optional(t.string()),
    locale: t.optional(t.string()),
    status: t.optional(t.string()),
    ...ctx,
  }),
})

export const ListTranslationsQuery = defineQuery({
  name: "i18n.translation.list",
  version: 1,
  payload: t.object({
    namespace: t.optional(t.string()),
    locale: t.optional(t.string()),
    key: t.optional(t.string()),
    status: t.optional(t.string()),
    ...ctx,
  }),
})

export const DeclareOverrideCommand = defineCommand({
  name: "i18n.override.declare",
  version: 1,
  payload: t.object({
    tenantId: t.string().min(1),
    scope: t.optional(t.string()),
    scopeId: t.optional(t.string()),
    namespace: t.string().min(1),
    key: t.string().min(1),
    locale: t.string().min(1),
    value: t.string().min(1),
    priority: t.optional(t.number()),
    version: t.optional(t.string()),
    status: t.optional(t.string()),
    validFrom: t.optional(t.string()),
    validUntil: t.optional(t.string()),
    actorId: t.optional(t.string()),
    correlationId: t.optional(t.string()),
  }),
})

export const DeleteOverrideCommand = defineCommand({
  name: "i18n.override.delete",
  version: 1,
  payload: t.object({
    overrideId: t.string().min(1),
    tenantId: t.string().min(1),
    actorId: t.optional(t.string()),
    correlationId: t.optional(t.string()),
  }),
})

export const ListOverridesQuery = defineQuery({
  name: "i18n.override.list",
  version: 1,
  payload: t.object({
    tenantId: t.optional(t.string()),
    scope: t.optional(t.string()),
    scopeId: t.optional(t.string()),
    namespace: t.optional(t.string()),
    key: t.optional(t.string()),
    locale: t.optional(t.string()),
    status: t.optional(t.string()),
  }),
})

export const RunCiCheckCommand = defineCommand({
  name: "i18n.ci.check",
  version: 1,
  payload: t.object({
    namespace: t.optional(t.string()),
    locale: t.optional(t.string()),
    keys: t.optional(t.array(t.string())),
    files: t.optional(t.array(t.object({path: t.string(), content: t.string()}))),
    obsoleteAfterDays: t.optional(t.number()),
    ...ctx,
  }),
})

export const ExtractKeysCommand = defineCommand({
  name: "i18n.ci.extract",
  version: 1,
  payload: t.object({
    namespace: t.string().min(1),
    files: t.array(t.object({path: t.string(), content: t.string()})),
    patterns: t.optional(t.array(t.string())),
    ...ctx,
  }),
})

export const I18nHealthQuery = defineQuery({
  name: "i18n.health",
  version: 1,
  payload: t.object({}),
})
