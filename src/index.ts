#!/usr/bin/env node
import { selectModel } from "./agent/provider"
import { runCli } from "./cli"
import { createSession } from "./cli/session"
import { setupMessage } from "./configs/error"
import { startup } from "./configs/options"

const session = createSession((choice) => selectModel(choice, process.env))
try {
    const initial = startup(process.argv.slice(2), process.env)
    await runCli(session, process.stdin, process.stdout, initial)
} catch (error) {
    console.error(setupMessage(error))
    process.exitCode = 1
}
