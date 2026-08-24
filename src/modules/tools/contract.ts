import type { z } from "zod"

export function defineTool<Schema extends z.ZodType, Result>(
    description: string,
    inputSchema: Schema,
    run: (input: z.output<Schema>) => Promise<Result | undefined>,
) {
    async function execute(input: z.input<Schema>) {
        const parsed = inputSchema.safeParse(input)
        if (!parsed.success) return { error: "invalid-input" } as const

        // Missing, unreadable and protected paths must look the same to the model.
        const result = await run(parsed.data)
        if (result === undefined) return { error: "unavailable" } as const
        return result
    }

    return { description, inputSchema, execute }
}
