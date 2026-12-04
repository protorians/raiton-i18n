import type {
  AuditFilter,
  Catalog,
  CatalogFilter,
  I18nAdapter,
  I18nAuditEntry,
  Locale,
  LocaleFilter,
  Message,
  MessageFilter,
  Namespace,
  OverrideFilter,
  TenantOverride,
  Translation,
  TranslationFilter,
} from "../types.ts"

function clone<T>(value: T): T {
  return structuredClone(value)
}

function exactTenant(recordTenant: string | undefined, filterTenant: string | undefined): boolean {
  if (filterTenant === undefined) return true
  return recordTenant === filterTenant
}

/** In-memory, tenant-aware adapter for tests, demos and agent evaluations. */
export class MemoryI18nAdapter implements I18nAdapter {
  readonly name = "memory"
  readonly capabilities: readonly string[] = [
    "foundation",
    "catalogs",
    "icu",
    "negotiation",
    "tenant-overrides",
    "ci",
  ]

  private readonly locales = new Map<string, Locale>()
  private readonly namespaces = new Map<string, Namespace>()
  private readonly catalogs = new Map<string, Catalog>()
  private readonly messages = new Map<string, Message>()
  private readonly translations = new Map<string, Translation>()
  private readonly overrides = new Map<string, TenantOverride>()
  private readonly audit: I18nAuditEntry[] = []

  async saveLocale(locale: Locale): Promise<void> {
    this.locales.set(locale.code, clone(locale))
  }

  async getLocale(code: string): Promise<Locale | null> {
    const locale = this.locales.get(code)
    return locale ? clone(locale) : null
  }

  async listLocales(filter: LocaleFilter = {}): Promise<Locale[]> {
    return [...this.locales.values()]
      .filter(locale => filter.enabled === undefined || locale.enabled === filter.enabled)
      .sort((left, right) => left.code.localeCompare(right.code))
      .map(clone)
  }

  async deleteLocale(code: string): Promise<void> {
    this.locales.delete(code)
  }

  async saveNamespace(namespace: Namespace): Promise<void> {
    this.namespaces.set(namespace.id, clone(namespace))
  }

  async getNamespace(id: string): Promise<Namespace | null> {
    const namespace = this.namespaces.get(id)
    return namespace ? clone(namespace) : null
  }

  async findNamespace(name: string): Promise<Namespace | null> {
    const namespace = [...this.namespaces.values()].find(item => item.name === name)
    return namespace ? clone(namespace) : null
  }

  async listNamespaces(): Promise<Namespace[]> {
    return [...this.namespaces.values()]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map(clone)
  }

  async saveCatalog(catalog: Catalog): Promise<void> {
    this.catalogs.set(catalog.id, clone(catalog))
  }

  async getCatalog(id: string): Promise<Catalog | null> {
    const catalog = this.catalogs.get(id)
    return catalog ? clone(catalog) : null
  }

  async findCatalog(namespace: string, locale: string, tenantId?: string): Promise<Catalog | null> {
    const matches = [...this.catalogs.values()]
      .filter(item => item.namespace === namespace && item.locale === locale && item.tenantId === tenantId)
      .sort((left, right) => right.version.localeCompare(left.version, undefined, {numeric: true}))
    return matches[0] ? clone(matches[0]) : null
  }

  async listCatalogs(filter: CatalogFilter = {}): Promise<Catalog[]> {
    return [...this.catalogs.values()]
      .filter(catalog => {
        if (!exactTenant(catalog.tenantId, filter.tenantId)) return false
        if (filter.namespace && catalog.namespace !== filter.namespace) return false
        if (filter.locale && catalog.locale !== filter.locale) return false
        if (filter.status && catalog.status !== filter.status) return false
        if (filter.version && catalog.version !== filter.version) return false
        return true
      })
      .sort((left, right) => `${left.namespace}:${left.locale}:${left.version}`.localeCompare(`${right.namespace}:${right.locale}:${right.version}`))
      .map(clone)
  }

  async deleteCatalog(id: string): Promise<void> {
    this.catalogs.delete(id)
  }

