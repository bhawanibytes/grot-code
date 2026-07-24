import { sendPrompt } from "@/modules/agent/agent"
import { withAgent } from "@/modules/session/session"

export async function send(session, prompt) {
    const chunks = []
    const signal = new AbortController().signal
    const { agent, outcome } = await sendPrompt(
        session.conversation.agent,
        prompt,
        signal,
        (text) => {
            chunks.push(text)
        },
    )
    return { session: withAgent(session, agent), outcome, chunks }
}
