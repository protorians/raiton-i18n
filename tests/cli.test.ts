import "reflect-metadata"
import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {I18nCliService} from "../source/cli/service.ts"
import {CONFIG_FILE} from "../source/config.ts"
import {clean} from "./helpers.ts"

const directories: string[] = []

function workdir(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "raiton-i18n-cli-"))
  directories.push(directory)
  return directory
}

afterEach(() => {
  clean()
  for (const directory of directories.splice(0)) {
    fs.rmSync(directory, {recursive: true, force: true})
  }
})

describe("i18n CLI", () => {
  it("initializes a versioned configuration and the persistence plan", async () => {
    const directory = workdir()
    const service = new I18nCliService(directory)

    const dryRun = await service.init({dryRun: true})
    expect(dryRun.code).toBe(0)
    expect(fs.existsSync(path.join(directory, CONFIG_FILE))).toBe(false)

    const result = await service.init({preset: "local", orm: "generic", dialect: "postgres"})
    expect(result.code).toBe(0)
    expect(fs.existsSync(path.join(directory, CONFIG_FILE))).toBe(true)

    const config = JSON.parse(fs.readFileSync(path.join(directory, CONFIG_FILE), "utf-8"))
    expect(config.configVersion).toBe(1)
    expect(config.capabilities).toContain("tenant-overrides")
    expect(fs.existsSync(path.join(directory, "source/database/schema.sql"))).toBe(true)
    expect(fs.existsSync(path.join(directory, "source/database/adapter.ts"))).toBe(true)

    const schema = fs.readFileSync(path.join(directory, "source/database/schema.sql"), "utf-8")
    expect(schema).toContain("i18n_catalogs")
    expect(schema).toContain("i18n_overrides")
    expect(schema).toContain("i18n_translations")
  })

  it("refuses to overwrite without --force", async () => {
    const directory = workdir()
    const service = new I18nCliService(directory)
    expect((await service.init({})).code).toBe(0)
    const second = await service.init({})
    expect(second.code).toBe(2)
    expect(second.message).toContain("I18N_CONFIG_INVALID")
  })

  it("runs doctor, capabilities, sync, translate, check and generate", async () => {
    const directory = workdir()
    const service = new I18nCliService(directory)
    await service.init({})

    const doctor = await service.doctor({json: true})
    expect(doctor.code).toBe(0)
    expect((doctor.data as any).status).not.toBe("unhealthy")

    const capabilities = await service.capabilities({json: true})
    expect(capabilities.code).toBe(0)
    expect((capabilities.data as any[]).length).toBe(6)
    expect((capabilities.data as any[]).find(item => item.id === "icu").enabled).toBe(true)

    const catalogFile = path.join(directory, "catalog.json")
    fs.writeFileSync(catalogFile, JSON.stringify({
      namespace: "app",
      locale: "fr",
      messages: [
        {key: "welcome", value: "Bienvenue"},
        {key: "inbox", value: "{count, plural, one {# message} other {# messages}}"},
      ],
    }))
    const sync = await service.sync({file: "catalog.json"})
    expect(sync.code).toBe(0)

    const translated = await service.translate({
      key: "inbox",
      locale: "fr",
      namespace: "app",
      variables: JSON.stringify({count: 2}),
    })
    expect(translated.code).toBe(0)
    expect((translated.data as any).value).toBe("2 messages")

    const check = await service.check({namespace: "app", keys: "welcome,missing"})
    expect(check.code).toBe(1)
    expect((check.data as any).missing.some((item: any) => item.key === "missing")).toBe(true)

    const generated = await service.generate({orm: "prisma", dialect: "sqlite", dryRun: true})
    expect(generated.code).toBe(0)
    expect((generated.data as any).entities).toContain("TenantOverride")
  })

  it("negotiates and manages tenant overrides from the CLI", async () => {
    const directory = workdir()
    const service = new I18nCliService(directory)
    await service.init({mode: "multi"})
    await service.sync({
      catalog: JSON.stringify({
        namespace: "app",
        locale: "fr",
        messages: [{key: "title", value: "Titre"}],
      }),
    })

    const negotiated = await service.negotiate({acceptLanguage: "en-US,en;q=0.9"})
    expect(negotiated.code).toBe(0)
    expect((negotiated.data as any).locale).toBe("en")

    const declared = await service.override({
      action: "declare",
      tenant: "alpha",
      namespace: "app",
      key: "title",
      locale: "fr",
      value: "Titre Alpha",
    })
    expect(declared.code).toBe(0)
    const listed = await service.override({action: "list", tenant: "alpha"})
    expect((listed.data as any[]).length).toBe(1)
    const deleted = await service.override({
      action: "delete",
      id: (listed.data as any[])[0].id,
      tenant: "alpha",
    })
    expect(deleted.code).toBe(0)
  })
})
