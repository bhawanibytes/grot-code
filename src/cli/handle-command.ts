import { help, modelUsage } from "./commands"
import { modelInfo, modelLabel } from "./model-info"
import { clearHistory, type Session, switchModel } from "./session"

function handleModelCommand(session: Session, args: string[]) {
    const current = session.conversation

    if (args.length === 0) {
        return { session, message: `${modelLabel(current?.selection)}\n${modelUsage}` }
    }
    if (args.length === 1 && args[0] === "info") {
        const message = current
            ? modelInfo(current.selection, current.agent.reportedModel)
            : "No model selected"
        return { session, message }
    }

    const [provider, model] = args
    if (args.length !== 2 || !provider || !model) return { session, message: modelUsage }
    return switchModel(session, provider, model)
}

export async function handleCommand(session: Session, line: string) {
    if (!line) return { session, message: "" }
    if (!line.startsWith("/")) return { session, message: modelUsage }
    if (line === "/help") return { session, message: help }
    if (line === "/clear") {
        return { session: clearHistory(session), message: "Conversation cleared." }
    }

    const [command, ...args] = line.split(/\s+/)
    if (command === "/model") return handleModelCommand(session, args)
    return { session, message: "Unknown command. Try /help." }
}
