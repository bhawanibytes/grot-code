import { z } from "zod"
import { ConfigError } from "./error"
import type { Provider } from "./model"

const keys = {
    gateway: "AI_GATEWAY_API_KEY",
    google: "GEMINI_API_KEY",
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
} satisfies Record<Provider, string>

export function loadKey(source: NodeJS.ProcessEnv, provider: Provider) {
    const name = keys[provider]
    const key = z.string().trim().min(1).safeParse(source[name])
    if (!key.success) throw new ConfigError(`Set ${name} for ${provider}.`)
    return key.data
}
