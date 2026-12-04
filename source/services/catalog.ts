import {createHash, randomUUID} from "node:crypto"
import type {
  Catalog,
  CatalogInput,
  CatalogMessageInput,
  CatalogPublishResult,
  CatalogStatus,
  I18nAdapter,
  I18nConfig,
  I18nEventContext,
  I18nFinding,
  Locale,
  Message,
  Namespace,
  TextDirection,
  Translation,
  TranslationStatus,
} from "../types.ts"
import {I18N_ERRORS, I18nError} from "../errors.ts"
import {analyzeTemplate} from "./icu.ts"
import type {I18nAuditService} from "./audit.ts"
import type {I18nHookRegistry} from "./hooks.ts"

export interface CatalogServiceDeps {
  audit: I18nAuditService
  hooks: I18nHookRegistry
  now: () => number
  emit: (name: string, payload: Record<string, unknown>, context?: I18nEventContext) => Promise<void>
}

const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-\d{3})?$/
const TRANSLATION_STATUS: TranslationStatus[] = ["draft", "reviewed", "approved", "stale"]
const CATALOG_STATUS: CatalogStatus[] = ["draft", "active", "deprecated", "archived"]

function checksum(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex")
}

export class CatalogService {
  constructor(
    private readonly adapter: I18nAdapter,
    private readonly config: I18nConfig,
    private readonly deps: CatalogServiceDeps,
  ) {
    void this.ensureDefaultLocale()
  }

  async ensureDefaultLocale(): Promise<Locale> {
    return this.registerLocale({code: this.config.defaultLocale, enabled: true})
  }

  async registerLocale(input: {
    code: string
    name?: string
    nativeName?: string
    direction?: TextDirection
    enabled?: boolean
    fallback?: string[]
    formats?: Partial<Locale["formats"]>
  }): Promise<Locale> {
    const code = String(input.code ?? "").trim()
    if (!LOCALE_PATTERN.test(code)) {
      throw new I18nError(I18N_ERRORS.LOCALE_INVALID, {locale: input.code})
    }
    const now = new Date(this.deps.now()).toISOString()
    const existing = await this.adapter.getLocale(code)
    const fallback = [...new Set((input.fallback ?? this.config.fallback[code] ?? (code === this.config.defaultLocale ? [] : [this.config.defaultLocale])).filter(item => item !== code))]
    for (const item of fallback) {
      if (!LOCALE_PATTERN.test(item)) throw new I18nError(I18N_ERRORS.LOCALE_INVALID, {locale: item})
    }
    const locale: Locale = {
      code,
      name: input.name ?? existing?.name ?? code,
      nativeName: input.nativeName ?? existing?.nativeName ?? code,
      direction: input.direction ?? existing?.direction ?? "ltr",
      enabled: input.enabled ?? existing?.enabled ?? this.config.supportedLocales.includes(code),
      fallback,
      formats: {
        date: input.formats?.date ?? existing?.formats.date ?? this.config.formats.date,
        number: input.formats?.number ?? existing?.formats.number ?? this.config.formats.number,
        currency: input.formats?.currency ?? existing?.formats.currency ?? this.config.formats.currency,
        timeZone: input.formats?.timeZone ?? existing?.formats.timeZone ?? this.config.formats.timeZone,
      },
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await this.adapter.saveLocale(locale)
    await this.deps.audit.record({action: "locale.register", resource: "locale", resourceId: code})
    await this.deps.emit("I18nLocaleRegistered", {locale: code, fallback, enabled: locale.enabled})
    return locale
  }

  async listLocales(enabled?: boolean): Promise<Locale[]> {
    return this.adapter.listLocales(enabled === undefined ? {} : {enabled})
  }

  async getLocale(code: string): Promise<Locale> {
    const locale = await this.adapter.getLocale(code)
    if (!locale) throw new I18nError(I18N_ERRORS.LOCALE_NOT_FOUND, {locale: code})
    return locale
  }

  async declareNamespace(input: {
    name: string
    owner?: string
    version?: string
    loadPolicy?: "eager" | "lazy"
    description?: string
    tenantId?: string
  }): Promise<Namespace> {
    const name = String(input.name ?? "").trim()
    if (!name) throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "namespace"})
    const existing = await this.adapter.findNamespace(name)
    const now = new Date(this.deps.now()).toISOString()
    const namespace: Namespace = {
      id: existing?.id ?? randomUUID(),
      name,
      owner: input.owner ?? existing?.owner ?? "application",
      version: input.version ?? existing?.version ?? "1.0.0",
      loadPolicy: input.loadPolicy ?? existing?.loadPolicy ?? "eager",
      description: input.description ?? existing?.description,
      tenantId: input.tenantId ?? existing?.tenantId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await this.adapter.saveNamespace(namespace)
    await this.deps.audit.record({action: "namespace.declare", resource: "namespace", resourceId: namespace.id})
    await this.deps.emit("I18nNamespaceDeclared", {
      namespaceId: namespace.id,
      name: namespace.name,
      owner: namespace.owner,
      version: namespace.version,
    })
    return namespace
  }

