/**
 * Stable public error catalogue.
 *
 * Codes never vary with the existence of a record or a tenant, and are safe to
 * expose to an API client. The message is French by default.
 */
export interface I18nErrorDefinition {
  code: string
  status: number
  message: string
  docsUrl?: string
}

const DOCS = "https://github.com/protorians/raiton-i18n/blob/main/docs/errors.md"

function define(code: string, status: number, message: string): I18nErrorDefinition {
  return {code, status, message, docsUrl: `${DOCS}#${code.toLowerCase()}`}
}

export const I18N_ERRORS = {
  CONFIG_INVALID: define("I18N_CONFIG_INVALID", 500, "La configuration d'internationalisation est invalide."),
  CONTRACT_INCOMPATIBLE: define("I18N_CONTRACT_INCOMPATIBLE", 500, "Le contrat du module est incompatible avec cette version du runtime."),
  CAPABILITY_UNKNOWN: define("I18N_CAPABILITY_UNKNOWN", 500, "La capacité demandée est inconnue."),
  CAPABILITY_DEPENDENCY: define("I18N_CAPABILITY_DEPENDENCY", 500, "Une dépendance de capacité est manquante."),
  CAPABILITY_NOT_IMPLEMENTED: define("I18N_CAPABILITY_NOT_IMPLEMENTED", 501, "Cette capacité n'est pas encore implémentée."),
  CAPABILITY_DISABLED: define("I18N_CAPABILITY_DISABLED", 403, "Cette capacité est désactivée."),
  SECRET_MISSING: define("I18N_SECRET_MISSING", 500, "Un secret requis est absent de l'environnement."),
  ADAPTER_MISSING: define("I18N_ADAPTER_MISSING", 500, "Aucun adaptateur de persistance n'est configuré."),
  ADAPTER_INCOMPLETE: define("I18N_ADAPTER_INCOMPLETE", 500, "L'adaptateur de persistance est incomplet."),
  TENANT_REQUIRED: define("I18N_TENANT_REQUIRED", 403, "Un tenant est requis."),
  TENANT_FORBIDDEN: define("I18N_TENANT_FORBIDDEN", 403, "Accès refusé."),
  PERMISSION_DENIED: define("I18N_PERMISSION_DENIED", 403, "Permission refusée."),
  LOCALE_INVALID: define("I18N_LOCALE_INVALID", 422, "La locale est invalide ou non supportée."),
  LOCALE_NOT_FOUND: define("I18N_LOCALE_NOT_FOUND", 404, "Locale introuvable."),
  DEFAULT_LOCALE_MISSING: define("I18N_DEFAULT_LOCALE_MISSING", 500, "La locale par défaut est absente du catalogue."),
  NAMESPACE_NOT_FOUND: define("I18N_NAMESPACE_NOT_FOUND", 404, "Namespace introuvable."),
  CATALOG_NOT_FOUND: define("I18N_CATALOG_NOT_FOUND", 404, "Catalogue introuvable."),
  CATALOG_CONFLICT: define("I18N_CATALOG_CONFLICT", 409, "Un catalogue actif existe déjà pour ce namespace, cette locale et cette version."),
  CATALOG_INVALID: define("I18N_CATALOG_INVALID", 422, "Le catalogue est invalide."),
  MESSAGE_NOT_FOUND: define("I18N_MESSAGE_NOT_FOUND", 404, "Message introuvable."),
  MESSAGE_INVALID: define("I18N_MESSAGE_INVALID", 422, "Le message ICU est mal formé et a été rejeté."),
  MESSAGE_DUPLICATE: define("I18N_MESSAGE_DUPLICATE", 409, "Deux namespaces ou deux messages déclarent la même clé."),
  TRANSLATION_NOT_FOUND: define("I18N_TRANSLATION_NOT_FOUND", 404, "Traduction introuvable."),
  VARIABLE_MISSING: define("I18N_VARIABLE_MISSING", 422, "Une variable requise est absente du rendu."),
  OVERRIDE_INVALID: define("I18N_OVERRIDE_INVALID", 422, "La surcharge tenant est invalide ou incomplète."),
  OVERRIDE_NOT_FOUND: define("I18N_OVERRIDE_NOT_FOUND", 404, "Surcharge tenant introuvable."),
  OVERRIDE_DISABLED: define("I18N_OVERRIDE_DISABLED", 403, "Les surcharges tenant sont désactivées."),
  CI_FAILED: define("I18N_CI_FAILED", 409, "Le contrôle CI des traductions a échoué."),
  EXTRACTION_FAILED: define("I18N_EXTRACTION_FAILED", 422, "L'extraction des clés a échoué."),
  BUDGET_EXCEEDED: define("I18N_BUDGET_EXCEEDED", 429, "Le quota ou le budget est dépassé."),
} as const

export type I18nErrorCode = (typeof I18N_ERRORS)[keyof typeof I18N_ERRORS]["code"]

export interface I18nErrorDetails {
  [key: string]: unknown
}

export class I18nError extends Error {
  readonly code: string
  readonly status: number
  readonly details: I18nErrorDetails
  readonly docsUrl?: string

  constructor(definition: I18nErrorDefinition, details: I18nErrorDetails = {}) {
    const hint = details.hint ? ` ${String(details.hint)}` : ""
    super(`${definition.message}${hint}`)
    this.name = "I18nError"
    this.code = definition.code
    this.status = definition.status
    this.details = details
    this.docsUrl = definition.docsUrl
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      status: this.status,
      message: this.message,
      details: this.details,
      docsUrl: this.docsUrl,
    }
  }
}

export function isI18nError(error: unknown): error is I18nError {
  return error instanceof I18nError
}

export function toI18nError(error: unknown): I18nError {
  if (isI18nError(error)) return error
  const message = error instanceof Error ? error.message : String(error)
  return new I18nError(I18N_ERRORS.CONFIG_INVALID, {message})
}
