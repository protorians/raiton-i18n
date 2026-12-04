import fs from "node:fs"
import path from "node:path"
import {pathToFileURL} from "node:url"
import {
  CAPABILITIES,
  CAPABILITY_BY_CODE,
  CAPABILITY_BY_ID,
  CAPABILITY_DEFINITIONS,
  IMPLEMENTED_CAPABILITIES,
  type CapabilityId,
  type CapabilityInput,
  type I18nConfig,
  type I18nConfigInput,
  type I18nMode,
  type MissingPolicy,
  type NegotiationStrategy,
} from "./types.ts"
import {I18N_ERRORS, I18nError} from "./errors.ts"

export const CONTRACT_VERSION = "1.0.0"
export const RAITON_SUPPORTED_RANGE = ">=6.20.1-beta.42 <7.0.0"
export const CONFIG_VERSION = 1
export const CONFIG_FILE = "raiton-i18n.config.json"

export const PRESETS = ["local", "team", "global"] as const
export type Preset = (typeof PRESETS)[number]

const MODES: I18nMode[] = ["single", "multi"]
const MISSING: MissingPolicy[] = ["error", "fallback", "key"]
const STRATEGIES: NegotiationStrategy[] = ["header", "preference", "hybrid"]
const DIALECTS = ["postgres", "mysql", "sqlite"]

const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-\d{3})?$/

export const DEFAULT_I18N_CONFIG: I18nConfig = {
  mode: "single",
  capabilities: [...IMPLEMENTED_CAPABILITIES],
  defaultLocale: "fr",
  supportedLocales: ["fr", "en"],
  fallback: {fr: [], en: ["fr"]},
  paths: {
    catalogs: "locales",
    extraction: ["source", "app", "components"],
    ignore: ["node_modules", "dist", "build", ".git"],
  },
  missing: "error",
  strict: true,
  negotiation: {
    strategy: "hybrid",
    respectQuality: true,
    preferUser: true,
  },
  cache: {
    enabled: true,
    ttlSeconds: 300,
    maxEntries: 1_000,
  },
  overrides: {
    enabled: true,
    maxPriority: 100,
    requireActiveWindow: false,
  },
  ci: {
    failOnMissing: true,
    failOnInvalid: true,
    failOnObsolete: false,
    obsoleteAfterDays: 90,
  },
  formats: {
    date: "medium",
    number: "decimal",
    currency: "EUR",
    timeZone: "UTC",
  },
  persistence: {
    orm: null,
    dialect: "postgres",
    directory: "source/database",
  },
}

const PRESET_VALUES: Record<Preset, I18nConfigInput> = {
  local: {},
  team: {
    mode: "multi",
    supportedLocales: ["fr", "en"],
    fallback: {fr: [], en: ["fr"]},
    missing: "fallback",
    strict: true,
    overrides: {enabled: true},
  },
  global: {
    mode: "multi",
    supportedLocales: ["fr", "en", "es", "de"],
    fallback: {fr: [], en: ["fr"], es: ["en", "fr"], de: ["en", "fr"]},
    missing: "fallback",
    strict: false,
    overrides: {enabled: true},
    ci: {failOnMissing: true, failOnInvalid: true, failOnObsolete: true, obsoleteAfterDays: 60},
  },
}

export function presetConfig(preset: Preset): I18nConfigInput {
  return JSON.parse(JSON.stringify(PRESET_VALUES[preset])) as I18nConfigInput
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function mergeDefined<T extends Record<string, any>>(base: T, patch?: Record<string, any>): T {
  const result: Record<string, any> = {...base}
  if (!patch) return result as T
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    if (isPlainObject(value) && isPlainObject(base[key])) {
      result[key] = mergeDefined(base[key], value)
    } else {
      result[key] = value
    }
  }
  return result as T
}

