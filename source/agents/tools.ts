import {defineTool} from "raiton/framework"
import type {NegotiationStrategy, OverrideScope} from "../types.ts"
import {I18nRuntime} from "../kernel.ts"

function kernel() {
  return I18nRuntime.require()
}

/**
 * Agent tools exposed when @raiton/agents or @raiton/ai is active.
 *
 * They are thin adapters over the same kernel services as REST/CLI and never
 * delegate a translation decision to a model.
 */
export const i18nTranslateTool = defineTool({
  name: "i18n.translate",
  description: "Rend un message ICU pour une locale, un namespace et des variables.",
  scopes: ["i18n:translate"],
  inputSchema: {
    type: "object",
    required: ["key"],
    properties: {
      key: {type: "string"},
      locale: {type: "string"},
      namespace: {type: "string"},
      variables: {type: "object"},
      tenantId: {type: "string"},
    },
  },
  async execute(input) {
    return kernel().translations.translate(String(input.key), {
      locale: String(input.locale ?? kernel().config.defaultLocale),
      namespace: input.namespace as string | undefined,
      variables: input.variables as Record<string, unknown> | undefined,
      tenantId: input.tenantId as string | undefined,
    })
  },
})

export const i18nCatalogTool = defineTool({
  name: "i18n.catalog",
  description: "Liste ou contrôle les catalogues, messages et traductions.",
  scopes: ["i18n:catalog:read"],
  inputSchema: {
    type: "object",
    properties: {
      namespace: {type: "string"},
      locale: {type: "string"},
      tenantId: {type: "string"},
    },
  },
  async execute(input) {
    return kernel().catalog.listCatalogs({
      namespace: input.namespace as string | undefined,
      locale: input.locale as string | undefined,
      tenantId: input.tenantId as string | undefined,
    })
  },
})

export const i18nLocalesTool = defineTool({
  name: "i18n.locales",
  description: "Liste les locales supportées, chaînes de fallback et formats.",
  scopes: ["i18n:read"],
  inputSchema: {type: "object", properties: {}},
  async execute() {
    return kernel().catalog.listLocales()
  },
})

export const i18nNegotiateTool = defineTool({
  name: "i18n.negotiate",
  description: "Négocie la locale effective depuis Accept-Language et les préférences.",
  scopes: ["i18n:read"],
  inputSchema: {
    type: "object",
    properties: {
      acceptLanguage: {type: "string"},
      preferred: {type: "array", items: {type: "string"}},
      strategy: {type: "string"},
      tenantId: {type: "string"},
    },
  },
  async execute(input) {
    return kernel().negotiation.negotiate({
      acceptLanguage: input.acceptLanguage as string | undefined,
      preferred: input.preferred as string[] | undefined,
      strategy: input.strategy as NegotiationStrategy | undefined,
      tenantId: input.tenantId as string | undefined,
    })
  },
})

export const i18nOverrideTool = defineTool({
  name: "i18n.override",
  description: "Déclare une surcharge tenant validée pour une clé et une locale.",
  scopes: ["i18n:override:write"],
  destructive: false,
  inputSchema: {
    type: "object",
    required: ["tenantId", "namespace", "key", "locale", "value"],
    properties: {
      tenantId: {type: "string"},
      namespace: {type: "string"},
      key: {type: "string"},
      locale: {type: "string"},
      value: {type: "string"},
      scope: {type: "string"},
      scopeId: {type: "string"},
      priority: {type: "number"},
    },
  },
  async execute(input) {
    return kernel().overrides.declare({
      tenantId: String(input.tenantId),
      namespace: String(input.namespace),
      key: String(input.key),
      locale: String(input.locale),
      value: String(input.value),
      scope: input.scope as OverrideScope | undefined,
      scopeId: input.scopeId as string | undefined,
      priority: input.priority as number | undefined,
      actor: {actorId: "agent"},
    })
  },
})

export const I18N_AGENT_TOOLS = [
  i18nTranslateTool,
  i18nCatalogTool,
  i18nLocalesTool,
  i18nNegotiateTool,
  i18nOverrideTool,
] as const
