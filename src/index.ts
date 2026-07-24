#!/usr/bin/env node
import { version } from "@/cli/render/welcome"
import { runCli } from "@/cli/run"
import type { Selection } from "@/configs/model"
import { startup } from "@/configs/options"
import { modelFile, readModel, saveModel } from "@/configs/preferences"
import { setupMessage } from "@/errors/config"
import { selectModel } from "@/lib/ai/provider"
import { createSession, startConversation } from "@/modules/session/session"
import type { Session } from "@/modules/session/types"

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

async function main() {
    const initial = startup(process.argv.slice(2), process.env)
    if (initial === "version") {
        console.log(version)
        return
    }

    const session = createSession(connectModel, rememberModel)
    const active = initial ? await startConversation(session, initial) : await restoreModel(session)
    await runCli(active)
}

try {
    await main()
} catch (error) {
    console.error(setupMessage(error))
    process.exitCode = 1
}
