import "reflect-metadata"
import {afterEach, describe, expect, it} from "bun:test"
import {I18N_ERRORS} from "../source/errors.ts"
import {analyzeTemplate} from "../source/services/icu.ts"
import {clean, makeKernel, seedCatalog} from "./helpers.ts"

afterEach(() => clean())

describe("catalogs and ICU rendering", () => {
  it("renders plurals, selects, numbers and dates", async () => {
    const {kernel} = await makeKernel()
    await seedCatalog(kernel)

    const one = await kernel.translations.translate("inbox", {
      locale: "fr",
      namespace: "app",
      variables: {count: 1},
    })
    expect(one.value).toBe("Vous avez 1 message.")
    const many = await kernel.translations.translate("inbox", {
      locale: "en",
      namespace: "app",
      variables: {count: 3},
    })
    expect(many.value).toBe("You have 3 messages.")

    const greeting = await kernel.translations.translate("greeting", {
      locale: "fr",
      namespace: "app",
      variables: {name: "Ada", gender: "female"},
    })
    expect(greeting.value).toContain("Bonjour Ada")
    expect(greeting.value).toContain("madame")

    const price = await kernel.translations.translate("price", {
      locale: "fr",
      namespace: "app",
      variables: {amount: 12.5},
    })
    expect(price.value).toContain("12,50")
    expect(price.value).toContain("€")

    const date = await kernel.translations.translate("date", {
      locale: "en",
      namespace: "app",
      variables: {date: "2026-12-04T00:00:00.000Z"},
    })
    expect(date.value).toContain("2026")
  })

  it("applies the declared fallback chain and traces the decision", async () => {
    const {kernel} = await makeKernel()
    await kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [{key: "only-fr", value: "Seulement français"}],
    })
    const result = await kernel.translations.translate("only-fr", {
      locale: "en",
      namespace: "app",
    })
    expect(result.value).toBe("Seulement français")
    expect(result.locale).toBe("fr")
    expect(result.trace.fallbackUsed).toBe(true)
    expect(result.trace.chain).toEqual(["en", "fr"])
  })

  it("fails closed on missing variables in strict mode and tolerates them otherwise", async () => {
    const {kernel} = await makeKernel()
    await kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [{key: "hello", value: "Bonjour {name}"}],
    })
    await expect(kernel.translations.translate("hello", {
      locale: "fr",
      namespace: "app",
      variables: {},
      strict: true,
    })).rejects.toMatchObject({code: I18N_ERRORS.VARIABLE_MISSING.code})

    const tolerant = await kernel.translations.translate("hello", {
      locale: "fr",
      namespace: "app",
      variables: {},
      strict: false,
    })
    expect(tolerant.value).toBe("Bonjour {name}")
    expect(tolerant.missing).toEqual(["name"])
  })

  it("rejects malformed ICU messages at load time", async () => {
    const {kernel} = await makeKernel()
    await expect(kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [{key: "broken", value: "Bonjour {name"}],
    })).rejects.toMatchObject({code: I18N_ERRORS.MESSAGE_INVALID.code})

    await expect(kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [{key: "broken", value: "{count, plural, one {un}}"}],
    })).rejects.toMatchObject({code: I18N_ERRORS.MESSAGE_INVALID.code})

    expect(analyzeTemplate("{count, plural, one {#} other {#}}").valid).toBe(true)
    expect(analyzeTemplate("{count, plural, one {#}}").valid).toBe(false)
  })

  it("detects duplicate keys inside a catalog", async () => {
    const {kernel} = await makeKernel()
    await expect(kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [
        {key: "dup", value: "Un"},
        {key: "dup", value: "Deux"},
      ],
    })).rejects.toMatchObject({code: I18N_ERRORS.MESSAGE_DUPLICATE.code})
  })
})

describe("locale negotiation", () => {
  it("honours quality factors and language fallback", async () => {
    const {kernel} = await makeKernel()
    const result = await kernel.negotiation.negotiate({
      acceptLanguage: "de-DE;q=0.9, en-US;q=0.8, fr;q=0.2",
    })
    expect(result.locale).toBe("en")
    expect(result.matched).toBe(true)
    expect(result.source).toBe("header")
    expect(result.chain).toEqual(["en", "fr"])
  })

  it("lets an authorized user preference win over the header", async () => {
    const {kernel} = await makeKernel()
    const result = await kernel.negotiation.negotiate({
      acceptLanguage: "en-US,en;q=0.9",
      preferred: ["fr-CA"],
    })
    expect(result.locale).toBe("fr")
    expect(result.source).toBe("preference")
  })

  it("falls back to the default locale and traces an unsupported request", async () => {
    const {kernel} = await makeKernel()
    const result = await kernel.negotiation.negotiate({acceptLanguage: "ja-JP"})
    expect(result.locale).toBe("fr")
    expect(result.matched).toBe(false)
    expect(result.reason).toBe("unsupported")
  })
})

