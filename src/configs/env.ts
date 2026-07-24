import { z } from "zod"
import { configError } from "@/errors/config"
import type { Provider } from "./model"

const apiKeyVariables = {
    gateway: "AI_GATEWAY_API_KEY",
    google: "GEMINI_API_KEY",
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
} satisfies Record<Provider, string>

const apiKeySchema = z.string().trim().min(1)

export function loadKey(source: NodeJS.ProcessEnv, provider: Provider) {
    const name = apiKeyVariables[provider]
    const key = apiKeySchema.safeParse(source[name])
    if (!key.success) throw configError(`Set ${name} for ${provider}.`)
    return key.data
}
