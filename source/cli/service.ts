import fs from "node:fs"
import path from "node:path"
import {MemoryI18nAdapter} from "../adapters/memory.ts"
import {I18nKernel, I18nRuntime, createI18nKernel} from "../kernel.ts"
import {
  CAPABILITY_DEFINITIONS,
  IMPLEMENTED_CAPABILITIES,
  type CatalogInput,
  type CatalogStatus,
  type I18nConfigInput,
  type MissingPolicy,
  type NegotiationStrategy,
  type OverrideScope,
  type TranslationStatus,
} from "../types.ts"
import {
  CONFIG_FILE,
  PRESETS,
  loadProjectConfig,
  presetConfig,
  resolveI18nConfig,
  writeProjectConfig,
  type Preset,
} from "../config.ts"
import {planPersistence, writePersistence, type Dialect, type Orm} from "../persistence/generator.ts"
import {I18N_ERRORS, I18nError, toI18nError} from "../errors.ts"

export interface CliResult {
  code: number
  message?: string
  data?: unknown
}

function splitList(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value !== "string" || !value.trim()) return undefined
  return value.split(",").map(item => item.trim()).filter(Boolean)
}

function readFiles(workdir: string, patterns: string[] = []): Array<{path: string; content: string}> {
  const files: Array<{path: string; content: string}> = []
  const walk = (target: string, depth = 0): void => {
    if (depth > 12 || !fs.existsSync(target)) return
    const stat = fs.statSync(target)
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(target)) {
        if (["node_modules", "dist", "build", ".git", ".raiton"].includes(entry)) continue
        walk(path.join(target, entry), depth + 1)
      }
      return
    }
    if (!/\.(ts|tsx|js|jsx|vue|svelte|json)$/.test(target)) return
    files.push({path: path.relative(workdir, target), content: fs.readFileSync(target, "utf-8")})
  }
  for (const pattern of patterns) walk(path.resolve(workdir, pattern))
  return files
}

function failure(error: unknown): CliResult {
  const normalized = toI18nError(error)
  return {
    code: normalized.status >= 500 ? 2 : 1,
    message: `${normalized.code}: ${normalized.message}`,
    data: normalized.toJSON(),
  }
}

export class I18nCliService {
  private cachedKernel: I18nKernel | null = null

  constructor(private readonly workdir: string = process.cwd()) {}

  private async input(): Promise<I18nConfigInput> {
    return loadProjectConfig(this.workdir)
  }

  reset(): void {
    this.cachedKernel = null
    I18nRuntime.reset()
  }

  async kernel(input?: I18nConfigInput): Promise<I18nKernel> {
    if (!input && this.cachedKernel) {
      I18nRuntime.use(this.cachedKernel)
      return this.cachedKernel
    }
    const config = resolveI18nConfig(input ?? await this.input())
    const kernel = await createI18nKernel(config, {adapter: new MemoryI18nAdapter()})
    this.cachedKernel = kernel
    I18nRuntime.use(kernel)
    return kernel
  }

