#!/usr/bin/env node
import { selectModel } from "./agent/provider"
import { runCli } from "./cli"
import { createSession } from "./cli/session"
import { setupMessage } from "./configs/error"
import type { Selection } from "./configs/model"
import { startup } from "./configs/options"

function connectModel(choice: Selection) {
    return selectModel(choice, process.env)
}

const session = createSession(connectModel)

try {
    const initial = startup(process.argv.slice(2), process.env)
    await runCli(session, process.stdin, process.stdout, initial)
} catch (error) {
    console.error(setupMessage(error))
    process.exitCode = 1
}
