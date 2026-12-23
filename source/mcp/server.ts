import {Hookable, McpArg, McpServer, McpTool} from "raiton/framework"
import type {NegotiationStrategy, OverrideScope} from "../types.ts"
import {I18nRuntime} from "../kernel.ts"

function kernel() {
  return I18nRuntime.require()
}

/**
 * MCP surface of @raiton/i18n.
 *
 * Tools declare scopes and audit annotations. They delegate to the same kernel
 * services as HTTP, CLI and Studio: authorization, tenant resolution and
 * fallback are not reimplemented here.
 */
@Hookable()
@McpServer({
  name: "i18n",
  version: "0.1.0-beta.3",
  path: "/__raiton/mcp/i18n",
  description: "Internationalisation : catalogues, ICU, négociation, surcharges tenant et contrôle CI.",
  exposeDestructive: false,
  rateLimitPerMinute: 120,
})
export class I18nMcpServer {
  @McpTool({
    name: "i18n.translate",
    description: "Rend un message ICU pour une locale, un namespace et un contexte.",
    scopes: ["i18n:translate"],
    annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true},
  })
  async translate(
    @McpArg("key", "Clé du message") key: string,
    @McpArg({name: "locale", description: "Locale demandée", required: false}) locale?: string,
    @McpArg({name: "namespace", description: "Namespace", required: false}) namespace?: string,
    @McpArg({name: "variables", description: "Variables ICU (objet)", required: false}) variables?: Record<string, unknown>,
    @McpArg({name: "tenantId", description: "Tenant", required: false}) tenantId?: string,
  ) {
    return kernel().translations.translate(key, {
      locale: locale ?? kernel().config.defaultLocale,
      namespace,
      variables,
      tenantId,
    })
  }

  @McpTool({
    name: "i18n.catalog",
    description: "Liste, valide ou contrôle les catalogues et leurs clés.",
    scopes: ["i18n:catalog:read"],
    annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true},
  })
  async catalog(
    @McpArg({name: "namespace", description: "Namespace", required: false}) namespace?: string,
    @McpArg({name: "locale", description: "Locale", required: false}) locale?: string,
    @McpArg({name: "check", description: "Exécute le contrôle CI", required: false}) check?: boolean,
    @McpArg({name: "tenantId", description: "Tenant", required: false}) tenantId?: string,
  ) {
    if (check) return kernel().ci.check({namespace, locale, tenantId})
    return kernel().catalog.listCatalogs({namespace, locale, tenantId})
  }

  @McpTool({
    name: "i18n.locales",
    description: "Liste les locales, chaînes de fallback et formats.",
    scopes: ["i18n:read"],
    annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true},
  })
  async locales() {
    return kernel().catalog.listLocales()
  }

  @McpTool({
    name: "i18n.negotiate",
    description: "Négocie la locale effective depuis Accept-Language et les préférences.",
    scopes: ["i18n:read"],
    annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true},
  })
  async negotiate(
    @McpArg({name: "acceptLanguage", description: "En-tête Accept-Language", required: false}) acceptLanguage?: string,
    @McpArg({name: "preferred", description: "Préférences utilisateur", required: false}) preferred?: string[],
    @McpArg({name: "strategy", description: "header, preference ou hybrid", required: false}) strategy?: string,
    @McpArg({name: "tenantId", description: "Tenant", required: false}) tenantId?: string,
  ) {
    return kernel().negotiation.negotiate({
      acceptLanguage,
      preferred,
      strategy: strategy as NegotiationStrategy | undefined,
      tenantId,
    })
  }

  @McpTool({
    name: "i18n.override",
    description: "Déclare ou liste une surcharge tenant validée.",
    scopes: ["i18n:override:write"],
    annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: false},
  })
  async override(
    @McpArg("tenantId", "Tenant de la surcharge") tenantId: string,
    @McpArg("namespace", "Namespace") namespace: string,
    @McpArg("key", "Clé du message") key: string,
    @McpArg("locale", "Locale") locale: string,
    @McpArg({name: "value", description: "Valeur ICU", required: false}) value?: string,
    @McpArg({name: "scope", description: "tenant, organization ou brand", required: false}) scope?: string,
    @McpArg({name: "priority", description: "Priorité", required: false}) priority?: number,
  ) {
    if (!value) return kernel().overrides.list({tenantId, namespace, key, locale})
    return kernel().overrides.declare({
      tenantId,
      namespace,
      key,
      locale,
      value,
      scope: scope as OverrideScope | undefined,
      priority,
    })
  }
}
