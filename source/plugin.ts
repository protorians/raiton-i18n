import "reflect-metadata"
import fs from "node:fs"
import path from "node:path"
import {pathToFileURL} from "node:url"
import {Plugin} from "raiton/framework"
import {Application, RaitonConfig} from "raiton/core"
import type {PluginScope} from "raiton/core"
import type {I18nAdapter, I18nConfigInput, I18nHealthReport} from "./types.ts"
import {MemoryI18nAdapter} from "./adapters/memory.ts"
import {I18nKernel, I18nRuntime} from "./kernel.ts"
import {CONTRACT_VERSION, loadProjectConfig, resolveI18nConfig} from "./config.ts"
import {I18N_EVENTS} from "./events.ts"
import {I18N_ERRORS, I18nError} from "./errors.ts"

let providedAdapter: I18nAdapter | (() => I18nAdapter) | null = null
let lastKernel: I18nKernel | null = null

export function setI18nAdapter(adapter: I18nAdapter | (() => I18nAdapter) | null): void {
  providedAdapter = adapter
}

export function getI18nAdapter(): I18nAdapter {
  if (!providedAdapter) return new MemoryI18nAdapter()
  return typeof providedAdapter === "function" ? providedAdapter() : providedAdapter
}

export function getI18nKernel(): I18nKernel | null {
  return lastKernel
}

async function moduleConfig(project: Record<string, any>): Promise<I18nConfigInput> {
  const i18n = project.i18n ?? {}
  const nested = i18n.module ?? project.i18nModule ?? {}
  const adapter = i18n.adapter
  if (adapter && typeof adapter === "object" && Array.isArray(adapter.capabilities)) {
    providedAdapter = adapter as I18nAdapter
  }
  const fileConfig = await loadProjectConfig(process.cwd())
  return {...fileConfig, ...nested} as I18nConfigInput
}

async function generatedAdapter(
  config: ReturnType<typeof resolveI18nConfig>,
  project: Record<string, any>,
): Promise<I18nAdapter | undefined> {
  if (providedAdapter) return undefined
  const orm = config.persistence.orm
  if (!orm) return undefined
  const candidates = [
    path.join("source", "i18n", "persistence", String(orm), "adapter.ts"),
    path.join(config.persistence.directory, "i18n", "persistence", String(orm), "adapter.ts"),
    path.join(config.persistence.directory, "adapter.ts"),
  ]
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue
    try {
      const module = await import(pathToFileURL(path.resolve(candidate)).href)
      const factoryName = Object.keys(module).find(key => /^create.*I18nAdapter$/.test(key))
      const token = (typeof project.orm === "string" ? project.orm : project.orm?.token) ?? orm
      const provider = Application.container.get(token) as any
      const db = provider?.db ?? provider?.client ?? provider?.connection ?? provider
      if (module.default && Array.isArray(module.default.capabilities)) return module.default as I18nAdapter
      if (factoryName && typeof module[factoryName] === "function") {
        if (!db) throw new Error(`Le provider ORM "${token}" est introuvable dans le conteneur.`)
        const adapter = module[factoryName](db)
        if (adapter && Array.isArray(adapter.capabilities)) return adapter as I18nAdapter
      }
      throw new Error(`Le fichier ${candidate} n'expose pas de fabrique d'adaptateur.`)
    } catch (error: any) {
      throw new I18nError(I18N_ERRORS.ADAPTER_INCOMPLETE, {
        file: candidate,
        message: error?.message ?? String(error),
        hint: "Générez le kit ORM Raiton et vérifiez le token du provider.",
      })
    }
  }
  return undefined
}

/** Idempotent module plugin: configures the kernel and publishes lifecycle events. */
@Plugin({name: "raiton-i18n"})
export class I18nPlugin {
  async setup(scope: PluginScope): Promise<void> {
    const project = RaitonConfig.toObject() as Record<string, any>
    const input = await moduleConfig(project)
    const config = resolveI18nConfig(input)
    const configuredAdapter = await generatedAdapter(config, project)
    const kernel = new I18nKernel(config, {adapter: configuredAdapter ?? getI18nAdapter()})
    await kernel.initialize()
    lastKernel = kernel
    I18nRuntime.use(kernel)

    scope.addHook("onStart", async () => {
      await kernel.emit("I18nStarted", {
        capabilities: config.capabilities,
        adapter: kernel.adapter.name,
        defaultLocale: config.defaultLocale,
        contractVersion: CONTRACT_VERSION,
      }, {})
    })

    if (typeof (scope as any).use === "function") {
      ;(scope as any).use(async ({context, next}: any) => {
        context.state.i18nModule = {
          name: "@raiton/i18n",
          capabilities: config.capabilities,
          adapter: kernel.adapter.name,
          defaultLocale: config.defaultLocale,
        }
        return next()
      })
    }
  }
}

export async function i18nHealth(
  kernel: I18nKernel | null = I18nRuntime.current,
): Promise<I18nHealthReport> {
  if (!kernel) {
    return {
      status: "unhealthy",
      mode: "single",
      adapter: "none",
      defaultLocale: "fr",
      capabilities: [],
      contractVersion: CONTRACT_VERSION,
      migrations: {applied: 0, pending: ["kernel"]},
      counts: {locales: 0, namespaces: 0, catalogs: 0, messages: 0, translations: 0, overrides: 0},
      checks: [{
        name: "kernel",
        status: "fail",
        message: "Kernel non configuré",
        remediation: "Montez I18nPlugin ou appelez I18nRuntime.use(kernel).",
      }],
    }
  }
  return kernel.health()
}

export {I18N_EVENTS}
