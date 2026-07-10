const help = [
    "/help   Show available commands",
    "/clear  Clear conversation history",
    "/exit   End the session",
    "/model  Show selection or switch with /model <provider> <model-id>",
].join("\n")

export function localCommand(line: string, clear: () => void) {
    switch (line) {
        case "":
            return ""
        case "/help":
            return help
        case "/clear":
            clear()
            return "Conversation cleared."
        default:
            return line.startsWith("/") ? "Unknown command. Try /help." : undefined
    }
}