  async init(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const preset = (options.preset ?? "local") as Preset
      if (!PRESETS.includes(preset)) {
        throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {field: "preset", value: preset, allowed: PRESETS})
      }
      const capabilities = splitList(options.capabilities)
      const locales = splitList(options.locales)
      const defaultLocale = options.defaultLocale ? String(options.defaultLocale) : undefined
      const input: I18nConfigInput = {
        ...presetConfig(preset),
        ...(capabilities ? {capabilities} : {}),
        ...(defaultLocale ? {defaultLocale} : {}),
        ...(locales ? {supportedLocales: locales} : {}),
        ...(options.mode ? {mode: options.mode as I18nConfigInput["mode"]} : {}),
        ...(options.missing ? {missing: options.missing as MissingPolicy} : {}),
        ...(options.orm || options.dialect || options.directory
          ? {
              persistence: {
                ...(options.orm ? {orm: String(options.orm)} : {}),
                ...(options.dialect ? {dialect: options.dialect} : {}),
                ...(options.directory ? {directory: String(options.directory)} : {}),
              },
            }
          : {}),
      }
      const config = resolveI18nConfig(input)
      const target = path.resolve(this.workdir, CONFIG_FILE)
      if (fs.existsSync(target) && !options.force) {
        throw new I18nError(I18N_ERRORS.CONFIG_INVALID, {
          file: CONFIG_FILE,
          hint: "Utilisez --force pour remplacer la configuration existante.",
        })
      }
      const files: string[] = []
      if (!options.dryRun) {
        files.push(writeProjectConfig(this.workdir, config))
        const plan = planPersistence({
          orm: options.orm as Orm | undefined,
          dialect: options.dialect as Dialect | undefined,
          directory: config.persistence.directory,
        })
        files.push(...writePersistence(plan, this.workdir))
      }
      this.reset()
      return {
        code: 0,
        message: options.dryRun
          ? `Configuration prête (${config.capabilities.join(", ")}), aucune écriture.`
          : `@raiton/i18n initialisé : ${config.capabilities.join(", ")}.`,
        data: {
          config: CONFIG_FILE,
          capabilities: config.capabilities,
          defaultLocale: config.defaultLocale,
          supportedLocales: config.supportedLocales,
          adapter: options.adapter ?? "memory",
          files: options.dryRun ? [] : files,
          dryRun: Boolean(options.dryRun),
        },
      }
    } catch (error) {
      return failure(error)
    }
  }

  async doctor(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const health = await kernel.health()
      const failed = health.checks.filter(check => check.status === "fail")
      return {
        code: failed.length === 0 ? 0 : 2,
        message: failed.length === 0
          ? `Internationalisation saine (${health.adapter}, ${health.defaultLocale}, ${health.counts.messages} message(s)).`
          : `Diagnostic en échec : ${failed.map(check => check.name).join(", ")}.`,
        data: health,
      }
    } catch (error) {
      return failure(error)
    }
  }

  async capabilities(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const config = resolveI18nConfig(await this.input(), {allowUnimplemented: true})
      const enabled = new Set(config.capabilities)
      const data = CAPABILITY_DEFINITIONS.map(definition => ({
        id: definition.id,
        code: definition.code,
        label: definition.label,
        requires: definition.requires,
        implemented: IMPLEMENTED_CAPABILITIES.includes(definition.id),
        enabled: enabled.has(definition.id),
      }))
      return {code: 0, data}
    } catch (error) {
      return failure(error)
    }
  }

  async sync(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const file = options.file ?? options.catalog
      if (!file) {
        throw new I18nError(I18N_ERRORS.CATALOG_INVALID, {
          field: "file",
          hint: "Passez --file <catalogue.json> ou --catalog <json>.",
        })
      }
      let payload: any
      if (typeof file === "string" && fs.existsSync(path.resolve(this.workdir, file))) {
        payload = JSON.parse(fs.readFileSync(path.resolve(this.workdir, file), "utf-8"))
      } else {
        payload = JSON.parse(String(file))
      }
      const catalogs: CatalogInput[] = Array.isArray(payload) ? payload : [payload]
      const kernel = await this.kernel()
      const results = []
      for (const catalog of catalogs) {
        results.push(await kernel.catalog.publish({
          ...catalog,
          version: catalog.version ?? options.version,
          status: (catalog.status ?? options.status ?? "active") as CatalogStatus,
          tenantId: catalog.tenantId ?? options.tenant,
        }))
      }
      return {
        code: 0,
        message: `${results.length} catalogue(s) synchronisé(s).`,
        data: results,
      }
    } catch (error) {
      return failure(error)
    }
  }

  async extract(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const patterns = splitList(options.paths) ?? splitList(options.dir) ?? ["source", "app", "components"]
      const files = readFiles(this.workdir, patterns)
      const result = kernel.ci.extract({
        namespace: String(options.namespace ?? "app"),
        files,
        patterns: splitList(options.patterns),
      })
      return {code: 0, message: `${result.keys.length} clé(s) extraite(s).`, data: result}
    } catch (error) {
      return failure(error)
    }
  }

  async check(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const keys = splitList(options.keys)
      const files = options.paths || options.dir
        ? readFiles(this.workdir, splitList(options.paths) ?? splitList(options.dir))
        : undefined
      const result = await kernel.ci.check({
        namespace: options.namespace ? String(options.namespace) : undefined,
        locale: options.locale ? String(options.locale) : undefined,
        keys,
        files,
        obsoleteAfterDays: options.obsoleteAfterDays ? Number(options.obsoleteAfterDays) : undefined,
        tenantId: options.tenant,
      })
      return {
        code: result.status === "fail" ? 1 : 0,
        message: result.status === "fail"
          ? `Contrôle CI en échec : ${result.findings.length} anomalie(s).`
          : result.status === "warn"
            ? `Contrôle CI terminé avec ${result.findings.length} avertissement(s).`
            : "Contrôle CI conforme.",
        data: result,
      }
    } catch (error) {
      return failure(error)
    }
  }

  async translate(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      if (!options.key) throw new I18nError(I18N_ERRORS.MESSAGE_NOT_FOUND, {field: "key"})
      let variables: Record<string, unknown> = {}
      if (options.variables) {
        variables = JSON.parse(String(options.variables))
      }
      const result = await kernel.translations.translate(String(options.key), {
        locale: String(options.locale ?? kernel.config.defaultLocale),
        namespace: options.namespace ? String(options.namespace) : undefined,
        variables,
        tenantId: options.tenant,
      })
      return {code: 0, data: result, message: result.value}
    } catch (error) {
      return failure(error)
    }
  }

  async negotiate(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const result = await kernel.negotiation.negotiate({
        acceptLanguage: options.acceptLanguage,
        preferred: splitList(options.preferred),
        strategy: options.strategy as NegotiationStrategy | undefined,
        tenantId: options.tenant,
      })
      return {code: 0, data: result, message: `Locale ${result.locale} (${result.reason}).`}
    } catch (error) {
      return failure(error)
    }
  }

  async override(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const action = String(options.action ?? "list")
      if (action === "list") {
        const data = await kernel.overrides.list({
          tenantId: options.tenant,
          namespace: options.namespace,
          key: options.key,
          locale: options.locale,
          status: options.status,
        })
        return {code: 0, data}
      }
      if (action === "delete") {
        if (!options.id) {
          throw new I18nError(I18N_ERRORS.OVERRIDE_NOT_FOUND, {field: "id"})
        }
        await kernel.overrides.delete(String(options.id), options.tenant, {actorId: "cli"})
        return {code: 0, message: `Surcharge ${options.id} supprimée.`, data: {deleted: true}}
      }
      const data = await kernel.overrides.declare({
        tenantId: String(options.tenant ?? ""),
        scope: options.scope as OverrideScope | undefined,
        scopeId: options.scopeId,
        namespace: String(options.namespace ?? ""),
        key: String(options.key ?? ""),
        locale: String(options.locale ?? ""),
        value: String(options.value ?? ""),
        priority: options.priority ? Number(options.priority) : undefined,
        status: options.status,
        actor: {actorId: "cli"},
      })
      return {code: 0, message: `Surcharge ${data.id} déclarée.`, data}
    } catch (error) {
      return failure(error)
    }
  }

  async generate(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const plan = planPersistence({
        orm: options.orm as Orm | undefined,
        dialect: options.dialect as Dialect | undefined,
        directory: options.out ? String(options.out) : undefined,
        tablePrefix: options.prefix ? String(options.prefix) : undefined,
      })
      if (options.dryRun) {
        return {
          code: 0,
          message: `Plan ${plan.orm}/${plan.dialect} prêt.`,
          data: {orm: plan.orm, dialect: plan.dialect, directory: plan.directory, entities: plan.entities.map(entity => entity.entity), files: Object.keys(plan.files)},
        }
      }
      const files = writePersistence(plan, this.workdir)
      return {
        code: 0,
        message: `${files.length} fichier(s) généré(s).`,
        data: {orm: plan.orm, dialect: plan.dialect, directory: plan.directory, entities: plan.entities.map(entity => entity.entity), files},
      }
    } catch (error) {
      return failure(error)
    }
  }
}
