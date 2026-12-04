import "reflect-metadata"
import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {CommandBus, QueryBus} from "raiton/core"
import * as i18n from "../source/index.ts"
import {
  I18nHealthQuery,
  NegotiateQuery,
  PublishCatalogCommand,
  RunCiCheckCommand,
  TranslateQuery,
} from "../source/cqrs/contracts.ts"
import "../source/cqrs/handlers.ts"
import {clean, makeKernel} from "./helpers.ts"

afterEach(() => clean())

describe("i18n public surface", () => {
  it("exports contracts, adapter, services, decorators and persistence", () => {
    expect(i18n.I18nKernel).toBeDefined()
    expect(i18n.I18nRuntime).toBeDefined()
    expect(i18n.MemoryI18nAdapter).toBeDefined()
    expect(i18n.I18nPlugin).toBeDefined()
    expect(i18n.CatalogService).toBeDefined()
    expect(i18n.IcuService).toBeDefined()
    expect(i18n.NegotiationService).toBeDefined()
    expect(i18n.TenantOverrideService).toBeDefined()
    expect(i18n.TranslationService).toBeDefined()
    expect(i18n.CiService).toBeDefined()
    expect(i18n.Translatable).toBeDefined()
    expect(i18n.Localized).toBeDefined()
    expect(i18n.Overridable).toBeDefined()
    expect(i18n.I18N_ERRORS.VARIABLE_MISSING.code).toBe("I18N_VARIABLE_MISSING")
    expect(i18n.CANONICAL_ENTITIES.length).toBe(7)
    expect(Object.values(i18n.I18N_HTTP_CONTRACTS).every(contract => contract.scopes.length > 0)).toBe(true)
    expect(i18n.I18N_AGENT_TOOLS.map(tool => tool.name)).toEqual([
      "i18n.translate",
      "i18n.catalog",
      "i18n.locales",
      "i18n.negotiate",
      "i18n.override",
    ])
  })

  it("collects decorator metadata without transforming values", () => {
    class Screen {
      @i18n.Translatable({namespace: "app", key: "welcome"})
      title!: string

      @i18n.Localized({locale: "fr"})
      label!: string

      @i18n.Overridable({tenantId: "alpha", scope: "brand", priority: 2})
      banner!: string

      name!: string
    }
    expect(i18n.translatableFields(Screen).title.key).toBe("welcome")
    expect(i18n.localizedFields(Screen).label.locale).toBe("fr")
    expect(i18n.overridableFields(Screen).banner.scope).toBe("brand")
    expect(i18n.overridableFields(Screen).banner.priority).toBe(2)
  })

  it("runs the same handlers through the Raiton CQRS buses", async () => {
    await makeKernel()

    const published: any = await CommandBus.current.execute(PublishCatalogCommand, {
      namespace: "app",
      locale: "fr",
      messages: [
        {key: "welcome", value: "Bienvenue"},
        {key: "inbox", value: "{count, plural, one {# message} other {# messages}}"},
      ],
    })
    expect(published.catalog.namespace).toBe("app")

    const translated: any = await QueryBus.current.execute(TranslateQuery, {
      key: "inbox",
      locale: "fr",
      namespace: "app",
      variables: {count: 2},
    })
    expect(translated.value).toBe("2 messages")

    const negotiated: any = await QueryBus.current.execute(NegotiateQuery, {
      acceptLanguage: "en-US,en;q=0.9",
    })
    expect(negotiated.locale).toBe("en")

    const check: any = await CommandBus.current.execute(RunCiCheckCommand, {
      namespace: "app",
      keys: ["welcome"],
    })
    expect(check.status).toBe("fail")

    const health: any = await QueryBus.current.execute(I18nHealthQuery, {})
    expect(health.status).not.toBe("unhealthy")
  })

  it("matches the versioned contract snapshot", () => {
    const snapshotPath = path.join(import.meta.dir, "__snapshots__", "contracts.snapshot.json")
    const expected = JSON.parse(fs.readFileSync(snapshotPath, "utf-8"))
    const http = Object.fromEntries(
      Object.entries(i18n.I18N_HTTP_CONTRACTS).map(([key, value]) => [
        key,
        {method: value.method, path: value.path},
      ]),
    )
    const cqrs = Object.values(i18n)
      .filter((value: any) =>
        value
        && typeof value === "object"
        && typeof value.name === "string"
        && (value.kind === "command" || value.kind === "query"))
      .map((value: any) => ({name: value.name, kind: value.kind, version: value.version}))
      .sort((left: any, right: any) => left.name.localeCompare(right.name))
    const events = Object.values(i18n.I18N_EVENTS)
      .map((value: any) => ({name: value.name, version: value.version}))
      .sort((left: any, right: any) => left.name.localeCompare(right.name))
    const agents = i18n.I18N_AGENT_TOOLS.map(tool => ({name: tool.name, scopes: tool.scopes}))
    const studio = i18n.I18N_STUDIO_RESOURCES.map(resource => resource.name)
    expect({http, cqrs, events, agents, studio}).toEqual(expected)
  })
})