  async saveMessage(message: Message): Promise<void> {
    this.messages.set(message.id, clone(message))
  }

  async getMessage(id: string): Promise<Message | null> {
    const message = this.messages.get(id)
    return message ? clone(message) : null
  }

  async findMessage(namespace: string, key: string): Promise<Message | null> {
    const message = [...this.messages.values()].find(item => item.namespace === namespace && item.key === key)
    return message ? clone(message) : null
  }

  async listMessages(filter: MessageFilter = {}): Promise<Message[]> {
    const search = filter.search?.toLowerCase()
    return [...this.messages.values()]
      .filter(message => {
        if (filter.namespace && message.namespace !== filter.namespace) return false
        if (filter.key && message.key !== filter.key) return false
        if (search && !`${message.key} ${message.source} ${message.description ?? ""}`.toLowerCase().includes(search)) return false
        return true
      })
      .sort((left, right) => `${left.namespace}:${left.key}`.localeCompare(`${right.namespace}:${right.key}`))
      .map(clone)
  }

  async saveTranslation(translation: Translation): Promise<void> {
    this.translations.set(translation.id, clone(translation))
  }

  async getTranslation(id: string): Promise<Translation | null> {
    const translation = this.translations.get(id)
    return translation ? clone(translation) : null
  }

  async findTranslation(messageId: string, locale: string, tenantId?: string): Promise<Translation | null> {
    const translation = [...this.translations.values()].find(item =>
      item.messageId === messageId && item.locale === locale && item.tenantId === tenantId,
    )
    return translation ? clone(translation) : null
  }

  async listTranslations(filter: TranslationFilter = {}): Promise<Translation[]> {
    return [...this.translations.values()]
      .filter(translation => {
        if (!exactTenant(translation.tenantId, filter.tenantId)) return false
        if (filter.namespace && translation.namespace !== filter.namespace) return false
        if (filter.locale && translation.locale !== filter.locale) return false
        if (filter.messageId && translation.messageId !== filter.messageId) return false
        if (filter.key && translation.key !== filter.key) return false
        if (filter.status && translation.status !== filter.status) return false
        return true
      })
      .sort((left, right) => `${left.namespace}:${left.key}:${left.locale}`.localeCompare(`${right.namespace}:${right.key}:${right.locale}`))
      .map(clone)
  }

  async saveOverride(override: TenantOverride): Promise<void> {
    this.overrides.set(override.id, clone(override))
  }

  async getOverride(id: string): Promise<TenantOverride | null> {
    const override = this.overrides.get(id)
    return override ? clone(override) : null
  }

  async listOverrides(filter: OverrideFilter = {}): Promise<TenantOverride[]> {
    return [...this.overrides.values()]
      .filter(override => {
        if (!exactTenant(override.tenantId, filter.tenantId)) return false
        if (filter.scope && override.scope !== filter.scope) return false
        if (filter.scopeId && override.scopeId !== filter.scopeId) return false
        if (filter.namespace && override.namespace !== filter.namespace) return false
        if (filter.key && override.key !== filter.key) return false
        if (filter.locale && override.locale !== filter.locale) return false
        if (filter.status && override.status !== filter.status) return false
        return true
      })
      .sort((left, right) => {
        if (left.priority !== right.priority) return right.priority - left.priority
        return left.createdAt.localeCompare(right.createdAt)
      })
      .map(clone)
  }

  async deleteOverride(id: string): Promise<void> {
    this.overrides.delete(id)
  }

  async appendAudit(entry: I18nAuditEntry): Promise<void> {
    this.audit.push(clone(entry))
  }

  async listAudit(filter: AuditFilter = {}): Promise<I18nAuditEntry[]> {
    const entries = this.audit
      .filter(entry => {
        if (!exactTenant(entry.tenantId, filter.tenantId)) return false
        if (filter.action && entry.action !== filter.action) return false
        if (filter.actorId && entry.actorId !== filter.actorId) return false
        return true
      })
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      .map(clone)
    return filter.limit && filter.limit > 0 ? entries.slice(-filter.limit) : entries
  }
}
