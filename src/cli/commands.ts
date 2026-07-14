import { providers } from "../configs/model"

export const modelUsage = `/model <${providers.options.join("|")}> <model-id>`

export const commands = [
    { name: "/help", description: "Show available commands" },
    { name: "/clear", description: "Clear conversation history" },
    { name: "/exit", description: "End the session" },
    { name: "/model", description: "Choose with arrow keys or use /model <provider> <model-id>" },
    { name: "/model info", description: "Show the requested and last reported model" },
]

export type Command = (typeof commands)[number]

export function formatCommand(command: Command) {
    return command.name.padEnd(13) + command.description
}

export const help = commands.map(formatCommand).join("\n")
