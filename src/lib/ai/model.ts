import { type LanguageModel, streamText } from "ai"
import type { StreamModel } from "@/modules/agent/types"
import type { ToolWorkspace } from "@/modules/tools/workspace"
import { reportedModel } from "./metadata"
import { requestOptions } from "./request"
import { workspaceReply } from "./workspace-reply"

export function createStreamModel(model: LanguageModel, workspace?: ToolWorkspace): StreamModel {
    return async function* streamResponse(messages, signal) {
        const options = requestOptions(model, messages, signal)
        if (workspace) {
            yield* workspaceReply(options, workspace)
            return
        }

        const result = streamText(options)
        let modelId: string | undefined
        for await (const part of result.stream) {
            switch (part.type) {
                case "text-delta":
                    yield part.text
                    break
                case "raw":
                    modelId ??= reportedModel(part.rawValue)
                    break
                case "error":
                    throw part.error
                case "abort":
                    throw new Error("Generation interrupted")
                case "finish": {
                    if (part.finishReason === "error") throw new Error("Generation failed")
                    const { inputTokens, outputTokens } = part.totalUsage
                    yield { usage: { inputTokens, outputTokens } }
                    break
                }
            }
        }

        if (modelId) yield { reportedModel: modelId }
    }
}
