#!/usr/bin/env node
import "reflect-metadata"
import {Command} from "commander"
import {RaitonCommands, RaitonConfig} from "raiton/core"
import I18nCommand from "../commands/definitions.ts"

const cli = new Command().name("raiton-i18n").version("0.1.0-beta.3")

try {
  await RaitonConfig.sync(process.cwd())
} catch {
  // The standalone binary remains usable outside a Raiton project; commands
  // report a clear prerequisite error instead of crashing.
}

const appdir = new URL("../..", import.meta.url).pathname
const harvester = new RaitonCommands(cli, appdir, process.cwd())
await harvester.harvest()
const i18nCommand = cli.commands.find(command => command.name() === "i18n")
if (!i18nCommand || !i18nCommand.commands.some(command => command.name() === "init")) {
  const command = new I18nCommand(cli, process.cwd(), appdir)
  command.register()
}
cli.parse(process.argv)
