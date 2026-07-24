import { sendPrompt } from "@/modules/agent/agent"

export function fakeModel() {
    const requests = []
    const streams = []

    function model(messages, signal) {
        requests.push({ messages, signal })
        return streams.shift()
    }

    function send(agent, prompt, stream) {
        streams.push(stream)
        const controller = new AbortController()
        const chunks = []
        const result = sendPrompt(agent, prompt, controller.signal, (text) => {
            chunks.push(text)
        })
        return { controller, chunks, result }
    }

    return { model, requests, send }
}

export async function* answer() {
    yield "Hello"
    yield " there"
}

export const exchange = [
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello there" },
]
