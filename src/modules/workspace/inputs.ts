import { z } from "zod"

export const directoryInput = z.strictObject({
    directory: z.string().min(1).default("."),
})

export const searchInput = directoryInput.extend({
    query: z
        .string()
        .min(1)
        .describe("One literal substring. Regex, wildcards and | are matched as plain text."),
})

const lineNumber = z.int().positive()

export const lineRange = z
    .strictObject({
        startLine: lineNumber.default(1),
        endLine: lineNumber.optional(),
    })
    .refine(({ startLine, endLine }) => endLine === undefined || endLine >= startLine)
