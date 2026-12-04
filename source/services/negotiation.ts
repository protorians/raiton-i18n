import type {
  I18nConfig,
  I18nEventContext,
  NegotiationOptions,
  NegotiationResult,
} from "../types.ts"
import {I18N_ERRORS, I18nError} from "../errors.ts"
import type {CatalogService} from "./catalog.ts"

const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2}|-\d{3})?$/

function normalize(code: string): string {
  const parts = code.replace(/_/g, "-").split("-").filter(Boolean)
  if (parts.length === 0) return ""
  const language = parts[0].toLowerCase()
  if (!/^[a-z]{2,3}$/.test(language)) return ""
  let result = language
  if (parts[1] && /^[A-Za-z]{4}$/.test(parts[1])) {
    result += `-${parts[1][0].toUpperCase()}${parts[1].slice(1).toLowerCase()}`
  } else if (parts[1] && /^[A-Za-z]{2}$/.test(parts[1])) {
    result += `-${parts[1].toUpperCase()}`
  } else if (parts[1] && /^\d{3}$/.test(parts[1])) {
    result += `-${parts[1]}`
  }
  return LOCALE_PATTERN.test(result) ? result : ""
}

function base(code: string): string {
  return code.split("-")[0]
}

export interface ParsedLanguage {
  tag: string
  quality: number
}

export function parseAcceptLanguage(header?: string): ParsedLanguage[] {
  if (!header || !header.trim()) return []
  const parsed: ParsedLanguage[] = []
  for (const token of header.split(",")) {
    const [rawTag, ...params] = token.trim().split(";")
    const tag = normalize(rawTag?.trim() ?? "")
    if (!tag) continue
    let quality = 1
    for (const param of params) {
      const [key, value] = param.trim().split("=")
      if (key?.toLowerCase() === "q") {
        const q = Number(value)
        quality = Number.isFinite(q) ? Math.min(1, Math.max(0, q)) : 0
      }
    }
    if (quality > 0) parsed.push({tag, quality})
  }
  return parsed
    .sort((left, right) => right.quality - left.quality)
    .filter((entry, index, list) => list.findIndex(item => item.tag === entry.tag) === index)
}

export class NegotiationService {
  constructor(
    private readonly config: I18nConfig,
    private readonly catalog: CatalogService,
    private readonly emit: (name: string, payload: Record<string, unknown>, context?: I18nEventContext) => Promise<void>,
  ) {}

  async negotiate(options: NegotiationOptions = {}): Promise<NegotiationResult> {
    const supported = [...this.config.supportedLocales]
    const requested: string[] = []
    const preferences = (options.preferred ?? []).map(item => normalize(item)).filter(Boolean)
    const header = parseAcceptLanguage(options.acceptLanguage).map(item => item.tag)
    const strategy = options.strategy ?? this.config.negotiation.strategy

    if (strategy === "preference" || (strategy === "hybrid" && this.config.negotiation.preferUser)) {
      if (preferences.length > 0) {
        requested.push(...preferences, ...header)
      } else {
        requested.push(...header)
      }
    } else {
      requested.push(...header, ...preferences)
    }
    const uniqueRequested = requested.filter((item, index, list) => list.indexOf(item) === index)

    const match = (candidate: string): string | null => {
      if (supported.includes(candidate)) return candidate
      const language = base(candidate)
      return supported.find(locale => base(locale) === language) ?? null
    }

    for (const candidate of uniqueRequested) {
      const matched = match(candidate)
      if (matched) {
        const chain = this.catalog.fallbackChain(matched)
        const result: NegotiationResult = {
          locale: matched,
          requested: uniqueRequested,
          supported,
          matched: true,
          source: preferences.includes(candidate) ? "preference" : "header",
          reason: candidate === matched ? "exact" : `language:${base(candidate)}`,
          chain,
        }
        await this.emit("I18nLocaleNegotiated", {
          locale: result.locale,
          requested: result.requested,
          source: result.source,
          reason: result.reason,
          chain: result.chain,
        }, {tenantId: options.tenantId})
        return result
      }
    }

    if (!supported.includes(this.config.defaultLocale)) {
      throw new I18nError(I18N_ERRORS.DEFAULT_LOCALE_MISSING, {locale: this.config.defaultLocale})
    }
    const result: NegotiationResult = {
      locale: this.config.defaultLocale,
      requested: uniqueRequested,
      supported,
      matched: false,
      source: "default",
      reason: uniqueRequested.length === 0 ? "no-preference" : "unsupported",
      chain: this.catalog.fallbackChain(this.config.defaultLocale),
    }
    await this.emit("I18nLocaleNegotiated", {
      locale: result.locale,
      requested: result.requested,
      source: result.source,
      reason: result.reason,
      chain: result.chain,
    }, {tenantId: options.tenantId})
    return result
  }
}
