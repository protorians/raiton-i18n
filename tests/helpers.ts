import "reflect-metadata"
import {MemoryI18nAdapter} from "../source/adapters/memory.ts"
import {I18nKernel, I18nRuntime, createI18nKernel} from "../source/kernel.ts"
import {IMPLEMENTED_CAPABILITIES, type I18nAdapter, type I18nConfigInput} from "../source/types.ts"

export class TestClock {
  current: number

  constructor(start = Date.parse("2026-01-01T00:00:00.000Z")) {
    this.current = start
  }

  now = (): number => this.current

  advance(ms: number): number {
    this.current += ms
    return this.current
  }
}

export function config(input: I18nConfigInput = {}): I18nConfigInput {
  return {
    mode: "single",
    capabilities: [...IMPLEMENTED_CAPABILITIES],
    ...input,
  }
}

export interface KernelHarness {
  kernel: I18nKernel
  adapter: MemoryI18nAdapter
  clock: TestClock
}

export async function makeKernel(
  input: I18nConfigInput = {},
  options: {adapter?: I18nAdapter; clock?: TestClock} = {},
): Promise<KernelHarness> {
  const adapter = options.adapter instanceof MemoryI18nAdapter ? options.adapter : new MemoryI18nAdapter()
  const clock = options.clock ?? new TestClock()
  const kernel = await createI18nKernel(config(input), {
    adapter: options.adapter ?? adapter,
    now: clock.now,
  })
  I18nRuntime.use(kernel)
  return {kernel, adapter, clock}
}

export async function seedCatalog(kernel: I18nKernel): Promise<void> {
  await kernel.catalog.publish({
    namespace: "app",
    locale: "fr",
    version: "1.0.0",
    messages: [
      {key: "welcome", value: "Bienvenue"},
      {key: "inbox", value: "Vous avez {count, plural, one {# message} other {# messages}}."},
      {key: "greeting", value: "Bonjour {name}, vous êtes {gender, select, female {madame} other {monsieur}}."},
      {key: "price", value: "Prix : {amount, number, ::currency/EUR}"},
      {key: "date", value: "Le {date, date, medium}"},
      {key: "untouched", value: "Conservé"},
    ],
    status: "active",
  })
  await kernel.catalog.publish({
    namespace: "app",
    locale: "en",
    version: "1.0.0",
    messages: [
      {key: "welcome", value: "Welcome"},
      {key: "inbox", value: "You have {count, plural, one {# message} other {# messages}}."},
      {key: "greeting", value: "Hello {name}, you are {gender, select, female {ma'am} other {sir}}."},
      {key: "price", value: "Price: {amount, number, ::currency/EUR}"},
      {key: "date", value: "On {date, date, medium}"},
      {key: "untouched", value: "Kept"},
    ],
    status: "active",
  })
}

export function clean(): void {
  I18nRuntime.reset()
}
