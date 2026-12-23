import {RaitonCommand} from "raiton/core"
import type {Command} from "commander"
import {I18nCliService, type CliResult} from "../cli/service.ts"

function emit(result: CliResult, options: Record<string, any> = {}): void {
  if (result.data !== undefined) {
    if (options.json || options.ci) {
      const payload = Array.isArray(result.data)
        ? {code: result.code, data: result.data}
        : {code: result.code, ...((result.data && typeof result.data === "object") ? result.data as object : {result: result.data})}
      process.stdout.write(JSON.stringify(payload) + "\n")
    } else if (result.message) {
      process.stdout.write(`${result.message}\n`)
    } else if (typeof result.data === "string") {
      process.stdout.write(`${result.data}\n`)
    } else {
      process.stdout.write(JSON.stringify(result.data, null, 2) + "\n")
    }
  } else if (result.message) {
    if (options.json || options.ci) process.stdout.write(JSON.stringify({code: result.code, message: result.message}) + "\n")
    else process.stdout.write(`${result.message}\n`)
  }
  process.exitCode = result.code
}

export abstract class I18nDomainCommand extends RaitonCommand {
  protected readonly service: I18nCliService

  constructor(cli: Command, workdir: string, appdir = "") {
    super(cli, workdir, appdir)
    this.service = new I18nCliService(workdir)
  }

  protected get i18nParent(): Command {
    const existing = this.cli.commands.find(command => command.name() === "i18n")
    if (existing) return existing
    return this.cli
      .command("i18n")
      .description("Internationalisation (@raiton/i18n)")
  }

  protected define(parent: Command, name: string, description: string, configure: (command: Command) => void): Command {
    const existing = parent.commands.find(command => command.name() === name)
    if (existing) {
      if ((existing as any).__raitonI18nCommand) return existing
      const index = parent.commands.indexOf(existing)
      if (index >= 0) (parent.commands as Command[]).splice(index, 1)
    }
    const command = parent.command(name).description(description)
    ;(command as any).__raitonI18nCommand = true
    configure(command)
    return command
  }

  protected options(command: any): Record<string, any> {
    if (command && typeof command.opts === "function") return command.opts()
    return command && typeof command === "object" ? command : {}
  }

  protected async done(result: CliResult | Promise<CliResult>, options: Record<string, any> = {}): Promise<void> {
    emit(await result, options)
  }
}

export default class I18nCommand extends I18nDomainCommand {
  readonly name = "i18n"
  readonly description = "Internationalisation (@raiton/i18n)"
  readonly version = "0.1.0-beta.3"

  register(): void {
    const i18n = this.i18nParent

    this.define(i18n, "init", "Initialise @raiton/i18n dans une application Raiton", command => {
      command
        .option("--preset <preset>", "local, team, global", "local")
        .option("--capabilities <liste>", "Capacités séparées par des virgules")
        .option("--locales <liste>", "Locales supportées séparées par des virgules")
        .option("--default-locale <locale>", "Locale par défaut")
        .option("--mode <mode>", "single, multi", "single")
        .option("--missing <policy>", "error, fallback, key")
        .option("--adapter <nom>", "Adaptateur (memory)")
        .option("--orm <orm>", "prisma, drizzle, typeorm, kysely, sequelize, generic")
        .option("--dialect <dialect>", "postgres, mysql, sqlite", "postgres")
        .option("--directory <dir>", "Répertoire de persistance", "source/database")
        .option("--dry-run", "Aucune écriture")
        .option("--yes", "Mode non interactif")
        .option("--force", "Remplace la configuration existante")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.init(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "doctor", "Diagnostique la configuration, les catalogues et les surcharges", command => {
      command.option("--json", "Sortie JSON").option("--ci", "Sortie CI")
        .action((cmd: Command) => this.done(this.service.doctor(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "capabilities", "Liste les capacités et leur disponibilité", command => {
      command.option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.capabilities(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "sync", "Publie un ou plusieurs catalogues depuis un fichier JSON", command => {
      command
        .option("--file <fichier>", "Catalogue JSON")
        .option("--catalog <json>", "Catalogue JSON inline")
        .option("--version <version>", "Version de catalogue")
        .option("--status <statut>", "draft, active, deprecated, archived")
        .option("--tenant <id>", "Tenant")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.sync(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "extract", "Extrait les clés utilisées dans le code source", command => {
      command
        .option("--namespace <namespace>", "Namespace", "app")
        .option("--dir <liste>", "Répertoires séparés par des virgules")
        .option("--paths <liste>", "Chemins séparés par des virgules")
        .option("--patterns <liste>", "Motifs d'extraction")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.extract(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "check", "Contrôle les clés manquantes, invalides ou obsolètes", command => {
      command
        .option("--namespace <namespace>", "Namespace")
        .option("--locale <locale>", "Locale")
        .option("--keys <liste>", "Clés utilisées séparées par des virgules")
        .option("--paths <liste>", "Chemins à analyser")
        .option("--obsolete-after <jours>", "Seuil d'obsolescence")
        .option("--tenant <id>", "Tenant")
        .option("--json", "Sortie JSON")
        .option("--ci", "Sortie CI")
        .action((cmd: Command) => this.done(this.service.check({...this.options(cmd), obsoleteAfterDays: this.options(cmd).obsoleteAfter}), this.options(cmd)))
    })

    this.define(i18n, "translate", "Rend un message ICU pour une locale", command => {
      command
        .option("--key <clé>", "Clé du message")
        .option("--locale <locale>", "Locale")
        .option("--namespace <namespace>", "Namespace", "app")
        .option("--variables <json>", "Variables ICU JSON")
        .option("--tenant <id>", "Tenant")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.translate(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "negotiate", "Négocie la locale effective", command => {
      command
        .option("--accept-language <header>", "En-tête Accept-Language")
        .option("--preferred <liste>", "Préférences séparées par des virgules")
        .option("--strategy <strategy>", "header, preference, hybrid")
        .option("--tenant <id>", "Tenant")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.negotiate(this.options(cmd)), this.options(cmd)))
    })

    this.define(i18n, "override", "Déclare, liste ou supprime une surcharge tenant", command => {
      command
        .option("--action <action>", "declare, list, delete", "list")
        .option("--id <id>", "Surcharge")
        .option("--scope <scope>", "tenant, organization, brand")
        .option("--scope-id <id>", "Organisation ou marque")
        .option("--namespace <namespace>", "Namespace")
        .option("--key <clé>", "Clé")
        .option("--locale <locale>", "Locale")
        .option("--value <valeur>", "Valeur ICU")
        .option("--priority <nombre>", "Priorité")
        .option("--status <statut>", "active, disabled")
        .option("--tenant <id>", "Tenant")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.override({...this.options(cmd), scopeId: this.options(cmd).scopeId}), this.options(cmd)))
    })

    this.define(i18n, "generate", "Génère le schéma SQL et le squelette d'adaptateur", command => {
      command
        .option("--orm <orm>", "prisma, drizzle, typeorm, kysely, sequelize, generic", "generic")
        .option("--dialect <dialect>", "postgres, mysql, sqlite", "postgres")
        .option("--out <dir>", "Répertoire de sortie", "source/database")
        .option("--prefix <prefix>", "Préfixe des tables", "")
        .option("--dry-run", "Aucune écriture")
        .option("--json", "Sortie JSON")
        .action((cmd: Command) => this.done(this.service.generate(this.options(cmd)), this.options(cmd)))
    })

    i18n.action((cmd: Command) => this.done(this.service.doctor(this.options(cmd)), this.options(cmd)))
  }
}
