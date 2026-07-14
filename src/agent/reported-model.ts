import { z } from "zod"

const modelId = z
    .string()
    .max(256)
    .regex(/^[\w.:@/-]+$/)

const nestedModel = z.object({ model: modelId })
const metadata = z.object({
    modelVersion: modelId.optional(),
    model: modelId.optional(),
    response: nestedModel.optional(),
    message: nestedModel.optional(),
})

// Read provider fields directly. The SDK can default response.modelId to the requested ID.
export function reportedModel(chunk: unknown) {
    const result = metadata.safeParse(chunk)
    if (!result.success) return
    const { modelVersion, model, response, message } = result.data
    return modelVersion ?? response?.model ?? message?.model ?? model
}
