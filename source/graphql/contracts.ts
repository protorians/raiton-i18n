/**
 * Optional GraphQL surface metadata.
 *
 * Fields resolve through the same CQRS handlers and guards as REST and MCP; the
 * module never reimplements filtering, tenant resolution or fallback here.
 */
export interface I18nGraphqlField {
  field: string
  type: string
  contract: string
  args: string[]
  sensitive?: boolean
}

export const I18N_GRAPHQL_FIELDS: readonly I18nGraphqlField[] = [
  {field: "locales", type: "LocalePage", contract: "i18n.locale.list", args: ["enabled"]},
  {field: "catalogs", type: "CatalogPage", contract: "i18n.catalog.list", args: ["namespace", "locale", "status"]},
  {field: "messages", type: "MessagePage", contract: "i18n.message.list", args: ["namespace", "search"]},
  {field: "translations", type: "TranslationPage", contract: "i18n.translation.list", args: ["namespace", "locale", "status"]},
  {field: "translate", type: "RenderedMessage", contract: "i18n.translate", args: ["key", "locale", "namespace", "variables"]},
  {field: "negotiate", type: "NegotiationResult", contract: "i18n.negotiate", args: ["acceptLanguage", "preferred"]},
  {field: "overrides", type: "OverridePage", contract: "i18n.override.list", args: ["scope", "namespace", "locale"], sensitive: true},
  {field: "ciCheck", type: "CiCheckResult", contract: "i18n.ci.check", args: ["namespace", "locale"]},
  {field: "health", type: "I18nHealth", contract: "i18n.health", args: []},
]
