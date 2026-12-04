import type {FormattedValue, I18nConfig, MessageVariables} from "../types.ts"
import {I18N_ERRORS, I18nError} from "../errors.ts"

export interface TemplateAnalysis {
  valid: boolean
  error?: string
  variables: string[]
  formats: string[]
}

export interface TemplateRender {
  value: string
  missing: string[]
}

function findClose(template: string, open: number): number {
  let depth = 0
  for (let index = open; index < template.length; index += 1) {
    const char = template[index]
    if (char === "{") depth += 1
    else if (char === "}") {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

function splitTopLevel(value: string, separator = ","): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ""
  for (const char of value) {
    if (char === "{") depth += 1
    if (char === "}") depth -= 1
    if (char === separator && depth === 0) {
      parts.push(current)
      current = ""
    } else {
      current += char
    }
  }
  parts.push(current)
  return parts
}

function optionMap(value: string): Map<string, string> {
  const options = new Map<string, string>()
  let index = 0
  while (index < value.length) {
    while (index < value.length && /[\s,]/.test(value[index])) index += 1
    if (index >= value.length) break
    const keyStart = index
    while (index < value.length && !/[\s{]/.test(value[index])) index += 1
    const key = value.slice(keyStart, index).trim()
    while (index < value.length && /\s/.test(value[index])) index += 1
    if (!key || value[index] !== "{") break
    const close = findClose(value, index)
    if (close < 0) break
    options.set(key, value.slice(index + 1, close))
    index = close + 1
  }
  return options
}

function collectVariables(template: string, variables: Set<string>, formats: Set<string>): void {
  let index = 0
  while (index < template.length) {
    const open = template.indexOf("{", index)
    if (open < 0) break
    const close = findClose(template, open)
    if (close < 0) {
      throw new Error("Accolade fermante manquante.")
    }
    const expression = template.slice(open + 1, close).trim()
    const parts = splitTopLevel(expression)
    const name = parts[0]?.trim()
    if (!name || name.includes("{")) throw new Error("Expression ICU invalide.")
    variables.add(name)
    if (parts.length > 1) {
      const type = parts[1]?.trim()
      if (!type) throw new Error(`Type ICU manquant pour ${name}.`)
      formats.add(type)
      if (type === "plural" || type === "selectordinal" || type === "select") {
        const options = optionMap(parts.slice(2).join(","))
        if (options.size === 0) throw new Error(`Options ICU manquantes pour ${name}.`)
        if ((type === "plural" || type === "selectordinal") && !options.has("other")) {
          throw new Error(`L'option "other" est obligatoire pour ${name}.`)
        }
        if (type === "select" && !options.has("other")) {
          throw new Error(`L'option "other" est obligatoire pour ${name}.`)
        }
        for (const body of options.values()) collectVariables(body, variables, formats)
      }
    }
    index = close + 1
  }
}

function assertBalanced(template: string): void {
  let depth = 0
  for (const char of template) {
    if (char === "{") depth += 1
    if (char === "}") depth -= 1
    if (depth < 0) throw new Error("Accolade fermante orpheline.")
  }
  if (depth !== 0) throw new Error("Accolade fermante manquante.")
}

export function analyzeTemplate(template: string): TemplateAnalysis {
  const variables = new Set<string>()
  const formats = new Set<string>()
  try {
    if (typeof template !== "string") throw new Error("Le message doit être une chaîne.")
    assertBalanced(template)
    collectVariables(template, variables, formats)
    return {valid: true, variables: [...variables], formats: [...formats]}
  } catch (error: any) {
    return {valid: false, error: error?.message ?? String(error), variables: [...variables], formats: [...formats]}
  }
}

function quoteApostrophe(value: string): string {
  return value
}

export class IcuService {
  constructor(private readonly config: I18nConfig) {}

  analyze(template: string): TemplateAnalysis {
    return analyzeTemplate(template)
  }

  validate(template: string): TemplateAnalysis {
    const analysis = analyzeTemplate(template)
    if (!analysis.valid) {
      throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: analysis.error, template})
    }
    return analysis
  }

  renderTemplate(
    template: string,
    locale: string,
    variables: MessageVariables = {},
    strict = this.config.strict,
  ): TemplateRender {
    const missing: string[] = []
    const render = (source: string): string => {
      let output = ""
      let index = 0
      while (index < source.length) {
        const open = source.indexOf("{", index)
        if (open < 0) {
          output += source.slice(index)
          break
        }
        output += source.slice(index, open)
        const close = findClose(source, open)
        if (close < 0) throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: "Accolade non fermée."})
        const expression = source.slice(open + 1, close).trim()
        output += this.renderExpression(expression, locale, variables, missing, strict, render)
        index = close + 1
      }
      return quoteApostrophe(output)
    }
    try {
      return {value: render(template), missing}
    } catch (error) {
      if (error instanceof I18nError) throw error
      throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {
        message: error instanceof Error ? error.message : String(error),
      })
    }
  }

  format(
    kind: "number" | "date" | "currency",
    value: unknown,
    locale: string,
    format?: string,
  ): FormattedValue {
    const key = String(value)
    if (kind === "date") {
      const date = value instanceof Date ? value : new Date(String(value))
      if (Number.isNaN(date.getTime())) {
        throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: `Date invalide: ${key}`})
      }
      const style = format && ["short", "medium", "long", "full"].includes(format)
        ? (format as Intl.DateTimeFormatOptions["dateStyle"])
        : (this.config.formats.date as Intl.DateTimeFormatOptions["dateStyle"])
      return {
        key,
        locale,
        kind,
        value: new Intl.DateTimeFormat(locale, {dateStyle: style, timeZone: this.config.formats.timeZone}).format(date),
        format: style ?? "medium",
      }
    }
    const number = Number(value)
    if (!Number.isFinite(number)) {
      throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: `Nombre invalide: ${key}`})
    }
    if (kind === "currency") {
      const currency = (format ?? this.config.formats.currency).toUpperCase()
      return {
        key,
        locale,
        kind,
        value: new Intl.NumberFormat(locale, {style: "currency", currency}).format(number),
        format: currency,
      }
    }
    const style = format === "percent" ? "percent" : format === "integer" ? "decimal" : this.config.formats.number
    return {
      key,
      locale,
      kind,
      value: new Intl.NumberFormat(locale, {
        style: style === "percent" ? "percent" : "decimal",
        maximumFractionDigits: style === "integer" ? 0 : undefined,
      }).format(number),
      format: style,
    }
  }

  private renderExpression(
    expression: string,
    locale: string,
    variables: MessageVariables,
    missing: string[],
    strict: boolean,
    render: (source: string) => string,
  ): string {
    const parts = splitTopLevel(expression)
    const name = parts[0]?.trim() ?? ""
    if (!name) throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: "Expression vide."})
    if (!(name in variables)) {
      missing.push(name)
      if (strict) {
        throw new I18nError(I18N_ERRORS.VARIABLE_MISSING, {variable: name, variables: Object.keys(variables)})
      }
      return `{${name}}`
    }
    const value = variables[name]
    if (parts.length === 1) return String(value ?? "")
    const type = parts[1]?.trim()
    if (type === "number") {
      const token = parts[2]?.trim()
      if (token?.startsWith("::currency/")) {
        return this.format("currency", value, locale, token.slice("::currency/".length)).value
      }
      return this.format("number", value, locale, token?.replace(/^::/, "")).value
    }
    if (type === "date") {
      return this.format("date", value, locale, parts[2]?.trim().replace(/^::/, "")).value
    }
    if (type === "plural" || type === "selectordinal" || type === "select") {
      const options = optionMap(parts.slice(2).join(","))
      if (options.size === 0) {
        throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: `Options manquantes pour ${name}.`})
      }
      let option: string | undefined
      if (type === "select") {
        option = options.has(String(value)) ? String(value) : "other"
      } else {
        const numeric = Number(value)
        if (!Number.isFinite(numeric)) {
          throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: `${name} doit être numérique pour un pluriel.`})
        }
        const exact = `=${numeric}`
        if (options.has(exact)) {
          option = exact
        } else {
          const rules = new Intl.PluralRules(locale, {type: type === "selectordinal" ? "ordinal" : "cardinal"})
          const category = rules.select(numeric)
          option = options.has(category) ? category : "other"
        }
      }
      const body = options.get(option ?? "other") ?? options.get("other")
      if (body === undefined) {
        throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: `Option ${option} introuvable pour ${name}.`})
      }
      if (type === "plural" || type === "selectordinal") {
        const numeric = Number(value)
        const formatted = new Intl.NumberFormat(locale).format(numeric)
        return render(body.replace(/#/g, formatted))
      }
      return render(body)
    }
    throw new I18nError(I18N_ERRORS.MESSAGE_INVALID, {message: `Type ICU non supporté: ${type}.`})
  }
}
