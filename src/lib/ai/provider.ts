import { createAnthropic } from "@ai-sdk/anthropic"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { createGateway } from "ai"
import { loadKey } from "@/configs/env"
import type { Selection } from "@/configs/model"
import type { ToolWorkspace } from "@/modules/tools/workspace"
import { createStreamModel } from "./model"

type ProviderOptions = { apiKey: string; fetch: typeof fetch }

function createLanguageModel({ provider, model }: Selection, options: ProviderOptions) {
    switch (provider) {
        case "gateway":
            return createGateway(options).languageModel(model)
        case "google":
            return createGoogleGenerativeAI(options).languageModel(model)
        case "openai":
            return createOpenAI(options).languageModel(model)
        case "anthropic":
            return createAnthropic(options).languageModel(model)
    }
}

export function selectModel(
    selection: Selection,
    env: NodeJS.ProcessEnv,
    request = fetch,
    workspace?: ToolWorkspace,
) {
    const apiKey = loadKey(env, selection.provider)
    const model = createLanguageModel(selection, { apiKey, fetch: request })
    return createStreamModel(model, workspace)
}
