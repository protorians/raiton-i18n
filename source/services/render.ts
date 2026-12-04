import type {
  FormattedValue,
  I18nConfig,
  I18nEventContext,
  RenderOptions,
  RenderResult,
} from "../types.ts"
import {I18N_ERRORS, I18nError} from "../errors.ts"
import type {CatalogService} from "./catalog.ts"
import type {IcuService} from "./icu.ts"
import type {TenantOverrideService} from "./overrides.ts"
import type {I18nHookRegistry} from "./hooks.ts"

export interface TranslationServiceDeps {
  catalog: CatalogService
  icu: IcuService
  overrides: TenantOverrideService
  hooks: I18nHookRegistry
  emit: (name: string, payload: Record<string, unknown>, context?: I18nEventContext) => Promise<void>
}

/** Single rendering path shared by REST, GraphQL, MCP, Studio and the CLI. */
export class TranslationService {
  constructor(
    private readonly config: I18nConfig,
    private readonly deps: TranslationServiceDeps,
  ) {}

  async translate(key: string, options: RenderOptions): Promise<RenderResult> {
    const namespace = options.namespace ?? "app"
    const locale = String(options.locale ?? this.config.defaultLocale)
    if (!key) throw new I18nError(I18N_ERRORS.MESSAGE_NOT_FOUND, {key, namespace})
    const strict = options.strict ?? this.config.strict
    const context: I18nEventContext = {
      tenantId: options.tenantId,
      actorId: options.actor?.actorId,
      correlationId: options.actor?.correlationId,
    }

    const override = await this.deps.overrides.resolve({
      tenantId: options.tenantId,
      namespace,
      key,
      locale,
      scope: options.scope,
      scopeId: options.scopeId,
    })
    if (override) {
      const rendered = this.deps.icu.renderTemplate(override.value, override.locale, options.variables ?? {}, strict)
      const result: RenderResult = {
        key,
        namespace,
        value: rendered.value,
        locale: override.locale,
        trace: {
          requestedLocale: locale,
          effectiveLocale: override.locale,
          fallbackUsed: false,
          chain: [override.locale],
          source: "override",
          overrideId: override.id,
          version: override.version,
        },
        missing: rendered.missing,
      }
      await this.afterRender(result, context)
      return result
    }

    const resolved = await this.deps.catalog.resolve(namespace, key, locale, options.tenantId)
    if (resolved.source === "missing") {
      await this.deps.hooks.missing({namespace, key, locale, tenantId: options.tenantId})
      await this.deps.emit("I18nMessageMissing", {
        namespace,
        key,
        requestedLocale: locale,
        effectiveLocale: resolved.locale,
      }, context)
      if (strict && this.config.missing === "error") {
        throw new I18nError(I18N_ERRORS.MESSAGE_NOT_FOUND, {
          namespace,
          key,
          locale,
          hint: "Ajoutez la clé au catalogue ou activez le fallback tolérant.",
        })
      }
      return {
        key,
        namespace,
        value: this.config.missing === "key" ? `${namespace}:${key}` : key,
        locale: resolved.locale,
        trace: {
          requestedLocale: locale,
          effectiveLocale: resolved.locale,
          fallbackUsed: resolved.fallbackUsed,
          chain: resolved.chain,
          source: "missing",
        },
        missing: [],
      }
    }

    const rendered = this.deps.icu.renderTemplate(resolved.value, resolved.locale, options.variables ?? {}, strict)
    if (rendered.missing.length > 0) {
      await this.deps.emit("I18nVariableMissing", {
        namespace,
        key,
        locale: resolved.locale,
        variables: rendered.missing,
      }, context)
      if (strict) {
        throw new I18nError(I18N_ERRORS.VARIABLE_MISSING, {namespace, key, variables: rendered.missing})
      }
    }
    const result: RenderResult = {
      key,
      namespace,
      value: rendered.value,
      locale: resolved.locale,
      trace: {
        requestedLocale: locale,
        effectiveLocale: resolved.locale,
        fallbackUsed: resolved.fallbackUsed,
        chain: resolved.chain,
        source: resolved.source,
        version: resolved.message?.id,
      },
      missing: rendered.missing,
    }
    await this.afterRender(result, context)
    return result
  }

  format(kind: "number" | "date" | "currency", value: unknown, locale: string, format?: string): FormattedValue {
    return this.deps.icu.format(kind, value, locale, format)
  }

  private async afterRender(result: RenderResult, context: I18nEventContext): Promise<void> {
    await this.deps.emit("I18nMessageRendered", {
      namespace: result.namespace,
      key: result.key,
      locale: result.trace.requestedLocale,
      effectiveLocale: result.locale,
      fallbackUsed: result.trace.fallbackUsed,
      source: result.trace.source,
    }, context)
  }
}
