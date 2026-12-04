import "reflect-metadata"
import {afterEach, describe, expect, it} from "bun:test"
import {
  CAPABILITIES,
  CAPABILITY_DEFINITIONS,
  DEFAULT_I18N_CONFIG,
  IMPLEMENTED_CAPABILITIES,
  MemoryI18nAdapter,
  resolveI18nConfig,
} from "../source/index.ts"
import {I18N_ERRORS, I18nError} from "../source/errors.ts"
import {clean, makeKernel} from "./helpers.ts"

afterEach(() => clean())

describe("i18n foundation", () => {
  it("resolves safe defaults and every implemented capability", () => {
    const resolved = resolveI18nConfig({})
    expect(resolved.mode).toBe("single")
    expect(resolved.capabilities).toEqual([...IMPLEMENTED_CAPABILITIES])
    expect(resolved.defaultLocale).toBe("fr")
    expect(resolved.supportedLocales).toEqual(["fr", "en"])
    expect(resolved.missing).toBe("error")
    expect(resolved.strict).toBe(true)
    expect(resolved.overrides.enabled).toBe(true)
    expect(resolved.ci.failOnMissing).toBe(true)
    expect(DEFAULT_I18N_CONFIG.persistence.dialect).toBe("postgres")
    expect(CAPABILITIES.length).toBe(6)
  })

  it("normalizes codes and aliases and pulls dependencies in", () => {
    const resolved = resolveI18nConfig({capabilities: ["003", "overrides"]})
    expect(resolved.capabilities).toEqual(["foundation", "catalogs", "icu", "tenant-overrides"])
  })

  it("rejects unknown capabilities and invalid configuration", () => {
    expect(() => resolveI18nConfig({capabilities: ["nope"]})).toThrow(I18nError)
    expect(() => resolveI18nConfig({defaultLocale: "xx"})).toThrow(I18nError)
    expect(() => resolveI18nConfig({defaultLocale: "de"})).toThrow(I18nError)
    expect(() => resolveI18nConfig({cache: {ttlSeconds: 0}})).toThrow(I18nError)
    expect(() => resolveI18nConfig({overrides: {maxPriority: 0}})).toThrow(I18nError)
    expect(() => resolveI18nConfig({persistence: {dialect: "oracle" as any}})).toThrow(I18nError)
  })

  it("refuses an incomplete adapter before the first request", async () => {
    const adapter = new MemoryI18nAdapter()
    ;(adapter as any).capabilities = ["foundation", "catalogs"]
    await expect(makeKernel({capabilities: [...IMPLEMENTED_CAPABILITIES]}, {adapter})).rejects.toMatchObject({
      code: I18N_ERRORS.ADAPTER_INCOMPLETE.code,
    })
  })

  it("registers the default locale and reports a healthy diagnostic", async () => {
    const {kernel} = await makeKernel()
    const health = await kernel.health()
    expect(health.status).toBe("healthy")
    expect(health.adapter).toBe("memory")
    expect(health.defaultLocale).toBe("fr")
    expect(health.capabilities).toEqual([...IMPLEMENTED_CAPABILITIES])
    expect(health.counts.locales).toBe(2)
    expect(health.checks.every(check => check.status !== "fail")).toBe(true)
  })

  it("emits lifecycle events and exposes the runtime", async () => {
    const {kernel} = await makeKernel()
    const events: string[] = []
    kernel.on("I18nStarted", (_name) => {
      events.push("started")
    })
    await kernel.emit("I18nStarted", {capabilities: configCapabilities()})
    expect(events).toEqual(["started"])
  })

  it("declares routes, commands, MCP tools and events per capability", () => {
    for (const definition of CAPABILITY_DEFINITIONS) {
      expect(definition.routes.length).toBeGreaterThan(0)
      expect(definition.commands.length).toBeGreaterThan(0)
      expect(Array.isArray(definition.mcpTools)).toBe(true)
      expect(definition.events.length).toBeGreaterThan(0)
    }
    expect(CAPABILITY_DEFINITIONS.find(item => item.id === "ci")?.mcpTools).toEqual(["i18n.catalog"])
  })

  it("supports multi-tenant mode and tenant isolation", async () => {
    const {kernel} = await makeKernel({mode: "multi"})
    expect(kernel.config.mode).toBe("multi")
    await kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      tenantId: "alpha",
      messages: [{key: "tenant", value: "Alpha"}],
    })
    const alpha = await kernel.catalog.listCatalogs({tenantId: "alpha"})
    const beta = await kernel.catalog.listCatalogs({tenantId: "beta"})
    expect(alpha.length).toBe(1)
    expect(beta.length).toBe(0)
  })
})

function configCapabilities(): string[] {
  return [...IMPLEMENTED_CAPABILITIES]
}
