import {randomUUID} from "node:crypto"
import {CONTRACT_VERSION, resolveI18nConfig} from "./config.ts"
import type {
  CapabilityId,
  I18nAdapter,
  I18nConfig,
  I18nConfigInput,
  I18nEventContext,
  I18nHealthCheck,
  I18nHealthReport,
  I18nModuleHooks,
} from "./types.ts"
import {I18N_ERRORS, I18nError} from "./errors.ts"
import {I18nAuditService} from "./services/audit.ts"
import {CatalogService} from "./services/catalog.ts"
import {CiService} from "./services/ci.ts"
import {I18nHookRegistry} from "./services/hooks.ts"
import {IcuService} from "./services/icu.ts"
import {NegotiationService} from "./services/negotiation.ts"
import {TenantOverrideService} from "./services/overrides.ts"
import {TranslationService} from "./services/render.ts"

export type I18nListener = (
  name: string,
  payload: Record<string, unknown>,
  context?: I18nEventContext,
) => void | Promise<void>

export type I18nEventSink = (
  name: string,
  payload: Record<string, unknown>,
  context?: I18nEventContext,
) => Promise<void>

export interface I18nKernelOptions {
  adapter: I18nAdapter
  now?: () => number
  emit?: I18nEventSink
}

/** Process-wide runtime used by CQRS handlers, HTTP controllers and the CLI. */
export class I18nRuntime {
  private static currentKernel: I18nKernel | null = null

  static use(kernel: I18nKernel | null): void {
    I18nRuntime.currentKernel = kernel
  }

  static get current(): I18nKernel | null {
    return I18nRuntime.currentKernel
  }

  static require(): I18nKernel {
    if (!I18nRuntime.currentKernel) {
      throw new I18nError(I18N_ERRORS.ADAPTER_MISSING, {
        hint: "Configurez I18nPlugin ou appelez I18nRuntime.use(kernel).",
      })
    }
    return I18nRuntime.currentKernel
  }

  static reset(): void {
    I18nRuntime.currentKernel = null
  }
}

export class I18nKernel {
  readonly config: I18nConfig
  readonly adapter: I18nAdapter
  readonly hooks: I18nHookRegistry
  readonly audit: I18nAuditService
  readonly catalog: CatalogService
  readonly icu: IcuService
  readonly negotiation: NegotiationService
  readonly overrides: TenantOverrideService
  readonly translations: TranslationService
  readonly ci: CiService

  private readonly now: () => number
  private readonly listeners = new Map<string, Set<I18nListener>>()
  private readonly sink?: I18nEventSink

  constructor(config: I18nConfig, options: I18nKernelOptions) {
    this.config = config
    this.adapter = options.adapter
    this.now = options.now ?? (() => Date.now())
    this.sink = options.emit
    this.hooks = new I18nHookRegistry()
    this.audit = new I18nAuditService(this.adapter, this.now)

    const emit = (name: string, payload: Record<string, unknown>, context?: I18nEventContext) =>
      this.emit(name, payload, context)

    this.catalog = new CatalogService(this.adapter, config, {audit: this.audit, hooks: this.hooks, now: this.now, emit})
    this.icu = new IcuService(config)
    this.overrides = new TenantOverrideService(this.adapter, config, {audit: this.audit, now: this.now, emit})
    this.negotiation = new NegotiationService(config, this.catalog, emit)
    this.translations = new TranslationService(config, {
      catalog: this.catalog,
      icu: this.icu,
      overrides: this.overrides,
      hooks: this.hooks,
      emit,
    })
    this.ci = new CiService(this.adapter, config, {catalog: this.catalog, emit, now: this.now})
  }

  async initialize(): Promise<this> {
    await this.catalog.ensureDefaultLocale()
    for (const locale of this.config.supportedLocales) {
      if (!(await this.adapter.getLocale(locale))) {
        await this.catalog.registerLocale({code: locale, enabled: true})
      }
    }
    return this.validate()
  }

  validate(): this {
    const supported = new Set(this.adapter.capabilities.map(capability => String(capability)))
    for (const capability of this.config.capabilities) {
      if (capability === "foundation") continue
      if (!supported.has(capability)) {
        throw new I18nError(I18N_ERRORS.ADAPTER_INCOMPLETE, {
          adapter: this.adapter.name,
          capability,
          supported: [...supported],
        })
      }
    }
    if (!this.config.supportedLocales.includes(this.config.defaultLocale)) {
      throw new I18nError(I18N_ERRORS.DEFAULT_LOCALE_MISSING, {locale: this.config.defaultLocale})
    }
    return this
  }

  on(name: string, listener: I18nListener): () => void {
    const listeners = this.listeners.get(name) ?? new Set<I18nListener>()
    listeners.add(listener)
    this.listeners.set(name, listeners)
    return () => listeners.delete(listener)
  }

  registerHooks(hooks: I18nModuleHooks): () => void {
    return this.hooks.register(hooks)
  }

