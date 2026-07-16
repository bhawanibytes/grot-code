#!/usr/bin/env node
import { selectModel } from "./agent/provider"
import { runCli } from "./cli"
import { createSession, type Session, startConversation } from "./cli/session"
import { setupMessage } from "./configs/error"
import type { Selection } from "./configs/model"
import { startup } from "./configs/options"
import { modelFile, readModel, saveModel } from "./configs/preferences"

function connectModel(choice: Selection) {
    return selectModel(choice, process.env)
}

function rememberModel(choice: Selection) {
    saveModel(modelFile(process.env), choice)
}

async function restoreModel(session: Session) {
    const saved = readModel(modelFile(process.env))
    if (!saved) return session
    if (process.env.GROT_PROVIDER && process.env.GROT_PROVIDER !== saved.provider) return session

    try {
        return await startConversation(session, saved)
    } catch (error) {
        console.error(setupMessage(error))
        return session
    }
}

try {
    const initial = startup(process.argv.slice(2), process.env)
    const session = createSession(connectModel, rememberModel)
    const active = initial ? await startConversation(session, initial) : await restoreModel(session)
    await runCli(active)
} catch (error) {
    console.error(setupMessage(error))
    process.exitCode = 1
}
