import type {
  CiCheckInput,
  CiCheckResult,
  ExtractInput,
  ExtractResult,
  I18nAdapter,
  I18nConfig,
  I18nEventContext,
  I18nFinding,
} from "../types.ts"
import {I18N_ERRORS, I18nError} from "../errors.ts"
import {analyzeTemplate} from "./icu.ts"
import type {CatalogService} from "./catalog.ts"

const DEFAULT_PATTERNS = [
  /(?:\$?t|i18n(?:\.t)?|translate|defineMessage)\(\s*["'`]([^"'`]+)["'`]/g,
  /<T\s+[^>]*key=["']([^"']+)["']/g,
]

export interface CiServiceDeps {
  catalog: CatalogService
  emit: (name: string, payload: Record<string, unknown>, context?: I18nEventContext) => Promise<void>
  now: () => number
}

function finding(
  code: string,
  severity: I18nFinding["severity"],
  message: string,
  extra: Partial<I18nFinding> = {},
): I18nFinding {
  return {code, severity, message, ...extra}
}

export class CiService {
  constructor(
    private readonly adapter: I18nAdapter,
    private readonly config: I18nConfig,
    private readonly deps: CiServiceDeps,
  ) {}

  extract(input: ExtractInput): ExtractResult {
    const patterns = (input.patterns?.length ? input.patterns.map(pattern => new RegExp(pattern, "g")) : DEFAULT_PATTERNS)
    const byFile: Record<string, string[]> = {}
    const keys = new Set<string>()
    for (const file of input.files ?? []) {
      const found: string[] = []
      for (const pattern of patterns) {
        pattern.lastIndex = 0
        let match: RegExpExecArray | null
        while ((match = pattern.exec(file.content)) !== null) {
          const key = match[1]?.trim()
          if (!key) continue
          keys.add(key)
          found.push(key)
        }
      }
      byFile[file.path] = [...new Set(found)].sort()
    }
    if ((input.files?.length ?? 0) === 0) {
      throw new I18nError(I18N_ERRORS.EXTRACTION_FAILED, {
        reason: "no-input",
        hint: "Fournissez des fichiers ou des extraits à analyser.",
      })
    }
    return {keys: [...keys].sort(), byFile, missing: [], invalid: []}
  }

  async check(input: CiCheckInput = {}): Promise<CiCheckResult> {
    const namespaces = input.namespace
      ? [input.namespace]
      : [...new Set((await this.adapter.listMessages()).map(message => message.namespace))]
    const messages = await this.adapter.listMessages()
    const findings: I18nFinding[] = []
    const missing: I18nFinding[] = []
    const invalid: I18nFinding[] = []
    const obsolete: I18nFinding[] = []

    const requestedKeys = input.keys ?? (input.files ? this.extract({
      namespace: input.namespace ?? "app",
      files: input.files,
      tenantId: input.tenantId,
    }).keys : undefined)

    let checked = 0
    for (const namespace of namespaces) {
      const namespaceMessages = messages.filter(message => message.namespace === namespace)
      const locales = input.locale
        ? [input.locale]
        : this.config.supportedLocales
      for (const message of namespaceMessages) {
        const analysis = analyzeTemplate(message.source)
        if (!analysis.valid) {
          const entry = finding("I18N_MESSAGE_INVALID", "error", analysis.error ?? "Message ICU invalide.", {
            namespace,
            key: message.key,
          })
          invalid.push(entry)
          findings.push(entry)
        }
        for (const locale of locales) {
          checked += 1
          if (locale === this.config.defaultLocale) continue
          const translation = await this.adapter.findTranslation(message.id, locale, input.tenantId)
          if (!translation || !translation.value.trim()) {
            const entry = finding("I18N_TRANSLATION_MISSING", "error", `Traduction absente en ${locale}.`, {
              namespace,
              locale,
              key: message.key,
              remediation: `Publiez le catalogue ${namespace} en ${locale} ou déclarez un fallback.`,
            })
            missing.push(entry)
            findings.push(entry)
          } else {
            const translated = analyzeTemplate(translation.value)
            if (!translated.valid) {
              const entry = finding("I18N_TRANSLATION_INVALID", "error", translated.error ?? "Traduction ICU invalide.", {
                namespace,
                locale,
                key: message.key,
              })
              invalid.push(entry)
              findings.push(entry)
            }
          }
        }
      }

      if (requestedKeys) {
        for (const key of requestedKeys) {
          const exists = namespaceMessages.some(message => message.key === key)
          if (!exists) {
            const entry = finding("I18N_KEY_MISSING", "error", `La clé ${key} est utilisée mais absente du catalogue.`, {
              namespace,
              key,
              remediation: "Ajoutez la clé au catalogue ou corrigez l'appel.",
            })
            missing.push(entry)
            findings.push(entry)
          }
        }
        const known = new Set(namespaceMessages.map(message => message.key))
        for (const message of namespaceMessages) {
          if (known.has(message.key) && !requestedKeys.includes(message.key)) {
            const age = this.deps.now() - Date.parse(message.updatedAt)
            const days = age / 86_400_000
            if (days > (input.obsoleteAfterDays ?? this.config.ci.obsoleteAfterDays)) {
              const entry = finding("I18N_KEY_OBSOLETE", "warning", `La clé ${message.key} n'est plus utilisée depuis ${Math.floor(days)} jours.`, {
                namespace,
                key: message.key,
                remediation: "Vérifiez l'usage puis supprimez la clé manuellement.",
              })
              obsolete.push(entry)
              findings.push(entry)
            }
          }
        }
      }
    }

    const failed = (this.config.ci.failOnMissing && missing.length > 0)
      || (this.config.ci.failOnInvalid && invalid.length > 0)
      || (this.config.ci.failOnObsolete && obsolete.length > 0)
    const status: CiCheckResult["status"] = failed ? "fail" : findings.length > 0 ? "warn" : "pass"
    const result: CiCheckResult = {status, checked, missing, invalid, obsolete, findings}
    const payload = {
      status,
      checked,
      missing: missing.length,
      invalid: invalid.length,
      obsolete: obsolete.length,
    }
    if (status === "fail") {
      await this.deps.emit("I18nCheckFailed", {...payload, findings: findings.length}, {tenantId: input.tenantId})
    } else {
      await this.deps.emit("I18nCheckCompleted", payload, {tenantId: input.tenantId})
    }
    return result
  }
}
