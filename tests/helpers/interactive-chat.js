import { PassThrough } from "node:stream"
import { chat } from "../../src/cli/chat"
import { createSession, startConversation } from "../../src/cli/session"

export async function interactiveChat(model) {
    const input = new PassThrough()
    input.isRaw = false
    input.setRawMode = (raw) => {
        input.isRaw = raw
    }

    const output = new PassThrough()
    output.isTTY = true
    let text = ""
    output.on("data", (chunk) => {
        text += chunk
    })

    const initial = createSession(() => model)
    const session = await startConversation(initial, { provider: "google", model: "demo" })
    const done = chat(session, { interactive: true, input, output })
    return { input, done, read: () => text }
}