describe("tenant overrides", () => {
  it("applies the highest active priority for the right tenant only", async () => {
    const {kernel} = await makeKernel({mode: "multi"})
    await kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [{key: "title", value: "Titre commun"}],
    })
    await kernel.overrides.declare({
      tenantId: "alpha",
      namespace: "app",
      key: "title",
      locale: "fr",
      value: "Titre Alpha",
      priority: 5,
    })
    await kernel.overrides.declare({
      tenantId: "alpha",
      namespace: "app",
      key: "title",
      locale: "fr",
      value: "Titre Alpha prioritaire",
      priority: 10,
    })

    const alpha = await kernel.translations.translate("title", {
      locale: "fr",
      namespace: "app",
      tenantId: "alpha",
    })
    expect(alpha.value).toBe("Titre Alpha prioritaire")
    expect(alpha.trace.source).toBe("override")
    expect(alpha.trace.version).toBeTruthy()

    const beta = await kernel.translations.translate("title", {
      locale: "fr",
      namespace: "app",
      tenantId: "beta",
    })
    expect(beta.value).toBe("Titre commun")
  })

  it("rejects an invalid override and reports the anomaly", async () => {
    const {kernel} = await makeKernel({mode: "multi"})
    await expect(kernel.overrides.declare({
      tenantId: "alpha",
      namespace: "app",
      key: "title",
      locale: "fr",
      value: "{broken",
    })).rejects.toMatchObject({code: I18N_ERRORS.OVERRIDE_INVALID.code})
  })

  it("masks direct identifiers in exports", async () => {
    const {kernel} = await makeKernel({mode: "multi"})
    const override = await kernel.overrides.declare({
      tenantId: "alpha",
      namespace: "app",
      key: "contact",
      locale: "fr",
      value: "Écrivez à user@example.com ou +33 6 12 34 56 78",
    })
    const masked = kernel.overrides.maskForExport(override)
    expect(masked.value).not.toContain("user@example.com")
    expect(masked.value).not.toContain("+33 6 12 34 56 78")
  })
})

describe("translation CI", () => {
  it("fails on missing keys and translations with locale, namespace and key", async () => {
    const {kernel} = await makeKernel()
    await kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [
        {key: "one", value: "Un"},
        {key: "two", value: "Deux"},
      ],
    })
    const result = await kernel.ci.check({namespace: "app", keys: ["one", "three"]})
    expect(result.status).toBe("fail")
    expect(result.missing.some(item => item.key === "three")).toBe(true)
    expect(result.missing.some(item => item.key === "two" && item.locale === "en")).toBe(true)
    expect(result.missing.every(item => item.namespace === "app")).toBe(true)
  })

  it("extracts keys from source snippets", async () => {
    const {kernel} = await makeKernel()
    const result = kernel.ci.extract({
      namespace: "app",
      files: [
        {path: "a.ts", content: `const a = t("welcome")\nconst b = i18n.t("inbox")`},
        {path: "b.tsx", content: `<T key="date" />`},
      ],
    })
    expect(result.keys).toEqual(["date", "inbox", "welcome"])
    expect(result.byFile["a.ts"]).toEqual(["inbox", "welcome"])
  })

  it("flags obsolete keys without deleting them", async () => {
    const {kernel, clock, adapter} = await makeKernel()
    await kernel.catalog.publish({
      namespace: "app",
      locale: "fr",
      messages: [{key: "old", value: "Ancien"}],
    })
    clock.advance(120 * 86_400_000)
    const message = await adapter.findMessage("app", "old")
    expect(message).not.toBeNull()
    await adapter.saveMessage({...message!, updatedAt: new Date(0).toISOString()})
    const result = await kernel.ci.check({namespace: "app", keys: ["new"], obsoleteAfterDays: 90})
    expect(result.obsolete.some(item => item.key === "old")).toBe(true)
    expect(await adapter.findMessage("app", "old")).not.toBeNull()
  })
})