export function normalizeCapability(input: CapabilityInput): CapabilityId {
  const raw = String(input ?? "").trim().toLowerCase()
  if (!raw) throw new I18nError(I18N_ERRORS.CAPABILITY_UNKNOWN, {capability: input})
  if ((CAPABILITIES as readonly string[]).includes(raw)) return raw as CapabilityId
  const byCode = CAPABILITY_BY_CODE[raw]
  if (byCode) return byCode.id
  const byAlias = CAPABILITY_DEFINITIONS.find(definition =>
    definition.aliases.some(alias => alias.toLowerCase() === raw),
  )
  if (byAlias) return byAlias.id
  throw new I18nError(I18N_ERRORS.CAPABILITY_UNKNOWN, {capability: input, available: CAPABILITIES})
}

export function resolveCapabilities(input: CapabilityInput[] = [...IMPLEMENTED_CAPABILITIES]): CapabilityId[] {
  const selected = new Set<CapabilityId>()
  const visit = (capability: CapabilityId): void => {
    if (selected.has(capability)) return
    selected.add(capability)
    for (const dependency of CAPABILITY_BY_ID[capability].requires) visit(dependency)
  }
  for (const value of input) visit(normalizeCapability(value))
  return CAPABILITIES.filter(capability => selected.has(capability))
}

export interface CapabilityValidationOptions {
  allowUnimplemented?: boolean
}

export function validateCapabilityComposition(
  config: I18nConfig,
  options: CapabilityValidationOptions = {},
): void {
  for (const capability of config.capabilities) {
    const definition = CAPABILITY_BY_ID[capability]
    if (!definition) throw new I18nError(I18N_ERRORS.CAPABILITY_UNKNOWN, {capability})
    for (const dependency of definition.requires) {
      if (!config.capabilities.includes(dependency)) {
        throw new I18nError(I18N_ERRORS.CAPABILITY_DEPENDENCY, {capability, missing: dependency})
      }
    }
    if (!options.allowUnimplemented && !IMPLEMENTED_CAPABILITIES.includes(capability)) {
      throw new I18nError(I18N_ERRORS.CAPABILITY_NOT_IMPLEMENTED, {
        capability,
        implemented: IMPLEMENTED_CAPABILITIES,
        hint: "Activez uniquement les capacités implémentées ou attendez la spec correspondante.",
      })
    }
  }
}

function assertRange(value: number, field: string, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {field, value, min, max})
  }
}

function assertLocale(code: unknown, field: string): string {
  const value = String(code ?? "").trim()
  if (!LOCALE_PATTERN.test(value)) {
    throw new I18nError(I18N_ERRORS.LOCALE_INVALID, {field, locale: code})
  }
  return value
}

function assertStringList(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some(item => typeof item !== "string" || !item.trim())) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {field, value})
  }
  return value.map(item => String(item).trim())
}

