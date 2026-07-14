import type { anthropic } from "@ai-sdk/anthropic"
import type { google } from "@ai-sdk/google"
import type { openai } from "@ai-sdk/openai"
import type { gateway } from "ai"

export type Models = {
    gateway: Parameters<typeof gateway>[0]
    google: Parameters<typeof google>[0]
    openai: Parameters<typeof openai>[0]
    anthropic: Parameters<typeof anthropic>[0]
}
