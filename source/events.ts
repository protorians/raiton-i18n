import {defineEvent, t} from "raiton/contracts"

const envelope = {
  eventId: t.string(),
  occurredAt: t.string(),
  tenantId: t.optional(t.string()),
  actorId: t.optional(t.string()),
  correlationId: t.optional(t.string()),
}

export const I18nInstallationCompleted = defineEvent({
  name: "i18n.installation.completed",
  version: 1,
  payload: t.object({
    ...envelope,
    mode: t.string(),
    capabilities: t.array(t.string()),
    adapter: t.string(),
    defaultLocale: t.string(),
  }),
})

export const I18nStarted = defineEvent({
  name: "i18n.started",
  version: 1,
  payload: t.object({
    ...envelope,
    capabilities: t.array(t.string()),
    adapter: t.string(),
    defaultLocale: t.string(),
  }),
})

export const I18nLocaleRegistered = defineEvent({
  name: "i18n.locale.registered",
  version: 1,
  payload: t.object({
    ...envelope,
    locale: t.string(),
    fallback: t.array(t.string()),
    enabled: t.boolean(),
  }),
})

export const I18nNamespaceDeclared = defineEvent({
  name: "i18n.namespace.declared",
  version: 1,
  payload: t.object({
    ...envelope,
    namespaceId: t.string(),
    name: t.string(),
    owner: t.string(),
    version: t.string(),
  }),
})

export const I18nCatalogPublished = defineEvent({
  name: "i18n.catalog.published",
  version: 1,
  payload: t.object({
    ...envelope,
    catalogId: t.string(),
    namespace: t.string(),
    locale: t.string(),
    version: t.string(),
    messages: t.number(),
    translations: t.number(),
    checksum: t.string(),
  }),
})

export const I18nMessageMissing = defineEvent({
  name: "i18n.message.missing",
  version: 1,
  payload: t.object({
    ...envelope,
    namespace: t.string(),
    key: t.string(),
    requestedLocale: t.string(),
    effectiveLocale: t.string(),
  }),
})

export const I18nMessageRendered = defineEvent({
  name: "i18n.message.rendered",
  version: 1,
  payload: t.object({
    ...envelope,
    namespace: t.string(),
    key: t.string(),
    locale: t.string(),
    effectiveLocale: t.string(),
    fallbackUsed: t.boolean(),
    source: t.string(),
  }),
})

export const I18nMessageInvalid = defineEvent({
  name: "i18n.message.invalid",
  version: 1,
  payload: t.object({
    ...envelope,
    namespace: t.string(),
    key: t.string(),
    locale: t.optional(t.string()),
    reason: t.string(),
  }),
})

export const I18nVariableMissing = defineEvent({
  name: "i18n.variable.missing",
  version: 1,
  payload: t.object({
    ...envelope,
    namespace: t.string(),
    key: t.string(),
    locale: t.string(),
    variables: t.array(t.string()),
  }),
})

export const I18nLocaleNegotiated = defineEvent({
  name: "i18n.locale.negotiated",
  version: 1,
  payload: t.object({
    ...envelope,
    locale: t.string(),
    requested: t.array(t.string()),
    source: t.string(),
    reason: t.string(),
    chain: t.array(t.string()),
  }),
})

export const I18nOverrideDeclared = defineEvent({
  name: "i18n.override.declared",
  version: 1,
  payload: t.object({
    ...envelope,
    overrideId: t.string(),
    scope: t.string(),
    scopeId: t.string(),
    namespace: t.string(),
    key: t.string(),
    locale: t.string(),
    priority: t.number(),
    version: t.string(),
  }),
})

export const I18nOverrideRejected = defineEvent({
  name: "i18n.override.rejected",
  version: 1,
  payload: t.object({
    ...envelope,
    namespace: t.string(),
    key: t.string(),
    locale: t.string(),
    reason: t.string(),
  }),
})

export const I18nOverrideDeleted = defineEvent({
  name: "i18n.override.deleted",
  version: 1,
  payload: t.object({
    ...envelope,
    overrideId: t.string(),
    tenantId: t.string(),
  }),
})

export const I18nCheckCompleted = defineEvent({
  name: "i18n.check.completed",
  version: 1,
  payload: t.object({
    ...envelope,
    status: t.string(),
    checked: t.number(),
    missing: t.number(),
    invalid: t.number(),
    obsolete: t.number(),
  }),
})

export const I18nCheckFailed = defineEvent({
  name: "i18n.check.failed",
  version: 1,
  payload: t.object({
    ...envelope,
    status: t.string(),
    checked: t.number(),
    findings: t.number(),
  }),
})

export const I18N_EVENTS = {
  I18nInstallationCompleted,
  I18nStarted,
  I18nLocaleRegistered,
  I18nNamespaceDeclared,
  I18nCatalogPublished,
  I18nMessageMissing,
  I18nMessageRendered,
  I18nMessageInvalid,
  I18nVariableMissing,
  I18nLocaleNegotiated,
  I18nOverrideDeclared,
  I18nOverrideRejected,
  I18nOverrideDeleted,
  I18nCheckCompleted,
  I18nCheckFailed,
} as const