export function resolveI18nConfig(
  input: I18nConfigInput = {},
  options: CapabilityValidationOptions = {},
): I18nConfig {
  const mode = input.mode ?? DEFAULT_I18N_CONFIG.mode
  if (!MODES.includes(mode)) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {field: "mode", value: mode, allowed: MODES})
  }

  const config = mergeDefined(DEFAULT_I18N_CONFIG as any, input as any) as I18nConfig
  config.mode = mode
  config.capabilities = resolveCapabilities(input.capabilities ?? DEFAULT_I18N_CONFIG.capabilities)

  config.defaultLocale = assertLocale(config.defaultLocale, "defaultLocale")
  config.supportedLocales = [...new Set(assertStringList(config.supportedLocales, "supportedLocales").map(code => assertLocale(code, "supportedLocales")))]
  if (!config.supportedLocales.includes(config.defaultLocale)) {
    throw new I18nError(I18N_ERRORS.DEFAULT_LOCALE_MISSING, {locale: config.defaultLocale})
  }
  for (const [locale, chain] of Object.entries(config.fallback)) {
    assertLocale(locale, "fallback")
    assertStringList(chain, `fallback.${locale}`).forEach(code => assertLocale(code, `fallback.${locale}`))
  }
  if (!MISSING.includes(config.missing)) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {field: "missing", value: config.missing, allowed: MISSING})
  }
  if (!STRATEGIES.includes(config.negotiation.strategy)) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {
      field: "negotiation.strategy",
      value: config.negotiation.strategy,
      allowed: STRATEGIES,
    })
  }
  assertRange(config.cache.ttlSeconds, "cache.ttlSeconds", 1, 86_400)
  assertRange(config.cache.maxEntries, "cache.maxEntries", 1, 100_000)
  assertRange(config.overrides.maxPriority, "overrides.maxPriority", 1, 1_000)
  assertRange(config.ci.obsoleteAfterDays, "ci.obsoleteAfterDays", 1, 3_650)
  requireNonEmpty(config.formats.date, "formats.date")
  requireNonEmpty(config.formats.number, "formats.number")
  requireNonEmpty(config.formats.currency, "formats.currency")
  requireNonEmpty(config.formats.timeZone, "formats.timeZone")
  if (!DIALECTS.includes(config.persistence.dialect)) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {
      field: "persistence.dialect",
      value: config.persistence.dialect,
      allowed: DIALECTS,
    })
  }
  validateCapabilityComposition(config, options)
  return config
}

function requireNonEmpty(value: unknown, field: string): void {
  if (typeof value !== "string" || !value.trim()) {
    throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {field, value})
  }
}

export function configPath(workdir: string): string | null {
  for (const candidate of [CONFIG_FILE, "raiton.i18n.json"]) {
    const target = path.join(workdir, candidate)
    if (fs.existsSync(target)) return target
  }
  return null
}

export async function loadProjectConfig(workdir: string): Promise<I18nConfigInput> {
  const file = configPath(workdir)
  if (file) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8"))
      if (!isPlainObject(parsed)) {
        throw new Error("La configuration doit être un objet JSON.")
      }
      if (parsed.configVersion !== undefined && parsed.configVersion !== CONFIG_VERSION) {
        throw new I18nError(I18N_ERRORS.CONTRACT_INCOMPATIBLE, {
          file: path.relative(workdir, file),
          configVersion: parsed.configVersion,
          supported: CONFIG_VERSION,
        })
      }
      return parsed as I18nConfigInput
    } catch (error: any) {
      if (error instanceof I18nError) throw error
      throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {
        file: path.relative(workdir, file),
        message: error?.message ?? String(error),
      })
    }
  }
  for (const candidate of ["raiton.config.ts", "raiton.config.js", "raiton.config.mjs"]) {
    const target = path.join(workdir, candidate)
    if (!fs.existsSync(target)) continue
    try {
      const module = await import(pathToFileURL(target).href)
      const value = module.default ?? module.config ?? {}
      const i18n = value.i18n ?? value.module ?? {}
      return isPlainObject(i18n) ? i18n : {}
    } catch (error: any) {
      throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {
        file: candidate,
        message: error?.message ?? String(error),
      })
    }
  }
  return {}
}

export async function loadResolvedConfig(workdir: string): Promise<I18nConfig> {
  return resolveI18nConfig(await loadProjectConfig(workdir))
}

export function writeProjectConfig(workdir: string, config: I18nConfigInput): string {
  const target = path.join(workdir, CONFIG_FILE)
  const payload = {configVersion: CONFIG_VERSION, ...config}
  fs.writeFileSync(target, `${JSON.stringify(payload, null, 2)}\n`, "utf-8")
  return target
}

export function capabilitySummary(
  config: I18nConfig,
): Array<{id: CapabilityId; enabled: boolean; implemented: boolean}> {
  return CAPABILITIES.map(id => ({
    id,
    enabled: config.capabilities.includes(id),
    implemented: IMPLEMENTED_CAPABILITIES.includes(id),
  }))
}
