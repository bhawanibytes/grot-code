import { createAgent, type StreamModel } from "../agent"
import { setupMessage } from "../configs/error"
import { parseSelection, type Selection } from "../configs/model"
import { localCommand } from "./commands"

type Connect = (selection: Selection) => StreamModel | Promise<StreamModel>
const usage = "/model <gateway|google|openai|anthropic> <model-id>"

export function createSession(connect: Connect) {
    let stream: StreamModel | undefined
    let agent: ReturnType<typeof createAgent> | undefined
    let label = "No model selected"

    function clearHistory() {
        if (stream) agent = createAgent(stream)
    }

    async function select(selection: Selection) {
        // Keep the current conversation if the new connection fails.
        stream = await connect(selection)
        label = `${selection.provider} · ${selection.model}`
        clearHistory()
        return label
    }

    async function switchModel(args: string[]) {
        const [provider, model] = args
        if (args.length !== 2 || !provider || !model) return usage

        try {
            const selection = parseSelection(provider, model)
            const name = await select(selection)
            return `Selected ${name}. History cleared.`
        } catch (error) {
            return setupMessage(error)
        }
    }

    async function handle(line: string) {
        if (line === "/model") return `${label}\n${usage}`
        if (line.startsWith("/")) {
            const [command, ...args] = line.split(/\s+/)
            if (command === "/model") return switchModel(args)
        }

        const reply = localCommand(line, clearHistory)
        if (reply !== undefined) return reply
        return agent ?? usage
    }

    return { handle, select, usage }
}
