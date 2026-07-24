import { z } from "zod"
import { configError } from "@/errors/config"

export const providers = z.enum(["gateway", "google", "openai", "anthropic"])
export type Provider = z.infer<typeof providers>
export type Selection = { readonly provider: Provider; readonly model: string }

const modelSegment = /^\w[\w.:@-]*$/

export function parseSelection(provider: string, model: string): Selection {
    const parsed = providers.safeParse(provider)
    if (!parsed.success) {
        throw configError("Choose gateway, google, openai or anthropic.")
    }

    const segments = model.split("/")
    if (!segments.every((segment) => modelSegment.test(segment))) {
        throw configError("Enter a valid model ID.")
    }
    if (parsed.data === "gateway" && !model.includes("/")) {
        throw configError("Gateway expects a publisher/model ID.")
    }
    return { provider: parsed.data, model }
}