  async emit(name: string, payload: Record<string, unknown>, context?: I18nEventContext): Promise<void> {
    const envelope = {
      eventId: randomUUID(),
      occurredAt: new Date(this.now()).toISOString(),
      tenantId: context?.tenantId,
      actorId: context?.actorId,
      correlationId: context?.correlationId,
      ...payload,
    }
    for (const listener of this.listeners.get(name) ?? []) {
      await listener(name, envelope, context)
    }
    if (this.sink) await this.sink(name, envelope, context)
  }

  async health(): Promise<I18nHealthReport> {
    const locales = await this.adapter.listLocales()
    const namespaces = await this.adapter.listNamespaces()
    const catalogs = await this.adapter.listCatalogs()
    const messages = await this.adapter.listMessages()
    const translations = await this.adapter.listTranslations()
    const overrides = await this.adapter.listOverrides()
    const checks: I18nHealthCheck[] = []

    checks.push({
      name: "adapter",
      status: this.adapter.name ? "pass" : "fail",
      message: `Adaptateur ${this.adapter.name}`,
      remediation: this.adapter.name ? undefined : "Configurez un adaptateur de persistance.",
    })
    checks.push({
      name: "default-locale",
      status: locales.some(locale => locale.code === this.config.defaultLocale && locale.enabled) ? "pass" : "fail",
      message: `Locale par défaut ${this.config.defaultLocale}`,
      remediation: locales.some(locale => locale.code === this.config.defaultLocale)
        ? undefined
        : "Exécutez `raiton i18n init` ou publiez le catalogue par défaut.",
    })
    checks.push({
      name: "catalogs",
      status: "pass",
      message: `${catalogs.length} catalogue(s), ${messages.length} message(s)`,
      remediation: catalogs.length > 0 ? undefined : "Publiez un catalogue avec `raiton i18n sync` lorsque l'application expose des messages.",
    })
    const invalid = messages.filter(message => !this.icu.analyze(message.source).valid)
    checks.push({
      name: "icu",
      status: invalid.length > 0 ? "fail" : "pass",
      message: invalid.length > 0 ? `${invalid.length} message(s) ICU invalide(s)` : "Messages ICU valides",
      remediation: invalid.length > 0 ? "Corrigez les messages rejetés au chargement." : undefined,
    })
    if (this.config.capabilities.includes("tenant-overrides")) {
      checks.push({
        name: "overrides",
        status: this.config.overrides.enabled ? "pass" : "warn",
        message: `${overrides.length} surcharge(s)`,
        remediation: this.config.overrides.enabled ? undefined : "Activez overrides.enabled pour utiliser les surcharges.",
      })
    }
    if (this.config.capabilities.includes("ci")) {
      const missingDefault = messages.filter(message => !translations.some(translation =>
        translation.messageId === message.id && translation.locale === this.config.defaultLocale,
      ))
      checks.push({
        name: "ci",
        status: missingDefault.length > 0 ? "warn" : "pass",
        message: missingDefault.length > 0
          ? `${missingDefault.length} message(s) sans traduction par défaut`
          : "Catalogues cohérents",
        remediation: missingDefault.length > 0 ? "Exécutez `raiton i18n doctor` et complétez les catalogues." : undefined,
      })
    }
    const pending: string[] = []
    checks.push({
      name: "migrations",
      status: pending.length === 0 ? "pass" : "warn",
      message: pending.length === 0 ? "Aucune migration en attente" : `${pending.length} migration(s) en attente`,
      remediation: pending.length === 0 ? undefined : "Exécutez `raiton i18n init` pour générer le plan.",
    })

    const status = checks.some(check => check.status === "fail")
      ? "unhealthy"
      : checks.some(check => check.status === "warn")
        ? "degraded"
        : "healthy"

    return {
      status,
      mode: this.config.mode,
      adapter: this.adapter.name,
      defaultLocale: this.config.defaultLocale,
      capabilities: [...this.config.capabilities],
      contractVersion: CONTRACT_VERSION,
      migrations: {applied: 0, pending},
      counts: {
        locales: locales.length,
        namespaces: namespaces.length,
        catalogs: catalogs.length,
        messages: messages.length,
        translations: translations.length,
        overrides: overrides.length,
      },
      checks,
    }
  }
}

export interface CreateI18nKernelOptions {
  adapter?: I18nAdapter
  now?: () => number
  emit?: I18nEventSink
  allowUnimplemented?: boolean
}

export async function createI18nKernel(
  input: I18nConfigInput = {},
  options: CreateI18nKernelOptions = {},
): Promise<I18nKernel> {
  const config = resolveI18nConfig(input, {allowUnimplemented: options.allowUnimplemented})
  if (!options.adapter) {
    throw new I18nError(I18N_ERRORS.ADAPTER_MISSING, {
      hint: "Passez MemoryI18nAdapter ou un adaptateur ORM généré.",
    })
  }
  const kernel = new I18nKernel(config, {
    adapter: options.adapter,
    now: options.now,
    emit: options.emit,
  })
  return kernel.initialize()
}

export function capabilityEnabled(kernel: I18nKernel, capability: CapabilityId): boolean {
  return kernel.config.capabilities.includes(capability)
}
