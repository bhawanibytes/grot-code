import { z } from "zod"
import { ConfigError } from "./error"

const providers = z.enum(["gateway", "google", "openai", "anthropic"])
export type Provider = z.infer<typeof providers>
export type Selection = { provider: Provider; model: string }

export function parseSelection(provider: string, model: string): Selection {
    const parsed = providers.safeParse(provider)
    if (!parsed.success) {
        throw new ConfigError("Choose gateway, google, openai or anthropic.")
    }

    const validSegment = /^\w[\w.:@-]*$/
    const segments = model.split("/")
    if (!segments.every((segment) => validSegment.test(segment))) {
        throw new ConfigError("Enter a valid model ID.")
    }
    if (parsed.data === "gateway" && !model.includes("/")) {
        throw new ConfigError("Gateway expects a publisher/model ID.")
    }
    return { provider: parsed.data, model }
}
