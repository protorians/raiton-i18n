/**
 * Studio resources generated from the public i18n contracts.
 *
 * Studio consumes this metadata instead of owning a second admin UI or a second
 * source of truth. Every action delegates to the same CQRS handler as REST, MCP
 * and the CLI.
 */
export interface I18nStudioResource {
  name: string
  label: string
  contract: string
  list?: string
  detail?: string
  actions: string[]
  sensitive?: boolean
}

export const I18N_STUDIO_RESOURCES: readonly I18nStudioResource[] = [
  {
    name: "locales",
    label: "Locales",
    contract: "i18n.locale.list",
    actions: ["i18n.locale.register"],
  },
  {
    name: "catalogs",
    label: "Catalogues",
    contract: "i18n.catalog.list",
    actions: ["i18n.catalog.publish"],
  },
  {
    name: "messages",
    label: "Messages",
    contract: "i18n.message.list",
    actions: [],
  },
  {
    name: "translations",
    label: "Traductions",
    contract: "i18n.translation.list",
    actions: ["i18n.catalog.publish"],
  },
  {
    name: "translator",
    label: "Prévisualisation",
    contract: "i18n.translate",
    actions: ["i18n.translate", "i18n.format"],
  },
  {
    name: "overrides",
    label: "Surcharges tenant",
    contract: "i18n.override.list",
    actions: ["i18n.override.declare", "i18n.override.delete"],
    sensitive: true,
  },
  {
    name: "ci",
    label: "Contrôle CI",
    contract: "i18n.ci.check",
    actions: ["i18n.ci.check", "i18n.ci.extract"],
  },
  {
    name: "health",
    label: "Diagnostic",
    contract: "i18n.health",
    actions: [],
  },
]
