import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createGateway } from "ai"
import { loadKey } from "../configs/env"
import type { Selection } from "../configs/model"
import { createStreamModel } from "./model"

export function selectModel(
    { provider, model }: Selection,
    env: NodeJS.ProcessEnv,
    request = fetch,
) {
    const apiKey = loadKey(env, provider)
    const options = { apiKey, fetch: request }

    switch (provider) {
        case "gateway":
            return createStreamModel(createGateway(options)(model))
        case "google":
            return createStreamModel(createGoogleGenerativeAI(options)(model))
        case "openai":
            return createStreamModel(createOpenAI(options)(model))
        case "anthropic":
            return createStreamModel(createAnthropic(options)(model))
    }
}
