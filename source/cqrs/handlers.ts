import {CommandHandler, QueryHandler} from "raiton/cqrs"
import {Hookable} from "raiton/framework"
import {I18nRuntime} from "../kernel.ts"
import type {
  CatalogMessageInput,
  CatalogStatus,
  I18nActor,
  MissingPolicy,
  NegotiationStrategy,
  OverrideScope,
  OverrideStatus,
  TextDirection,
  TranslationStatus,
} from "../types.ts"
import * as C from "./contracts.ts"

function kernel() {
  return I18nRuntime.require()
}

function actorOf(payload: Record<string, any>): I18nActor {
  return {
    actorId: payload.actorId,
    tenantId: payload.tenantId,
    correlationId: payload.correlationId,
  }
}

@Hookable()
@CommandHandler(C.RegisterLocaleCommand)
export class RegisterLocaleHandler {
  async handle(message: any) {
    return kernel().catalog.registerLocale({
      code: message.payload.code,
      name: message.payload.name,
      nativeName: message.payload.nativeName,
      direction: message.payload.direction as TextDirection | undefined,
      enabled: message.payload.enabled,
      fallback: message.payload.fallback,
      formats: message.payload.formats,
    })
  }
}

@Hookable()
@CommandHandler(C.DeclareNamespaceCommand)
export class DeclareNamespaceHandler {
  async handle(message: any) {
    return kernel().catalog.declareNamespace({
      name: message.payload.name,
      owner: message.payload.owner,
      version: message.payload.version,
      loadPolicy: message.payload.loadPolicy,
      description: message.payload.description,
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@CommandHandler(C.PublishCatalogCommand)
export class PublishCatalogHandler {
  async handle(message: any) {
    return kernel().catalog.publish({
      namespace: message.payload.namespace,
      locale: message.payload.locale,
      version: message.payload.version,
      status: message.payload.status as CatalogStatus | undefined,
      source: message.payload.source,
      messages: message.payload.messages as CatalogMessageInput[],
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@QueryHandler(C.TranslateQuery)
export class TranslateHandler {
  async handle(message: any) {
    return kernel().translations.translate(message.payload.key, {
      locale: message.payload.locale,
      namespace: message.payload.namespace,
      scope: message.payload.scope as OverrideScope | undefined,
      scopeId: message.payload.scopeId,
      variables: message.payload.variables,
      strict: message.payload.strict,
      tenantId: message.payload.tenantId,
      actor: actorOf(message.payload),
    })
  }
}

@Hookable()
@QueryHandler(C.FormatQuery)
export class FormatHandler {
  async handle(message: any) {
    return kernel().translations.format(
      message.payload.kind,
      message.payload.value,
      message.payload.locale,
      message.payload.format,
    )
  }
}

@Hookable()
@QueryHandler(C.NegotiateQuery)
export class NegotiateHandler {
  async handle(message: any) {
    return kernel().negotiation.negotiate({
      acceptLanguage: message.payload.acceptLanguage,
      preferred: message.payload.preferred,
      strategy: message.payload.strategy as NegotiationStrategy | undefined,
      fallback: message.payload.fallback,
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@QueryHandler(C.ListLocalesQuery)
export class ListLocalesHandler {
  async handle(message: any) {
    return kernel().catalog.listLocales(message.payload.enabled)
  }
}

@Hookable()
@QueryHandler(C.ListMessagesQuery)
export class ListMessagesHandler {
  async handle(message: any) {
    return kernel().catalog.listMessages({
      namespace: message.payload.namespace,
      search: message.payload.search,
    })
  }
}

@Hookable()
@QueryHandler(C.ListCatalogsQuery)
export class ListCatalogsHandler {
  async handle(message: any) {
    return kernel().catalog.listCatalogs({
      namespace: message.payload.namespace,
      locale: message.payload.locale,
      status: message.payload.status,
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@QueryHandler(C.ListTranslationsQuery)
export class ListTranslationsHandler {
  async handle(message: any) {
    return kernel().catalog.listTranslations({
      namespace: message.payload.namespace,
      locale: message.payload.locale,
      status: message.payload.status as TranslationStatus | undefined,
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@CommandHandler(C.DeclareOverrideCommand)
export class DeclareOverrideHandler {
  async handle(message: any) {
    return kernel().overrides.declare({
      tenantId: message.payload.tenantId,
      scope: message.payload.scope as OverrideScope | undefined,
      scopeId: message.payload.scopeId,
      namespace: message.payload.namespace,
      key: message.payload.key,
      locale: message.payload.locale,
      value: message.payload.value,
      priority: message.payload.priority,
      version: message.payload.version,
      status: message.payload.status as OverrideStatus | undefined,
      validFrom: message.payload.validFrom,
      validUntil: message.payload.validUntil,
      actor: actorOf(message.payload),
    })
  }
}

@Hookable()
@CommandHandler(C.DeleteOverrideCommand)
export class DeleteOverrideHandler {
  async handle(message: any) {
    await kernel().overrides.delete(message.payload.overrideId, message.payload.tenantId, actorOf(message.payload))
    return {deleted: true, overrideId: message.payload.overrideId}
  }
}

@Hookable()
@QueryHandler(C.ListOverridesQuery)
export class ListOverridesHandler {
  async handle(message: any) {
    return kernel().overrides.list({
      tenantId: message.payload.tenantId,
      scope: message.payload.scope as OverrideScope | undefined,
      scopeId: message.payload.scopeId,
      namespace: message.payload.namespace,
      locale: message.payload.locale,
      status: message.payload.status as OverrideStatus | undefined,
    })
  }
}

@Hookable()
@CommandHandler(C.RunCiCheckCommand)
export class RunCiCheckHandler {
  async handle(message: any) {
    return kernel().ci.check({
      namespace: message.payload.namespace,
      locale: message.payload.locale,
      keys: message.payload.keys,
      files: message.payload.files,
      obsoleteAfterDays: message.payload.obsoleteAfterDays,
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@CommandHandler(C.ExtractKeysCommand)
export class ExtractKeysHandler {
  async handle(message: any) {
    return kernel().ci.extract({
      namespace: message.payload.namespace,
      files: message.payload.files,
      patterns: message.payload.patterns,
      tenantId: message.payload.tenantId,
    })
  }
}

@Hookable()
@QueryHandler(C.I18nHealthQuery)
export class I18nHealthHandler {
  async handle(_message: any) {
    return kernel().health()
  }
}

// Keep the import used by consumers that set the missing policy from a CQRS result.
export type {MissingPolicy}