  async listNamespaces(): Promise<Namespace[]> {
    return this.adapter.listNamespaces()
  }

  async publish(input: CatalogInput): Promise<CatalogPublishResult> {
    if (!input || typeof input !== "object") {
      throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "catalog"})
    }
    const namespaceName = String(input.namespace ?? "").trim()
    const localeCode = String(input.locale ?? "").trim()
    if (!namespaceName) throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "namespace"})
    if (!LOCALE_PATTERN.test(localeCode)) throw new I18nError(I18N_ERRORS.LOCALE_INVALID, {locale: localeCode})
    if (!this.config.supportedLocales.includes(localeCode)) {
      throw new I18nError(I18N_ERRORS.LOCALE_INVALID, {
        locale: localeCode,
        supported: this.config.supportedLocales,
      })
    }
    if (!Array.isArray(input.messages) || input.messages.length === 0) {
      throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "messages", reason: "empty"})
    }
    const seen = new Set<string>()
    const warnings: I18nFinding[] = []
    for (const message of input.messages) this.validateMessageInput(message, seen, warnings)

    const locale = await this.adapter.getLocale(localeCode) ?? await this.registerLocale({code: localeCode})
    let namespace = await this.adapter.findNamespace(namespaceName)
    if (!namespace) {
      namespace = await this.declareNamespace({name: namespaceName, tenantId: input.tenantId})
    }

    const version = String(input.version ?? "1.0.0").trim()
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
      throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "version", value: version})
    }
    const status = (input.status ?? "active") as CatalogStatus
    if (!CATALOG_STATUS.includes(status)) {
      throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "status", value: status})
    }
    const digest = checksum([...input.messages].sort((left, right) => left.key.localeCompare(right.key)))
    const existing = await this.adapter.findCatalog(namespaceName, localeCode, input.tenantId)
    if (existing && existing.version === version && existing.checksum !== digest) {
      throw new I18nError(I18N_ERRORS.CATALOG_CONFLICT, {
        namespace: namespaceName,
        locale: localeCode,
        version,
        hint: "Incrémentez la version du catalogue ou publiez un brouillon.",
      })
    }

    const now = new Date(this.deps.now()).toISOString()
    let created = 0
    let updated = 0
    let translationCount = 0
    for (const entry of input.messages) {
      const existingMessage = await this.adapter.findMessage(namespaceName, entry.key)
      const analysis = analyzeTemplate(entry.value)
      const message: Message = {
        id: existingMessage?.id ?? randomUUID(),
        namespace: namespaceName,
        key: entry.key,
        source: localeCode === this.config.defaultLocale ? entry.value : existingMessage?.source ?? entry.value,
        description: entry.description ?? existingMessage?.description,
        context: entry.context ?? existingMessage?.context,
        variables: [...new Set([...(existingMessage?.variables ?? []), ...analysis.variables])],
        formats: [...new Set([...(existingMessage?.formats ?? []), ...analysis.formats])],
        createdAt: existingMessage?.createdAt ?? now,
        updatedAt: now,
      }
      if (existingMessage) updated += 1
      else created += 1
      await this.adapter.saveMessage(message)

      const previousTranslation = await this.adapter.findTranslation(message.id, localeCode, input.tenantId)
      const translation: Translation = {
        id: previousTranslation?.id ?? randomUUID(),
        messageId: message.id,
        namespace: namespaceName,
        key: entry.key,
        locale: localeCode,
        value: entry.value,
        status: entry.status ?? previousTranslation?.status ?? "draft",
        author: previousTranslation?.author,
        catalogVersion: version,
        tenantId: input.tenantId,
        createdAt: previousTranslation?.createdAt ?? now,
        updatedAt: now,
      }
      await this.adapter.saveTranslation(translation)
      translationCount += 1
    }

    const catalog: Catalog = {
      id: existing?.id ?? randomUUID(),
      tenantId: input.tenantId,
      namespace: namespaceName,
      locale: localeCode,
      version,
      status,
      checksum: digest,
      messageCount: input.messages.length,
      source: input.source,
      publishedAt: status === "active" ? now : existing?.publishedAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await this.adapter.saveCatalog(catalog)
    await this.deps.audit.record({
      action: "catalog.publish",
      resource: "catalog",
      resourceId: catalog.id,
      detail: {namespace: namespaceName, locale: localeCode, version, messages: input.messages.length},
      context: {tenantId: input.tenantId},
    })
    await this.deps.hooks.catalogPublished(catalog)
    await this.deps.emit("I18nCatalogPublished", {
      catalogId: catalog.id,
      namespace: namespaceName,
      locale: localeCode,
      version,
      messages: input.messages.length,
      translations: translationCount,
      checksum: digest,
    }, {tenantId: input.tenantId})
    if (warnings.length > 0) {
      await this.deps.emit("I18nCheckCompleted", {
        status: "warn",
        checked: input.messages.length,
        missing: 0,
        invalid: 0,
        obsolete: warnings.length,
      }, {tenantId: input.tenantId})
    }
    return {catalog, messages: input.messages.length, translations: translationCount, created, updated, warnings}
  }

  async listCatalogs(filter: Parameters<I18nAdapter["listCatalogs"]>[0] = {}): Promise<Catalog[]> {
    return this.adapter.listCatalogs(filter)
  }

  async listMessages(filter: Parameters<I18nAdapter["listMessages"]>[0] = {}): Promise<Message[]> {
    return this.adapter.listMessages(filter)
  }

  async listTranslations(filter: Parameters<I18nAdapter["listTranslations"]>[0] = {}): Promise<Translation[]> {
    return this.adapter.listTranslations(filter)
  }

  fallbackChain(locale: string): string[] {
    const chain: string[] = []
    const visit = (code: string, depth: number): void => {
      if (depth > 8 || chain.includes(code)) return
      chain.push(code)
      const configured = this.config.fallback[code] ?? []
      for (const next of configured) visit(next, depth + 1)
      if (code !== this.config.defaultLocale) visit(this.config.defaultLocale, depth + 1)
    }
    visit(locale, 0)
    return chain
  }

  async resolve(
    namespace: string,
    key: string,
    locale: string,
    tenantId?: string,
  ): Promise<{
    value: string
    locale: string
    chain: string[]
    fallbackUsed: boolean
    source: "translation" | "source" | "missing"
    message: Message | null
  }> {
    const message = await this.adapter.findMessage(namespace, key)
    const chain = this.fallbackChain(locale)
    if (message) {
      for (const candidate of chain) {
        const translation = await this.adapter.findTranslation(message.id, candidate, tenantId)
        if (translation && translation.value.trim()) {
          return {
            value: translation.value,
            locale: candidate,
            chain,
            fallbackUsed: candidate !== locale,
            source: "translation",
            message,
          }
        }
      }
      return {
        value: message.source,
        locale: this.config.defaultLocale,
        chain,
        fallbackUsed: locale !== this.config.defaultLocale,
        source: "source",
        message,
      }
    }
    return {value: key, locale: this.config.defaultLocale, chain, fallbackUsed: locale !== this.config.defaultLocale, source: "missing", message: null}
  }

  private validateMessageInput(
    entry: CatalogMessageInput,
    seen: Set<string>,
    warnings: I18nFinding[],
  ): void {
    const key = String(entry?.key ?? "").trim()
    if (!key) throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "messages.key"})
    if (seen.has(key)) throw new I18nError(I18N_ERRORS.MESSAGE_DUPLICATE, {key})
    seen.add(key)
    if (typeof entry.value !== "string" || !entry.value.length) {
      throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {key, reason: "empty"})
    }
    if (entry.status && !TRANSLATION_STATUS.includes(entry.status)) {
      throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {field: "messages.status", value: entry.status})
    }
    const analysis = analyzeTemplate(entry.value)
    if (!analysis.valid) {
      throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {key, reason: analysis.error})
    }
    if (entry.variables) {
      for (const variable of entry.variables) {
        if (!analysis.variables.includes(variable)) {
          warnings.push({
            code: "I18N_VARIABLE_UNUSED",
            severity: "warning",
            message: `La variable ${variable} est déclarée mais absente du message.`,
            key,
          })
        }
      }
    }
  }
}
