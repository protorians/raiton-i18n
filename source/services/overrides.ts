import {randomUUID} from "node:crypto"
import type {
  I18nAdapter,
  I18nConfig,
  I18nEventContext,
  OverrideFilter,
  OverrideInput,
  OverrideScope,
  TenantOverride,
} from "../types.ts"
import {I18N_ERRORS, I18nError} from "../errors.ts"
import {analyzeTemplate} from "./icu.ts"
import type {I18nAuditService} from "./audit.ts"

export interface OverrideServiceDeps {
  audit: I18nAuditService
  now: () => number
  emit: (name: string, payload: Record<string, unknown>, context?: I18nEventContext) => Promise<void>
}

const SCOPES: OverrideScope[] = ["tenant", "organization", "brand"]
const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-\d{3})?$/

function defaultScope(scope: OverrideScope, tenantId: string, scopeId?: string): string {
  return scopeId?.trim() || tenantId
}

export class TenantOverrideService {
  constructor(
    private readonly adapter: I18nAdapter,
    private readonly config: I18nConfig,
    private readonly deps: OverrideServiceDeps,
  ) {}

  async declare(input: OverrideInput): Promise<TenantOverride> {
    if (!this.config.overrides.enabled) {
      throw new I18nError(I18N_ERRORS.OVERRIDE_DISABLED)
    }
    const tenantId = String(input.tenantId ?? "").trim()
    const namespace = String(input.namespace ?? "").trim()
    const key = String(input.key ?? "").trim()
    const locale = String(input.locale ?? "").trim()
    const value = String(input.value ?? "")
    const scope = (input.scope ?? "tenant") as OverrideScope
    const reason = this.validate({tenantId, namespace, key, locale, value, scope, priority: input.priority})
    if (reason) {
      await this.deps.emit("I18nOverrideRejected", {namespace, key, locale, reason}, {tenantId})
      throw new I18nError(I18N_ERRORS.OVERRIDE_INVALID, {tenantId, namespace, key, locale, reason})
    }

    const nowMs = this.deps.now()
    const now = new Date(nowMs).toISOString()
    if (this.config.overrides.requireActiveWindow) {
      if (input.validFrom && Date.parse(input.validFrom) > nowMs) {
        throw new I18nError(I18N_ERRORS.OVERRIDE_INVALID, {field: "validFrom", reason: "not-started"})
      }
      if (input.validUntil && Date.parse(input.validUntil) <= nowMs) {
        throw new I18nError(I18N_ERRORS.OVERRIDE_INVALID, {field: "validUntil", reason: "expired"})
      }
    }
    if (input.validFrom && input.validUntil && Date.parse(input.validFrom) >= Date.parse(input.validUntil)) {
      throw new I18nError(I18N_ERRORS.OVERRIDE_INVALID, {field: "validUntil", reason: "before-validFrom"})
    }

    const existing = (await this.adapter.listOverrides({
      tenantId,
      scope,
      scopeId: defaultScope(scope, tenantId, input.scopeId),
      namespace,
      key,
      locale,
    }))[0]
    const override: TenantOverride = {
      id: existing?.id ?? randomUUID(),
      tenantId,
      scope,
      scopeId: defaultScope(scope, tenantId, input.scopeId),
      namespace,
      key,
      locale,
      value,
      priority: input.priority ?? existing?.priority ?? 0,
      version: input.version ?? nextVersion(existing?.version),
      status: input.status ?? existing?.status ?? "active",
      validFrom: input.validFrom ?? existing?.validFrom,
      validUntil: input.validUntil ?? existing?.validUntil,
      author: input.actor?.actorId ?? existing?.author,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    await this.adapter.saveOverride(override)
    await this.deps.audit.record({
      action: "override.declare",
      resource: "override",
      resourceId: override.id,
      context: {tenantId, actorId: input.actor?.actorId, correlationId: input.actor?.correlationId},
      detail: {scope, namespace, key, locale, priority: override.priority},
    })
    await this.deps.emit("I18nOverrideDeclared", {
      overrideId: override.id,
      scope,
      scopeId: override.scopeId,
      namespace,
      key,
      locale,
      priority: override.priority,
      version: override.version,
    }, {tenantId, actorId: input.actor?.actorId, correlationId: input.actor?.correlationId})
    return override
  }

  async list(filter: OverrideFilter = {}): Promise<TenantOverride[]> {
    return this.adapter.listOverrides(filter)
  }

  async get(id: string, tenantId?: string): Promise<TenantOverride> {
    const override = await this.adapter.getOverride(id)
    if (!override) throw new I18nError(I18N_ERRORS.OVERRIDE_NOT_FOUND, {overrideId: id})
    if (tenantId !== undefined && override.tenantId !== tenantId) {
      throw new I18nError(I18N_ERRORS.TENANT_FORBIDDEN, {overrideId: id})
    }
    return override
  }

  async delete(id: string, tenantId?: string, actor?: {actorId?: string; correlationId?: string}): Promise<void> {
    const override = await this.get(id, tenantId)
    await this.adapter.deleteOverride(override.id)
    await this.deps.audit.record({
      action: "override.delete",
      resource: "override",
      resourceId: override.id,
      context: {tenantId: override.tenantId, actorId: actor?.actorId, correlationId: actor?.correlationId},
    })
    await this.deps.emit("I18nOverrideDeleted", {overrideId: override.id, tenantId: override.tenantId}, {
      tenantId: override.tenantId,
      actorId: actor?.actorId,
      correlationId: actor?.correlationId,
    })
  }

  async resolve(input: {
    tenantId?: string
    namespace: string
    key: string
    locale: string
    scope?: OverrideScope
    scopeId?: string
  }): Promise<TenantOverride | null> {
    if (!this.config.overrides.enabled || !input.tenantId) return null
    const now = this.deps.now()
    const candidates = (await this.adapter.listOverrides({
      tenantId: input.tenantId,
      namespace: input.namespace,
      key: input.key,
      locale: input.locale,
      status: "active",
    }))
      .filter(override => {
        if (input.scope && override.scope !== input.scope) return false
        if (input.scopeId && override.scopeId !== input.scopeId) return false
        if (override.validFrom && Date.parse(override.validFrom) > now) return false
        if (override.validUntil && Date.parse(override.validUntil) <= now) return false
        return true
      })
      .sort((left, right) => {
        if (left.priority !== right.priority) return right.priority - left.priority
        return right.updatedAt.localeCompare(left.updatedAt)
      })
    return candidates[0] ?? null
  }

  /** Mask direct identifiers before an override is exported or logged. */
  maskForExport(override: TenantOverride): TenantOverride {
    const value = override.value
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "u***@***")
      .replace(/\+?\d[\d\s().-]{7,}\d/g, "[PHONE]")
    return {...override, value}
  }

  private validate(input: {
    tenantId: string
    namespace: string
    key: string
    locale: string
    value: string
    scope: OverrideScope
    priority?: number
  }): string | null {
    if (!input.tenantId) return "tenant-required"
    if (!input.namespace) return "namespace-required"
    if (!input.key) return "key-required"
    if (!LOCALE_PATTERN.test(input.locale)) return "locale-invalid"
    if (!this.config.supportedLocales.includes(input.locale)) return "locale-unsupported"
    if (!input.value.trim()) return "value-empty"
    if (!SCOPES.includes(input.scope)) return "scope-invalid"
    if (!analyzeTemplate(input.value).valid) return "icu-invalid"
    if (input.priority !== undefined && (!Number.isFinite(input.priority) || input.priority < 0 || input.priority > this.config.overrides.maxPriority)) {
      return "priority-out-of-range"
    }
    return null
  }
}

function nextVersion(previous?: string): string {
  if (!previous) return "1.0.0"
  const parts = previous.split(".").map(Number)
  if (parts.length !== 3 || parts.some(part => !Number.isFinite(part))) return "1.0.0"
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`
}
