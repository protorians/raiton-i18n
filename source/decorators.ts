import "reflect-metadata"
import type {OverrideScope} from "./types.ts"

const TRANSLATABLE = Symbol.for("@raiton/i18n:translatable-fields")
const LOCALIZED = Symbol.for("@raiton/i18n:localized-fields")
const OVERRIDABLE = Symbol.for("@raiton/i18n:overridable-fields")

export interface TranslatableOptions {
  namespace: string
  key?: string
  description?: string
}

export interface TranslatableMetadata extends TranslatableOptions {
  property: string
}

/** Declare a property as a translatable key reference. Metadata only. */
export function Translatable(options: TranslatableOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    if (typeof propertyKey !== "string") return
    const fields = translatableFields(target.constructor)
    fields[propertyKey] = {...options, property: propertyKey}
    Reflect.defineMetadata(TRANSLATABLE, fields, target.constructor)
  }
}

export function translatableFields(target: Function): Record<string, TranslatableMetadata> {
  return {...(Reflect.getMetadata(TRANSLATABLE, target) ?? {})}
}

export interface LocalizedOptions {
  locale: string
  fallback?: string[]
  direction?: "ltr" | "rtl"
}

export interface LocalizedMetadata extends LocalizedOptions {
  property: string
}

/** Declare a property holding a resolved localized value for a locale. */
export function Localized(options: LocalizedOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    if (typeof propertyKey !== "string") return
    const fields = localizedFields(target.constructor)
    fields[propertyKey] = {...options, property: propertyKey}
    Reflect.defineMetadata(LOCALIZED, fields, target.constructor)
  }
}

export function localizedFields(target: Function): Record<string, LocalizedMetadata> {
  return {...(Reflect.getMetadata(LOCALIZED, target) ?? {})}
}

export interface OverridableOptions {
  tenantId: string
  scope?: OverrideScope
  scopeId?: string
  priority?: number
}

export interface OverridableMetadata extends OverridableOptions {
  property: string
}

/** Declare a property that accepts tenant, organization or brand overrides. */
export function Overridable(options: OverridableOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => {
    if (typeof propertyKey !== "string") return
    const fields = overridableFields(target.constructor)
    fields[propertyKey] = {scope: "tenant", priority: 0, ...options, property: propertyKey}
    Reflect.defineMetadata(OVERRIDABLE, fields, target.constructor)
  }
}

export function overridableFields(target: Function): Record<string, OverridableMetadata> {
  return {...(Reflect.getMetadata(OVERRIDABLE, target) ?? {})}
}
